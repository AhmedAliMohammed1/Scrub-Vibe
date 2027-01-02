-- Returns recorded from the Orders page: which pieces came back and what was given back,
-- saved together so the order, the stock and the accounts always agree.

-- Staff can say there is nothing to give back, which also clears the warning.
alter table public.money_order_extras add column no_refund boolean not null default false;

-- The rest of a partly returned order can still come back. Nothing else reopens.
create or replace function private.enforce_returned_order_terminal()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status <> old.status and (old.status = 'returned'
    or (old.status = 'partially_returned' and new.status <> 'returned')) then
    raise exception 'TERMINAL_ORDER' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

-- An order moved back a step was not sent or received after all, so the accounts
-- must stop treating those dates as real.
create function private.order_step_back()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status in ('shipped','out_for_delivery','delivered')
    and new.status in ('confirmed','processing','ready_to_ship') then
    new.shipped_at := null;
    new.delivered_at := null;
  elsif old.status = 'delivered' and new.status in ('shipped','out_for_delivery') then
    new.delivered_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.order_step_back() from public, anon, authenticated;
create trigger orders_step_back before update of status on public.orders
for each row execute function private.order_step_back();

-- What is left to return on each order line, and (for admins) the money so far ----
create function private.order_pieces_left(p_order_id uuid)
returns table (item_id bigint, quantity integer, left_quantity integer)
language sql stable security definer set search_path = '' as $$
  with lines as (
    select i.id, i.quantity,
      concat_ws(' · ', i.title_en, i.colour_en, i.size, private.sleeve_name(i.sleeve, 'en')) as label,
      coalesce((select sum(ri.received_quantity) from public.return_request_items ri
        join public.return_requests q on q.id = ri.return_request_id
        where ri.order_item_id = i.id and q.status::text in ('received','completed')), 0) as by_request
    from public.order_items i where i.order_id = p_order_id
  ), grouped as (
    -- Identical lines share the pieces recorded against their label.
    select l.*, coalesce(sum(l.quantity - l.by_request) over (partition by l.label order by l.id
        rows between unbounded preceding and 1 preceding), 0) as before_this,
      coalesce((select sum(p.quantity) from public.returned_pieces p
        where p.order_id = p_order_id and p.source = 'order' and p.label_en = l.label), 0) as by_staff
    from lines l
  )
  select g.id, g.quantity,
    greatest(0, (g.quantity - g.by_request) - greatest(0, least(g.quantity - g.by_request, g.by_staff - g.before_this)))::integer
  from grouped g order by g.id
$$;
revoke all on function private.order_pieces_left(uuid) from public, anon, authenticated;

create function public.order_return_context(p_orders uuid[])
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_money boolean;
begin
  if (select auth.uid()) is null or not private.has_any_role(array['support','warehouse','admin','super_admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  v_money := private.has_any_role(array['admin','super_admin']::public.app_role[]);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'ref', o.id,
      'canMoney', v_money,
      'left', (select coalesce(jsonb_object_agg(l.item_id, l.left_quantity), '{}'::jsonb) from private.order_pieces_left(o.id) l),
      'openReturn', (select q.return_number from public.return_requests q where q.order_id = o.id
        and q.status::text in ('requested','reviewing','approved','received') limit 1),
      'paid', case when v_money then case when m.delivered_on is not null then m.total_minor else m.advance_minor end end,
      'refunded', case when v_money then m.refunded_minor + coalesce((select sum(q.refund_amount_minor) from public.return_requests q
        where q.order_id = o.id and q.refund_completed_at is not null), 0) end,
      'courierBack', case when v_money then m.return_fee_minor end,
      'account', case when v_money and m.refunded_minor > 0 then m.refund_account end,
      'noRefund', coalesce((select x.no_refund from public.money_order_extras x where x.order_id = o.id), false)
    ))
    from public.orders o join private.money_orders m on m.id = o.id
    where o.id = any(p_orders)
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.order_return_context(uuid[]) from public, anon;
grant execute on function public.order_return_context(uuid[]) to authenticated;

