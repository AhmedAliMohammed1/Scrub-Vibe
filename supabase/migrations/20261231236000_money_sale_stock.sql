-- A sale made outside the website takes its pieces from the same stock as the shop:
-- held while it waits, gone once received, back if it is cancelled or returned.

create table public.money_sale_items (
  id bigint generated always as identity primary key,
  sale_id bigint not null references public.money_sales(id) on delete cascade,
  variant_id bigint references public.product_variants(id) on delete set null,
  -- What it was called when it was sold, kept even if the product is removed.
  label_ar text not null,
  label_en text not null,
  quantity integer not null check (quantity between 1 and 1000),
  unique (sale_id, variant_id)
);
create index money_sale_items_variant_id_idx on public.money_sale_items(variant_id);
alter table public.money_sale_items enable row level security;
revoke all on public.money_sale_items from public, anon, authenticated;

alter table public.money_sales
  -- What the stock counts currently reflect for this sale.
  add column stock_state text not null default 'in' check (stock_state in ('held','out','in')),
  -- A received sale that came back: did the pieces go back on the shelf?
  add column restocked boolean not null default true;

create function private.money_product_title(p_product_id bigint, p_locale text)
returns text language sql stable security definer set search_path = '' as $$
  select t.title from public.product_translations t
  where t.product_id = p_product_id order by (t.locale = p_locale) desc limit 1
$$;

-- "Navy · M": what tells one piece of a product from another.
create function private.money_variant_options(p_variant_id bigint, p_locale text)
returns text language sql stable security definer set search_path = '' as $$
  select string_agg(case when p_locale = 'ar' then ov.label_ar else ov.label_en end, ' · ' order by o.position, o.id)
  from public.product_variant_values pv
  join public.product_option_values ov on ov.id = pv.option_value_id
  join public.product_options o on o.id = ov.option_id
  where pv.variant_id = p_variant_id
$$;

create function private.money_variant_label(p_variant_id bigint, p_locale text)
returns text language sql stable security definer set search_path = '' as $$
  select concat_ws(' · ', private.money_product_title(v.product_id, p_locale), private.money_variant_options(v.id, p_locale))
  from public.product_variants v where v.id = p_variant_id
$$;
revoke all on function private.money_product_title(bigint, text), private.money_variant_options(bigint, text),
  private.money_variant_label(bigint, text) from public, anon, authenticated;

