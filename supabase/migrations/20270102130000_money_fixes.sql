-- Faults found by checking every money figure with made-up orders.

-- 1. Website orders: free delivery still costs the courier fee; a piece without a cost no
--    longer hides the cost of the others.
create or replace view private.money_orders as
select
  o.id, o.order_number, o.customer_name, o.status::text as status, o.payment_method::text as payment_method,
  o.total_minor, o.shipping_minor,
  private.money_day(o.created_at) as sold_on,
  case when o.delivered_at is not null and o.status::text in ('delivered','partially_returned','returned')
    then private.money_day(o.delivered_at) end as delivered_on,
  -- An order that ended without ever reaching the customer.
  case when o.delivered_at is null and o.status::text in ('cancelled','returned')
    then private.money_day(coalesce(o.cancelled_at, o.updated_at)) end as closed_on,
  o.shipped_at is not null as was_shipped,
  items.pieces,
  coalesce(x.cost_minor, case when items.unknown_cost = 0 then items.cost end) as cost_minor,
  -- Until the real fee is typed in, assume the courier took the area's delivery price,
  -- also when the customer got delivery free.
  coalesce(x.courier_fee_minor, greatest(o.shipping_base_minor, o.shipping_minor)) as courier_fee_minor,
  x.courier_fee_minor is null as courier_estimated,
  coalesce(x.return_fee_minor, 0) as return_fee_minor,
  coalesce(x.refunded_minor, 0) as refunded_minor,
  coalesce(x.refund_account, 'cash'::public.money_account) as refund_account,
  x.refunded_on,
  -- Money received before delivery: the COD deposit, or the whole amount paid online.
  case
    when o.payment_method::text = 'cod' and proof.paid_on is not null then o.cod_deposit_minor
    when o.payment_method::text <> 'cod' and coalesce(proof.paid_on, private.money_day(o.paid_at)) is not null then o.total_minor
    else 0
  end as advance_minor,
  coalesce(proof.paid_on, private.money_day(o.paid_at)) as advance_on,
  (case
    when o.payment_method::text = 'cod' then coalesce(o.cod_deposit_method, 'vodafone_cash')
    when o.payment_method::text = 'paymob' then 'instapay'
    else o.payment_method::text
  end)::public.money_account as advance_account,
  exists (
    select 1 from public.return_requests r
    where r.order_id = o.id and r.status::text in ('received','completed')
  ) as has_return,
  x.cost_minor is not null as cost_typed,
  -- A piece without a cost must not hide the cost of the others.
  coalesce(x.cost_minor, items.cost) as counted_cost_minor
from public.orders o
left join public.money_order_extras x on x.order_id = o.id
left join lateral (
  select private.money_day(max(coalesce(p.reviewed_at, p.created_at))) as paid_on
  from public.payment_proofs p where p.order_id = o.id and p.status = 'approved'
) proof on true
left join lateral (
  select
    coalesce(sum(i.quantity), 0)::integer as pieces,
    coalesce(sum(i.quantity * coalesce(s.unit_cost_minor, c.cost_minor)), 0)::bigint as cost,
    count(*) filter (where coalesce(s.unit_cost_minor, c.cost_minor) is null)::integer as unknown_cost
  from public.order_items i
  left join public.money_item_costs s on s.order_item_id = i.id
  left join public.product_costs c on c.product_id = i.product_id
  where i.order_id = o.id
) items on true;

-- 2. Profit: counts the known cost, and a typed order cost also when pieces go back to stock.
create or replace view private.money_profit as
-- sales outside the website, once delivered
select s.delivered_on as occurred_on, l.line, null::bigint as category_id, l.amount_minor, 'sale'::text as source, s.id::text as ref
from public.money_sales s
cross join lateral (values
  ('sales', s.price_minor), ('delivery', s.shipping_charged_minor), ('goods_cost', -s.cost_minor)
) l(line, amount_minor)
where s.status in ('delivered','returned') and s.delivered_on is not null
union all
select coalesce(s.delivered_on, s.closed_on), 'courier', null, -s.courier_fee_minor, 'sale', s.id::text
from public.money_sales s where s.status in ('delivered','returned')
union all
-- a return or cancellation: what goes back to the customer
select s.closed_on, 'returns', null,
  case when s.delivered_on is not null then -s.refunded_minor else s.deposit_minor - s.refunded_minor end,
  'sale', s.id::text