-- One step: pieces, order status, money -------------------------------------------
-- p_money: 'refunded' (an amount was given back), 'later', or 'none' (nothing to give back).
create function public.order_record_return(
  p_order_id uuid,
  p_items jsonb default '[]'::jsonb,
  p_reason text default null,
  p_note text default null,
  p_money text default 'later',
  p_refund bigint default 0,
  p_account public.money_account default null,
  p_courier bigint default 0,
  -- What the screen showed, so the same money is not recorded twice from an old tab.
  p_seen_refunded bigint default null,
  p_seen_courier bigint default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders%rowtype;
  v_money private.money_orders%rowtype;
  v_extra public.money_order_extras%rowtype;
  v_admin boolean;
  v_count integer;
  v_status public.order_status;
  v_payment public.payment_status;
  v_paid bigint;
  v_given bigint;
  v_refund bigint := 0;
  v_courier bigint := coalesce(p_courier, 0);
  v_today date := private.money_day(now());
  v_note text := nullif(left(trim(p_note), 500), '');
begin
  if (select auth.uid()) is null or not private.has_any_role(array['support','warehouse','admin','super_admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  v_admin := private.has_any_role(array['admin','super_admin']::public.app_role[]);
  if p_money is null or p_money not in ('refunded','later','none') then
    raise exception 'MONEY_CHOICE_REQUIRED' using errcode = '22023';
  end if;
  if (p_money <> 'later' or v_courier <> 0) and not v_admin then
    raise exception 'MONEY_FORBIDDEN' using errcode = '42501';
  end if;
  if v_courier < 0 or v_courier > 100000000 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array' then raise exception 'INVALID_QUANTITY' using errcode = '22023'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if (p_money = 'refunded' and p_seen_refunded is distinct from null and p_seen_refunded <>
        coalesce((select x.refunded_minor from public.money_order_extras x where x.order_id = p_order_id), 0)
        + coalesce((select sum(r.refund_amount_minor) from public.return_requests r
          where r.order_id = p_order_id and r.refund_completed_at is not null), 0))
    or (v_courier > 0 and p_seen_courier is distinct from null and p_seen_courier <>
        coalesce((select x.return_fee_minor from public.money_order_extras x where x.order_id = p_order_id), 0)) then
    raise exception 'STALE_SCREEN' using errcode = '22023';
  end if;
  if v_order.status::text not in ('shipped','out_for_delivery','delivered','partially_returned','returned','cancelled') then
    raise exception 'ORDER_NOT_SENT' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.return_requests r where r.order_id = p_order_id
      and r.status::text in ('requested','reviewing','approved','received')) then
    raise exception 'RETURN_REQUEST_OPEN' using errcode = 'P0001';
  end if;

  -- Each line once, a whole number of pieces, no more than are still with the customer.
  if exists (
    select 1 from (
      select (x->>'id')::bigint as id, (x->>'quantity')::integer as quantity
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x
    ) asked
    left join private.order_pieces_left(p_order_id) l on l.item_id = asked.id
    group by asked.id
    having count(*) > 1 or min(asked.quantity) is null or min(asked.quantity) < 0
      or max(asked.quantity) > coalesce(max(l.left_quantity), 0)
  ) then
    raise exception 'STALE_SCREEN' using errcode = '22023';
  end if;
  select coalesce(sum((x->>'quantity')::integer), 0) into v_count
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) x;

  v_status := v_order.status;
  if v_order.status::text in ('shipped','out_for_delivery') then
    -- A parcel that never arrived comes back whole.
    if v_count <> (select coalesce(sum(left_quantity), 0) from private.order_pieces_left(p_order_id)) then
      raise exception 'WHOLE_PARCEL_ONLY' using errcode = '22023';
    end if;
    -- A typed courier charge is saved first, so the automatic one is not added to it.
    if v_courier > 0 then
      insert into public.money_order_extras as e (order_id, return_fee_minor, refunded_on, updated_by)
      values (p_order_id, v_courier, v_today, (select auth.uid()))
      on conflict (order_id) do update set
        return_fee_minor = e.return_fee_minor + excluded.return_fee_minor,
        refunded_on = excluded.refunded_on, updated_by = excluded.updated_by, updated_at = now();
      v_courier := 0;
    end if;
    perform public.order_came_back(p_order_id, p_reason, v_note);
    v_status := 'returned';
  elsif v_count > 0 then
    if v_order.status::text not in ('delivered','partially_returned') then
      raise exception 'STALE_SCREEN' using errcode = '22023';
    end if;
    if p_reason is null or p_reason not in ('refused','no_answer','size','colour','changed_mind','defect','shipping_damage','other') then
      raise exception 'REASON_REQUIRED' using errcode = '22023';
    end if;
    -- The pieces go to inspection first; stock and cost follow the verdict there.
    insert into public.returned_pieces (source, order_id, variant_id, label_ar, label_en, quantity, was_delivered, reason, note)
    select 'order', i.order_id, i.variant_id,
      concat_ws(' · ', i.title_ar, i.colour_ar, i.size, private.sleeve_name(i.sleeve, 'ar')),
      concat_ws(' · ', i.title_en, i.colour_en, i.size, private.sleeve_name(i.sleeve, 'en')),
      (x->>'quantity')::integer, true, p_reason, v_note
    from jsonb_array_elements(p_items) x
    join public.order_items i on i.id = (x->>'id')::bigint and i.order_id = p_order_id
    where (x->>'quantity')::integer > 0
    order by i.id;
    v_status := case
      when (select coalesce(sum(left_quantity), 0) from private.order_pieces_left(p_order_id)) = 0 then 'returned'
      else 'partially_returned' end;
  elsif p_money = 'later' and v_courier = 0 then
    raise exception 'NOTHING_TO_RECORD' using errcode = '22023';
  end if;

  select * into v_money from private.money_orders where id = p_order_id;
  -- A parcel just recorded as back was never delivered, whatever the view says about dates.
  v_paid := case when v_money.delivered_on is not null then v_money.total_minor else v_money.advance_minor end;
  v_given := v_money.refunded_minor + coalesce((select sum(r.refund_amount_minor) from public.return_requests r
    where r.order_id = p_order_id and r.refund_completed_at is not null), 0);
  select * into v_extra from public.money_order_extras where order_id = p_order_id;

  if p_money = 'refunded' then
    v_refund := coalesce(p_refund, 0);
    if v_refund <= 0 then raise exception 'REFUND_AMOUNT_REQUIRED' using errcode = '22023'; end if;
    if v_refund > v_paid - v_given then raise exception 'REFUND_TOO_BIG' using errcode = '22023'; end if;
    if p_account is null then raise exception 'REFUND_ACCOUNT_REQUIRED' using errcode = '22023'; end if;
    if coalesce(v_extra.refunded_minor, 0) > 0 and v_extra.refund_account <> p_account then
      raise exception 'REFUND_ACCOUNT_MISMATCH' using errcode = '22023';
    end if;
  end if;

  if v_refund > 0 or v_courier > 0 or p_money = 'none' then
    insert into public.money_order_extras as e (order_id, return_fee_minor, refunded_minor, refund_account, refunded_on, no_refund, updated_by)
    values (p_order_id, v_courier, v_refund, coalesce(p_account, 'cash'), case when v_refund > 0 or v_courier > 0 then v_today end,
      p_money = 'none', (select auth.uid()))
    on conflict (order_id) do update set
      return_fee_minor = e.return_fee_minor + excluded.return_fee_minor,
      refunded_minor = e.refunded_minor + excluded.refunded_minor,
      refund_account = case when excluded.refunded_minor > 0 then excluded.refund_account else e.refund_account end,
      refunded_on = coalesce(excluded.refunded_on, e.refunded_on),
      no_refund = case when p_money = 'refunded' then false when p_money = 'none' then true else e.no_refund end,
      updated_by = excluded.updated_by,
      updated_at = now();
  end if;

  -- The payment label follows the money; it is no longer chosen by hand.
  select * into v_order from public.orders where id = p_order_id;
  v_payment := v_order.payment_status;
  if v_refund > 0 then
    v_payment := case when v_given + v_refund >= v_paid then 'refunded'::public.payment_status else 'partially_refunded'::public.payment_status end;
  end if;
  -- "Refunded" was chosen by hand in the past, and now staff say nothing goes back.
  if p_money = 'none' and v_given = 0 and v_order.payment_method <> 'paymob'
    and v_order.payment_status::text in ('refunded','partially_refunded') then
    v_payment := case
      when v_order.payment_method <> 'cod' then 'paid'::public.payment_status
      when v_money.delivered_on is not null then 'cod_collected'::public.payment_status
      else 'cod_due'::public.payment_status end;
  end if;
  if v_status <> v_order.status or v_payment <> v_order.payment_status then
    perform public.admin_update_order(p_order_id, v_status, v_payment, null,
      v_order.shipment_number, v_order.courier, v_order.tracking_url, null);
  end if;

  return jsonb_build_object('status', v_status, 'pieces', v_count, 'refunded', v_refund);