-- Moves a sale's pieces between held (reserved), out (gone) and in (on the shelf).
create function private.money_move_stock(p_sale_id bigint, p_to text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_from text;
  v_item record;
  v_stock public.inventory%rowtype;
  v_on_hand integer;
  v_reserved integer;
  v_actor uuid := (select auth.uid());
begin
  select stock_state into v_from from public.money_sales where id = p_sale_id for update;
  if v_from is null or v_from = p_to then return; end if;
  -- Always in the same order, so two staff saving at once cannot lock each other out.
  for v_item in
    select variant_id, quantity, label_ar, label_en from public.money_sale_items
    where sale_id = p_sale_id and variant_id is not null order by variant_id
  loop
    select * into v_stock from public.inventory where variant_id = v_item.variant_id for update;
    v_on_hand := coalesce(v_stock.on_hand, 0);
    v_reserved := coalesce(v_stock.reserved, 0);
    if v_stock.variant_id is null
      or (v_from = 'in' and v_on_hand - v_reserved < v_item.quantity)
      or (p_to = 'out' and v_on_hand < v_item.quantity)
    then
      -- Both names, so the screen can show the one in its own language.
      raise exception 'STOCK_SHORT' using errcode = 'P0001', detail = v_item.label_ar || E'\n' || v_item.label_en;
    end if;
    if v_from = 'held' then v_reserved := greatest(0, v_reserved - v_item.quantity); end if;
    if v_from = 'out' then v_on_hand := v_on_hand + v_item.quantity; end if;
    if p_to = 'held' then v_reserved := v_reserved + v_item.quantity; end if;
    if p_to = 'out' then v_on_hand := v_on_hand - v_item.quantity; end if;
    update public.inventory set on_hand = v_on_hand, reserved = v_reserved, updated_at = now()
    where variant_id = v_item.variant_id;
    insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
    select v_item.variant_id, m.kind::public.inventory_movement_type, m.delta, 'money_sale', p_sale_id::text,
      'Sale outside the website', v_actor
    from (values
      ('release', -v_item.quantity, v_from = 'held' and p_to = 'in'),
      ('return', v_item.quantity, v_from = 'out'),
      ('reservation', v_item.quantity, p_to = 'held'),
      ('sale', -v_item.quantity, p_to = 'out')
    ) m(kind, delta, happened) where m.happened;
  end loop;
  update public.money_sales set stock_state = p_to where id = p_sale_id;
end;
$$;
revoke all on function private.money_move_stock(bigint, text) from public, anon, authenticated;

-- Puts the stock where the sale's status says it should be.
create function private.money_sync_stock(p_sale_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_to text;
begin
  select case
    when status = 'pending' then 'held'
    when status = 'delivered' then 'out'
    when status = 'returned' and delivered_on is not null and not restocked then 'out'
    else 'in'
  end into v_to from public.money_sales where id = p_sale_id;
  perform private.money_move_stock(p_sale_id, v_to);
end;
$$;
revoke all on function private.money_sync_stock(bigint) from public, anon, authenticated;

-- What can be picked for a sale, with how many are free to sell.
create function public.money_stock_options()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  perform private.money_guard();
  select coalesce(jsonb_agg(jsonb_build_object(
      'variantId', v.id, 'productId', p.id,
      'productAr', private.money_product_title(p.id, 'ar'), 'productEn', private.money_product_title(p.id, 'en'),
      'optionAr', private.money_variant_options(v.id, 'ar'), 'optionEn', private.money_variant_options(v.id, 'en'),
      'available', coalesce(i.on_hand - i.reserved, 0),
      'priceMinor', coalesce(v.price_override_minor, p.base_price_minor),
      'costMinor', c.cost_minor
    ) order by p.id, v.id), '[]'::jsonb) into v_result
  from public.product_variants v
  join public.products p on p.id = v.product_id
  left join public.inventory i on i.variant_id = v.id
  left join public.product_costs c on c.product_id = p.id
  where v.is_active and p.status::text <> 'archived';
  return v_result;
end;
$$;

-- Saving, moving and removing a sale now carry the stock with them --------------
create or replace function public.money_save_sale(p_id bigint, p jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint := p_id;
  v_old public.money_sales%rowtype;
  v_sold date := (p ->> 'sold_on')::date;
  v_price bigint := coalesce((p ->> 'price_minor')::bigint, 0);
  v_shipping bigint := coalesce((p ->> 'shipping_charged_minor')::bigint, 0);
  v_deposit bigint := coalesce((p ->> 'deposit_minor')::bigint, 0);
  v_items jsonb := p -> 'items';
  v_pieces integer := coalesce((p ->> 'pieces')::integer, 1);
begin
  perform private.money_guard();
  perform private.money_check_date(v_sold);
  if v_deposit > v_price + v_shipping then raise exception 'DEPOSIT_TOO_BIG' using errcode = '22023'; end if;
  if v_items is not null then
    if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) > 50 or exists (
      select 1 from jsonb_array_elements(v_items) x
      where coalesce((x ->> 'quantity')::integer, 0) not between 1 and 1000
        or not exists (select 1 from public.product_variants v where v.id = (x ->> 'variant_id')::bigint
          and (v.is_active or exists (select 1 from public.money_sale_items s where s.sale_id = v_id and s.variant_id = v.id)))
    ) then
      raise exception 'INVALID_ITEMS' using errcode = '22023';
    end if;
    -- With pieces picked from stock, their number is the number of pieces.
    if jsonb_array_length(v_items) > 0 then
      select sum((x ->> 'quantity')::integer) into v_pieces from jsonb_array_elements(v_items) x;
    end if;
  end if;

  if v_id is not null then
    select * into v_old from public.money_sales where id = v_id for update;
    if v_old.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if v_old.delivered_on < v_sold or v_old.closed_on < v_sold then raise exception 'DATE_ORDER' using errcode = '22023'; end if;
    update public.money_sales set
      sold_on = v_sold,
      customer_name = nullif(trim(p ->> 'customer_name'), ''),
      channel = coalesce(p ->> 'channel', 'instagram'),
      description = nullif(trim(p ->> 'description'), ''),
      pieces = v_pieces,
      price_minor = v_price,
      cost_minor = (p ->> 'cost_minor')::bigint,
      shipping_charged_minor = v_shipping,
      courier_fee_minor = coalesce((p ->> 'courier_fee_minor')::bigint, 0),
      deposit_minor = v_deposit,
      deposit_account = coalesce((p ->> 'deposit_account')::public.money_account, 'vodafone_cash'),
      collect_account = coalesce((p ->> 'collect_account')::public.money_account, 'courier'),
      courier_paid_from = coalesce((p ->> 'courier_paid_from')::public.money_account, 'courier'),
      note = nullif(trim(p ->> 'note'), ''),
      updated_at = now()
    where id = v_id;
  else
    insert into public.money_sales (sold_on, customer_name, channel, description, pieces, price_minor, cost_minor,
      shipping_charged_minor, courier_fee_minor, deposit_minor, deposit_account, collect_account, courier_paid_from,
      note, created_by)
    values (v_sold, nullif(trim(p ->> 'customer_name'), ''), coalesce(p ->> 'channel', 'instagram'),
      nullif(trim(p ->> 'description'), ''), v_pieces, v_price, (p ->> 'cost_minor')::bigint,
      v_shipping, coalesce((p ->> 'courier_fee_minor')::bigint, 0), v_deposit,
      coalesce((p ->> 'deposit_account')::public.money_account, 'vodafone_cash'),
      coalesce((p ->> 'collect_account')::public.money_account, 'courier'),
      coalesce((p ->> 'courier_paid_from')::public.money_account, 'courier'),
      nullif(trim(p ->> 'note'), ''), (select auth.uid()))
    returning id into v_id;
  end if;

  -- Replace the picked pieces only when they changed, so saving a note does not touch stock.
  if v_items is not null and (
    select coalesce(jsonb_object_agg(variant_id, quantity), '{}'::jsonb) from (
      select (x ->> 'variant_id')::bigint as variant_id, sum((x ->> 'quantity')::integer) as quantity
      from jsonb_array_elements(v_items) x group by 1) wanted
  ) <> (
    select coalesce(jsonb_object_agg(s.variant_id, s.quantity), '{}'::jsonb)
    from public.money_sale_items s where s.sale_id = v_id and s.variant_id is not null
  ) then
    perform private.money_move_stock(v_id, 'in');
    delete from public.money_sale_items where sale_id = v_id;
    insert into public.money_sale_items (sale_id, variant_id, label_ar, label_en, quantity)
    select v_id, w.variant_id, private.money_variant_label(w.variant_id, 'ar'),
      private.money_variant_label(w.variant_id, 'en'), w.quantity
    from (select (x ->> 'variant_id')::bigint as variant_id, sum((x ->> 'quantity')::integer)::integer as quantity
      from jsonb_array_elements(v_items) x group by 1) w
    order by w.variant_id;
  end if;
  perform private.money_sync_stock(v_id);
  return v_id;
end;
$$;

drop function public.money_set_sale_status(bigint, text, date, bigint, bigint, public.money_account);
create function public.money_set_sale_status(p_id bigint, p_status text, p_date date,
  p_return_fee bigint default 0, p_refunded bigint default 0, p_refund_account public.money_account default 'cash',
  p_restock boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare v_sale public.money_sales%rowtype;
begin
  perform private.money_guard();
  if p_status is null or p_status not in ('pending','delivered','returned','cancelled') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;
  select * into v_sale from public.money_sales where id = p_id for update;
  if v_sale.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_status <> 'pending' then
    perform private.money_check_date(p_date);
    if p_date < v_sale.sold_on or p_date < coalesce(v_sale.delivered_on, v_sale.sold_on) and p_status <> 'delivered' then
      raise exception 'DATE_ORDER' using errcode = '22023';
    end if;
  end if;
  if p_status = 'cancelled' and v_sale.delivered_on is not null then
    raise exception 'ALREADY_DELIVERED' using errcode = '22023';
  end if;
  if coalesce(p_refunded, 0) > (case when v_sale.delivered_on is not null
      then v_sale.price_minor + v_sale.shipping_charged_minor else v_sale.deposit_minor end) then
    raise exception 'REFUND_TOO_BIG' using errcode = '22023';
  end if;

  update public.money_sales set
    status = p_status,
    delivered_on = case p_status when 'delivered' then p_date when 'returned' then delivered_on else null end,
    closed_on = case when p_status in ('returned','cancelled') then p_date end,
    return_fee_minor = case when p_status = 'returned' then coalesce(p_return_fee, 0) else 0 end,
    refunded_minor = case when p_status in ('returned','cancelled') then coalesce(p_refunded, 0) else 0 end,
    refund_account = coalesce(p_refund_account, 'cash'),
    restocked = case when p_status = 'returned' then coalesce(p_restock, true) else true end,
    updated_at = now()
  where id = p_id;
  perform private.money_sync_stock(p_id);
end;
$$;


create or replace function public.money_delete_sale(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  perform 1 from public.money_sales where id = p_id and status = 'pending' and deposit_minor = 0 for update;
  if not found then raise exception 'ONLY_UNPAID_PENDING' using errcode = 'P0001'; end if;
  perform private.money_move_stock(p_id, 'in');
  delete from public.money_sales where id = p_id;
end;
$$;

revoke all on function
  public.money_stock_options(),
  public.money_set_sale_status(bigint, text, date, bigint, bigint, public.money_account, boolean)
  from public, anon;
grant execute on function
  public.money_stock_options(),
  public.money_set_sale_status(bigint, text, date, bigint, bigint, public.money_account, boolean)
  to authenticated;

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
-- a return or cancellation: what goes back to the customer, and the pieces that come back
select s.closed_on, 'returns', null,
  case when s.delivered_on is not null then -s.refunded_minor else s.deposit_minor - s.refunded_minor end,
  'sale', s.id::text
from public.money_sales s where s.status in ('returned','cancelled')
union all
select s.closed_on, 'goods_cost', null, s.cost_minor, 'sale', s.id::text
from public.money_sales s where s.status = 'returned' and s.delivered_on is not null and s.restocked
union all
select s.closed_on, 'return_fees', null, -s.return_fee_minor, 'sale', s.id::text
from public.money_sales s where s.status = 'returned'
union all
-- website orders, once delivered
select o.delivered_on, l.line, null, l.amount_minor, 'order', o.id::text
from private.money_orders o
cross join lateral (values
  ('sales', o.total_minor - o.shipping_minor), ('delivery', o.shipping_minor), ('goods_cost', -coalesce(o.cost_minor, 0))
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
-- marked returned on the order itself, with no return request: the pieces came back
select coalesce(o.refunded_on, o.delivered_on), 'goods_cost', null, coalesce(o.cost_minor, 0), 'order', o.id::text
from private.money_orders o where o.delivered_on is not null and o.status = 'returned' and not o.has_return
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
  ri.restocked_quantity * coalesce(s.unit_cost_minor, c.cost_minor, 0), 'order', r.order_id::text
from public.return_requests r
join public.return_request_items ri on ri.return_request_id = r.id
join public.order_items i on i.id = ri.order_item_id
left join public.money_item_costs s on s.order_item_id = i.id
left join public.product_costs c on c.product_id = i.product_id
where r.status::text in ('received','completed') and ri.restocked_quantity > 0
  and r.resolution::text in ('refund','store_credit')
union all
-- money typed in by hand that changes profit (buying stock and partner money do not)
select e.occurred_on,
  case e.kind when 'expense' then 'expense' when 'other_income' then 'other_income' else 'adjustment' end,
  e.category_id, e.amount_minor, 'manual', e.id::text
from public.money_entries e
where e.voided_at is null and e.kind in ('expense','other_income','adjustment');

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
      s.refund_account::text as refund_account, s.note, false as courier_estimated, s.restocked,
      coalesce((select jsonb_agg(jsonb_build_object('variantId', i.variant_id, 'quantity', i.quantity,
          'labelAr', i.label_ar, 'labelEn', i.label_en) order by i.id)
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
      o.refunded_minor, o.advance_minor, o.advance_account::text, null, null, o.refund_account::text, null, o.courier_estimated, true, '[]'::jsonb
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