from public.money_sales s where s.status in ('returned','cancelled')
union all
-- returns recorded before inspection existed, put straight back on the shelf
select s.closed_on, 'goods_cost', null, s.cost_minor, 'sale', s.id::text
from public.money_sales s where s.status = 'returned' and s.delivered_on is not null and s.restocked
  and not exists (select 1 from public.returned_pieces r where r.sale_id = s.id)
union all
select s.closed_on, 'return_fees', null, -s.return_fee_minor, 'sale', s.id::text
from public.money_sales s where s.status = 'returned'
union all
-- website orders, once delivered
select o.delivered_on, l.line, null, l.amount_minor, 'order', o.id::text
from private.money_orders o
cross join lateral (values
  ('sales', o.total_minor - o.shipping_minor), ('delivery', o.shipping_minor), ('goods_cost', -o.counted_cost_minor)
) l(line, amount_minor)
where o.delivered_on is not null
union all
select coalesce(o.delivered_on, o.closed_on), 'courier', null, -o.courier_fee_minor, 'order', o.id::text
from private.money_orders o where o.delivered_on is not null or (o.closed_on is not null and o.was_shipped)
union all
select o.closed_on, 'returns', null, o.advance_minor - o.refunded_minor, 'order', o.id::text
from private.money_orders o where o.closed_on is not null
union all
select coalesce(o.refunded_on, o.delivered_on), 'returns', null, -o.refunded_minor, 'order', o.id::text
from private.money_orders o where o.delivered_on is not null and o.refunded_minor > 0
union all
-- marked returned before inspection existed: the pieces came back
select coalesce(o.refunded_on, o.delivered_on), 'goods_cost', null, o.counted_cost_minor, 'order', o.id::text
from private.money_orders o where o.delivered_on is not null and o.status = 'returned' and not o.has_return
  and not exists (select 1 from public.returned_pieces r where r.order_id = o.id)
union all
select coalesce(o.refunded_on, o.closed_on, o.delivered_on), 'return_fees', null, -o.return_fee_minor, 'order', o.id::text
from private.money_orders o where o.return_fee_minor > 0
union all
select private.money_day(r.refund_completed_at), 'returns', null, -r.refund_amount_minor, 'order', r.order_id::text
from public.return_requests r
where r.refund_completed_at is not null and r.refund_amount_minor > 0 and r.resolution::text = 'refund'
union all
-- pieces put back into stock by a refund cost nothing after all (an exchange sends another one out)
select private.money_day(coalesce(r.received_at, r.completed_at, r.updated_at)), 'goods_cost', null,
  case when x.cost_minor is not null
    then round(x.cost_minor::numeric * ri.restocked_quantity / greatest(n.pieces, 1))::bigint
    else ri.restocked_quantity * coalesce(s.unit_cost_minor, c.cost_minor, 0) end, 'order', r.order_id::text
from public.return_requests r
join public.return_request_items ri on ri.return_request_id = r.id
join public.order_items i on i.id = ri.order_item_id
left join public.money_item_costs s on s.order_item_id = i.id
left join public.product_costs c on c.product_id = i.product_id
left join public.money_order_extras x on x.order_id = r.order_id
left join lateral (select sum(z.quantity)::integer as pieces from public.order_items z where z.order_id = r.order_id) n on true
where r.status::text in ('received','completed') and ri.restocked_quantity > 0
  and r.resolution::text in ('refund','store_credit')