end;
$$;
revoke all on function public.order_record_return(uuid, jsonb, text, text, text, bigint, public.money_account, bigint, bigint, bigint) from public, anon;
grant execute on function public.order_record_return(uuid, jsonb, text, text, text, bigint, public.money_account, bigint, bigint, bigint) to authenticated;

-- A screen left open must not undo what happened after it was loaded ------------
create function public.admin_update_order_seen(
  p_seen timestamptz,
  p_order_id uuid,
  p_status public.order_status,
  p_payment_status public.payment_status,
  p_note text default null,
  p_shipment_number text default null,
  p_courier text default null,
  p_tracking_url text default null,
  p_proof_status text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.has_any_role(array['support','warehouse','admin','super_admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  perform 1 from public.orders where id = p_order_id and updated_at = p_seen for update;
  if not found then raise exception 'STALE_SCREEN' using errcode = '22023'; end if;
  perform public.admin_update_order(p_order_id, p_status, p_payment_status, p_note, p_shipment_number, p_courier, p_tracking_url, p_proof_status);
end;
$$;
revoke all on function public.admin_update_order_seen(timestamptz, uuid, public.order_status, public.payment_status, text, text, text, text, text) from public, anon;
grant execute on function public.admin_update_order_seen(timestamptz, uuid, public.order_status, public.payment_status, text, text, text, text, text) to authenticated;

-- The warning covers partly returned orders too, and stops when there is nothing to give back.
create or replace function public.money_report(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_start date;
  v_from date;
  v_result jsonb;
begin
  perform private.money_guard();
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'INVALID_PERIOD' using errcode = '22023';
  end if;
  select start_date into v_start from public.money_settings;
  v_from := greatest(p_from, v_start);

  with profit as (
    select p.line, p.category_id, p.amount_minor, p.occurred_on
    from private.money_profit p where p.occurred_on between v_start and p_to
  ), period as (
    select * from profit where occurred_on >= v_from
  ), flows as (
    select * from private.money_flows f where f.occurred_on between v_start and p_to
  ), totals as (
    select coalesce(sum(amount_minor), 0)::bigint as all_time from profit
  )
  select jsonb_build_object(
    'startDate', v_start,
    'net', (select coalesce(sum(amount_minor), 0) from period),
    'lines', (select coalesce(jsonb_object_agg(line, amount), '{}'::jsonb)
      from (select line, sum(amount_minor) as amount from period group by line) l),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nameAr', c.name_ar, 'nameEn', c.name_en, 'amount', e.amount) order by e.amount), '[]'::jsonb)
      from (select category_id, sum(amount_minor) as amount from period where line = 'expense' group by category_id) e
      join public.money_categories c on c.id = e.category_id),
    'cashIn', (select coalesce(sum(amount_minor), 0) from flows
      where occurred_on >= v_from and amount_minor > 0 and kind not in ('transfer','opening')),
    'cashOut', (select coalesce(-sum(amount_minor), 0) from flows
      where occurred_on >= v_from and amount_minor < 0 and kind not in ('transfer','opening')),
    'cashByKind', (select coalesce(jsonb_object_agg(kind, amount), '{}'::jsonb)
      from (select kind, sum(amount_minor) as amount from flows
        where occurred_on >= v_from and kind <> 'transfer' group by kind) k),
    'accounts', (select jsonb_agg(jsonb_build_object(
        'account', a.account,
        'opening', (select coalesce(sum(amount_minor), 0) from flows f where f.account = a.account and f.occurred_on < v_from),
        'in', (select coalesce(sum(amount_minor), 0) from flows f where f.account = a.account and f.occurred_on >= v_from and f.amount_minor > 0),
        'out', (select coalesce(-sum(amount_minor), 0) from flows f where f.account = a.account and f.occurred_on >= v_from and f.amount_minor < 0),
        'closing', (select coalesce(sum(amount_minor), 0) from flows f where f.account = a.account)
      ) order by a.account)
      from unnest(enum_range(null::public.money_account)) a(account)),
    'partners', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', m.id, 'name', m.name, 'shareBps', m.share_bps, 'active', m.is_active,
        'periodShare', p.share,
        'totalShare', a.share,
        'taken', (select coalesce(-sum(amount_minor), 0) from flows f where f.partner_id = m.id and f.kind = 'partner_withdrawal'),
        'added', (select coalesce(sum(amount_minor), 0) from flows f where f.partner_id = m.id and f.kind = 'partner_deposit')
      ) order by m.share_bps desc, m.id), '[]'::jsonb)
      from public.money_partners m
      join private.money_shares((select coalesce(sum(amount_minor), 0)::bigint from period)) p on p.partner_id = m.id
      join private.money_shares((select all_time from totals)) a on a.partner_id = m.id),
    'deliveredOrders', (select count(*) from private.money_orders o where o.delivered_on between v_from and p_to)
      + (select count(*) from public.money_sales s where s.delivered_on between v_from and p_to),
    'deliveredPieces', (select coalesce(sum(o.pieces), 0) from private.money_orders o where o.delivered_on between v_from and p_to)
      + (select coalesce(sum(s.pieces), 0) from public.money_sales s where s.delivered_on between v_from and p_to),
    'pendingCount', (select count(*) from public.money_sales s where s.status = 'pending' and s.sold_on >= v_start)
      + (select count(*) from private.money_orders o where o.delivered_on is null and o.closed_on is null and o.sold_on >= v_start),
    'pendingValue', (select coalesce(sum(s.price_minor + s.shipping_charged_minor), 0) from public.money_sales s where s.status = 'pending' and s.sold_on >= v_start)
      + (select coalesce(sum(o.total_minor), 0) from private.money_orders o where o.delivered_on is null and o.closed_on is null and o.sold_on >= v_start),
    'missingCost', (select count(*) from private.money_orders o where o.delivered_on between v_from and p_to and o.cost_minor is null),
    'estimatedCourier', (select count(*) from private.money_orders o
      where coalesce(o.delivered_on, case when o.was_shipped then o.closed_on end) between v_from and p_to and o.courier_estimated),
    -- Cancelled or returned website orders where the customer's money has not been recorded as given back.
    'refundMissing', (select count(*) from private.money_orders o
      where coalesce(o.closed_on, o.delivered_on) between v_from and p_to and o.refunded_minor = 0
        and ((o.closed_on is not null and o.advance_minor > 0) or (o.delivered_on is not null and o.status in ('returned','partially_returned')))
        -- Staff said there is nothing to give back (a swap, or nothing was paid).
        and not exists (select 1 from public.money_order_extras x where x.order_id = o.id and x.no_refund)
        -- A finished return request says what was agreed: a refund is recorded with it, an exchange needs none.
        and not exists (select 1 from public.return_requests q where q.order_id = o.id
          and (q.refund_completed_at is not null or q.status::text = 'completed'))),
    -- Delivered, paid ahead of delivery in theory, but no payment was ever approved: no money is in the book.
    'unpaid', (select count(*) from private.money_orders o
      where o.delivered_on between v_from and p_to and o.payment_method <> 'cod' and o.advance_minor = 0 and o.total_minor > 0),
    'productsWithoutCost', (select count(*) from public.products p where p.status = 'active'
      and not exists (select 1 from public.product_costs c where c.product_id = p.id))
  ) into v_result;
  return v_result;