union all
-- inspection: a good piece that had been counted as sold is stock again...
select p.inspected_on, 'goods_cost', null, p.cost_minor,
  case when p.sale_id is null then 'order' else 'sale' end, coalesce(p.order_id::text, p.sale_id::text)
from private.returned_costs p
where p.verdict = 'good' and p.was_delivered and p.source <> 'return'
union all
-- ...a faulty one is a loss, shown on its own line (moved there if it was already counted as sold)
select p.inspected_on, l.line, null, l.amount_minor,
  case when p.sale_id is null then 'order' else 'sale' end, coalesce(p.order_id::text, p.sale_id::text)
from private.returned_costs p
cross join lateral (values
  ('goods_cost', case when p.was_delivered and (p.source <> 'return' or p.refunded_return) then p.cost_minor else 0 end),
  ('damaged', -p.cost_minor)
) l(line, amount_minor)
where p.verdict = 'problem' and l.amount_minor <> 0
union all
-- ...until it is repaired
select p.fixed_on, 'damaged', null, p.cost_minor,
  case when p.sale_id is null then 'order' else 'sale' end, coalesce(p.order_id::text, p.sale_id::text)
from private.returned_costs p
where p.verdict = 'problem' and p.fixed_on is not null
union all
-- money typed in by hand that changes profit (buying stock and partner money do not)
select e.occurred_on,
  case e.kind when 'expense' then 'expense' when 'other_income' then 'other_income' else 'adjustment' end,
  e.category_id, e.amount_minor, 'manual', e.id::text
from public.money_entries e
where e.voided_at is null and e.kind in ('expense','other_income','adjustment')
-- workers' pay
union all
select x.occurred_on, 'workers'::text, null::bigint, -x.amount_minor, x.source, x.ref
from (
  select
    case when w.order_id is not null then coalesce(o.delivered_on, o.closed_on)
      when w.sale_id is not null then coalesce(s.delivered_on, s.closed_on)
      else w.done_on end as occurred_on,
    w.amount_minor,
    case when w.order_id is not null then 'order' when w.sale_id is not null then 'sale' else 'work' end as source,
    coalesce(w.order_id::text, w.sale_id::text, w.id::text) as ref
  from public.workshop_work w
  left join private.money_orders o on o.id = w.order_id
  left join public.money_sales s on s.id = w.sale_id
  where w.voided_at is null and w.amount_minor <> 0
) x
where x.occurred_on is not null;

-- 3. The summary: no false "not refunded" warning after an exchange; warns about
--    delivered orders with no payment recorded.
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
        and ((o.closed_on is not null and o.advance_minor > 0) or (o.delivered_on is not null and o.status = 'returned'))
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

-- 4. The list says whether a cost was typed by hand, so saving the form does not freeze it.
create or replace function public.money_sales_list(p_from date, p_to date, p_view text default 'period', p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  perform private.money_guard();
  with rows as (
    select 'sale'::text as source, s.id::text as id, s.id as sale_no, null::text as order_number,
      s.sold_on, s.delivered_on, s.closed_on, s.status, s.customer_name, s.channel, s.description, s.pieces,
      s.price_minor, s.shipping_charged_minor, s.cost_minor, s.courier_fee_minor, s.return_fee_minor,
      s.refunded_minor, s.deposit_minor, s.deposit_account::text as deposit_account,
      s.collect_account::text as collect_account, s.courier_paid_from::text as courier_paid_from,
      s.refund_account::text as refund_account, s.note, false as courier_estimated, s.restocked, true as cost_typed,
      coalesce((select jsonb_agg(jsonb_build_object('variantId', i.variant_id, 'quantity', i.quantity,
          'labelAr', i.label_ar, 'labelEn', i.label_en,
          'toMake', case when s.status = 'pending' and i.variant_id is not null then i.quantity - i.allocated else 0 end) order by i.id)
        from public.money_sale_items i where i.sale_id = s.id), '[]'::jsonb) as items
    from public.money_sales s, public.money_settings m
    where s.sold_on >= m.start_date or s.delivered_on >= m.start_date
    union all
    select 'order', o.id::text, null, o.order_number,
      o.sold_on, o.delivered_on, o.closed_on,
      case when o.status = 'returned' then 'returned' when o.status = 'cancelled' then 'cancelled'
        when o.delivered_on is not null then 'delivered' else 'pending' end,
      o.customer_name, 'website', null, o.pieces,
      o.total_minor - o.shipping_minor, o.shipping_minor, o.cost_minor, o.courier_fee_minor, o.return_fee_minor,
      o.refunded_minor, o.advance_minor, o.advance_account::text, null, null, o.refund_account::text, null, o.courier_estimated, true, o.cost_typed, '[]'::jsonb
    from private.money_orders o, public.money_settings m
    where o.sold_on >= m.start_date or o.delivered_on >= m.start_date
  ), chosen as (
    select * from rows r
    where case when p_view = 'pending' then r.status = 'pending'
      else coalesce(r.delivered_on, r.closed_on, r.sold_on) between p_from and p_to end
  ), earned as (
    select p.source, p.ref, sum(p.amount_minor) as profit from private.money_profit p group by p.source, p.ref
  )
  select jsonb_build_object(
    'total', (select count(*) from chosen),
    'rows', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('profit', coalesce(e.profit, 0))
        order by c.sold_on desc, c.sale_no desc nulls last, c.id)
      from (select * from chosen order by sold_on desc, sale_no desc nulls last, id
        limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)) c
      left join earned e on e.source = c.source and e.ref = c.id), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- 5. The same money cannot be recorded as given back twice.
create or replace function public.money_save_order(p_order_id uuid, p_cost bigint, p_courier bigint,
  p_return_fee bigint default 0, p_refunded bigint default 0, p_refund_account public.money_account default 'cash')
returns void language plpgsql security definer set search_path = '' as $$
declare v_order private.money_orders%rowtype;
begin
  perform private.money_guard();
  select * into v_order from private.money_orders where id = p_order_id;
  if v_order.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  -- What the returns screen already gave back cannot be given back again.
  if coalesce(p_refunded, 0) > v_order.refunded_minor and coalesce(p_refunded, 0) >
      (case when v_order.delivered_on is not null then v_order.total_minor else v_order.advance_minor end)
      - (select coalesce(sum(r.refund_amount_minor), 0) from public.return_requests r
          where r.order_id = p_order_id and r.refund_completed_at is not null) then
    raise exception 'REFUND_TOO_BIG' using errcode = '22023';
  end if;
  insert into public.money_order_extras as x (order_id, cost_minor, courier_fee_minor, return_fee_minor,
    refunded_minor, refund_account, refunded_on, updated_by)
  values (p_order_id, p_cost, p_courier, coalesce(p_return_fee, 0), coalesce(p_refunded, 0),
    coalesce(p_refund_account, 'cash'),
    case when coalesce(p_refunded, 0) > 0 or coalesce(p_return_fee, 0) > 0 then private.money_day(now()) end,
    (select auth.uid()))
  on conflict (order_id) do update set
    cost_minor = excluded.cost_minor,
    courier_fee_minor = excluded.courier_fee_minor,
    return_fee_minor = excluded.return_fee_minor,
    refunded_minor = excluded.refunded_minor,
    refund_account = excluded.refund_account,
    refunded_on = case
      when excluded.refunded_minor = x.refunded_minor and excluded.return_fee_minor = x.return_fee_minor then x.refunded_on
      else excluded.refunded_on end,
    updated_by = excluded.updated_by,
    updated_at = now();
end;
$$;

create function private.check_refund_room()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.refund_completed_at is not null and old.refund_completed_at is null and new.refund_amount_minor > (
    select o.total_minor
      - coalesce((select x.refunded_minor from public.money_order_extras x where x.order_id = o.id), 0)
      - coalesce((select sum(r.refund_amount_minor) from public.return_requests r
          where r.order_id = o.id and r.id <> new.id and r.refund_completed_at is not null), 0)
    from public.orders o where o.id = new.order_id
  ) then
    raise exception 'INVALID_REFUND_AMOUNT' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.check_refund_room() from public, anon, authenticated;