end;
$$;

-- A partly returned order whose rest comes back later counts its losses then.
create or replace function private.money_order_returned()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_today date := private.money_day(now());
  v_out bigint;
  v_back bigint;
  v_id bigint;
begin
  -- An order cancelled after it left the shop came back too.
  if not (new.status::text in ('returned','partially_returned')
    or (new.status::text = 'cancelled' and new.shipped_at is not null)) then
    return null;
  end if;

  insert into public.money_returns (order_id, returned_on, partial)
  values (new.id, v_today, new.status::text = 'partially_returned')
  on conflict (order_id) do nothing
  returning id into v_id;
  if v_id is null then
    -- The rest of a partly returned order came back later: now the sale is lost.
    update public.money_returns set partial = false
    where order_id = new.id and partial and new.status::text <> 'partially_returned'
    returning id into v_id;
    if v_id is not null then
      perform private.money_keep_losses(v_id,
        coalesce((select x.courier_fee_minor from public.money_order_extras x where x.order_id = new.id), greatest(new.shipping_base_minor, new.shipping_minor)));
    end if;
    return null;
  end if;

  v_out := coalesce((select x.courier_fee_minor from public.money_order_extras x where x.order_id = new.id), greatest(new.shipping_base_minor, new.shipping_minor));

  -- A partial return or an exchange keeps the customer, so what won them is not lost.
  if new.status::text <> 'partially_returned' and not exists (
    select 1 from public.return_requests r where r.order_id = new.id
      and r.resolution::text = 'exchange' and r.status::text in ('received','completed')
  ) then
    perform private.money_keep_losses(v_id, v_out);
  end if;

  select coalesce(sum(coalesce(i.amount_minor, v_out)), 0) into v_back
  from public.money_return_items i where i.paid_to_courier;
  if v_back > 0 then
    -- A charge already typed in by hand is left as it is.
    insert into public.money_order_extras as x (order_id, return_fee_minor, refunded_on, updated_by)
    values (new.id, v_back, v_today, (select auth.uid()))
    on conflict (order_id) do update set
      return_fee_minor = excluded.return_fee_minor,
      refunded_on = coalesce(x.refunded_on, excluded.refunded_on),
      updated_at = now()
    where x.return_fee_minor = 0;
  end if;
  return null;
end;
$$;