create trigger return_requests_refund_room
before update on public.return_requests
for each row execute function private.check_refund_room();

-- 6. Approving or rejecting a receipt after the parcel left keeps the order where it is.
--    Before, approving it moved a delivered order back to "confirmed" and out of the profit.
do $$
declare v_definition text; v_name text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'public.admin_update_order(uuid,public.order_status,public.payment_status,text,text,text,text,text)'::regprocedure);
  foreach v_name in array array['confirmed', 'payment_review'] loop
    if position('v_status := ''' || v_name || ''';' in v_definition) = 0 then
      raise exception 'admin_update_order is not the version this change expects';
    end if;
    v_definition := replace(v_definition, 'v_status := ''' || v_name || ''';',
      'v_status := case when v_previous.status in (''shipped'', ''out_for_delivery'', ''delivered'') then v_previous.status else ''' || v_name || ''' end;');
  end loop;
  execute v_definition;
end;
$$;

-- 7. The courier estimate for returns follows the same rule.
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
  if v_id is null then return null; end if;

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

create or replace view private.money_return_rows as
select
  r.id,
  case when r.order_id is null then 'sale' else 'order' end as source,
  coalesce(r.order_id::text, r.sale_id::text) as ref,
  o.order_number,
  coalesce(o.customer_name, s.customer_name) as customer_name,
  s.description,
  r.returned_on,
  r.partial,
  (case
    -- A partial return or an exchange keeps the sale, so the delivery that made it is not lost.
    when r.partial or exists (select 1 from public.return_requests q where q.order_id = r.order_id
      and q.resolution::text = 'exchange' and q.status::text in ('received','completed')) then 0
    when r.sale_id is not null then s.courier_fee_minor
    when o.shipped_at is not null or o.delivered_at is not null then coalesce(x.courier_fee_minor, greatest(o.shipping_base_minor, o.shipping_minor))
    else 0
  end)::bigint as out_minor,
  coalesce(x.return_fee_minor, s.return_fee_minor, 0)::bigint as back_minor,
  extra.losses,
  extra.total as losses_minor,
  r.back_name_ar,
  r.back_name_en
from public.money_returns r
left join public.orders o on o.id = r.order_id
left join public.money_order_extras x on x.order_id = r.order_id
left join public.money_sales s on s.id = r.sale_id
left join lateral (
  select
    coalesce(jsonb_agg(jsonb_build_object('nameAr', l.name_ar, 'nameEn', l.name_en, 'amount', l.amount_minor) order by l.id), '[]'::jsonb) as losses,
    coalesce(sum(l.amount_minor), 0)::bigint as total
  from public.money_return_losses l where l.return_id = r.id
) extra on true;

-- 8. All the product costs in one go.
create function public.money_save_product_costs(p_costs jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  perform private.money_guard();
  if p_costs is null or jsonb_typeof(p_costs) <> 'array' or jsonb_array_length(p_costs) > 1000 then
    raise exception 'INVALID_AMOUNT' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_to_recordset(p_costs) as x("productId" bigint, cost bigint)
      where x.cost is null or x.cost < 0 or x.cost > 10000000000) then
    raise exception 'INVALID_AMOUNT' using errcode = '22023';
  end if;
  insert into public.product_costs (product_id, cost_minor)
  select p.id, x.cost from jsonb_to_recordset(p_costs) as x("productId" bigint, cost bigint)
  join public.products p on p.id = x."productId"
  on conflict (product_id) do update set cost_minor = excluded.cost_minor, updated_at = now()
  where public.product_costs.cost_minor <> excluded.cost_minor;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.money_save_product_costs(jsonb) from public, anon;
grant execute on function public.money_save_product_costs(jsonb) to authenticated;
