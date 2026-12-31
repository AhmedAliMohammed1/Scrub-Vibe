-- The money book: every pound in and out, and the profit that follows from it.
-- Profit is counted when the customer receives an order; cash is counted when it moves.

-- 1. Product cost is private ---------------------------------------------------
-- public.products is readable by every shopper, so the cost moves to a staff-only table.
create table public.product_costs (
  product_id bigint primary key
    references public.products(id) on delete cascade deferrable initially deferred,
  cost_minor bigint not null check (cost_minor >= 0),
  updated_at timestamptz not null default now()
);
alter table public.product_costs enable row level security;
revoke all on public.product_costs from public, anon, authenticated;
grant select on public.product_costs to authenticated;
create policy product_costs_staff_read on public.product_costs for select to authenticated
  using ((select private.has_any_role(array['product_manager','admin','super_admin']::public.app_role[])));

insert into public.product_costs (product_id, cost_minor)
  select id, cost_minor from public.products where cost_minor is not null;
update public.products set cost_minor = null where cost_minor is not null;
update public.product_variants set cost_minor = null where cost_minor is not null;

-- The product forms still send cost_minor; it is moved aside before the row is stored.
create function private.keep_product_cost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.cost_minor is not null then
    insert into public.product_costs (product_id, cost_minor) values (new.id, new.cost_minor)
    on conflict (product_id) do update set cost_minor = excluded.cost_minor, updated_at = now();
    new.cost_minor := null;
  elsif tg_op = 'UPDATE' then
    delete from public.product_costs where product_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function private.keep_product_cost() from public, anon, authenticated;
create trigger products_keep_cost before insert or update of cost_minor on public.products
  for each row execute function private.keep_product_cost();

-- 2. What each sold piece cost on the day it was ordered -----------------------
create table public.money_item_costs (
  order_item_id bigint primary key references public.order_items(id) on delete cascade,
  unit_cost_minor bigint not null check (unit_cost_minor >= 0)
);
alter table public.money_item_costs enable row level security;
revoke all on public.money_item_costs from public, anon, authenticated;

create function private.snapshot_item_cost()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.money_item_costs (order_item_id, unit_cost_minor)
  select new.id, c.cost_minor from public.product_costs c where c.product_id = new.product_id
  on conflict do nothing;
  return null;
end;
$$;
revoke all on function private.snapshot_item_cost() from public, anon, authenticated;
create trigger order_items_snapshot_cost after insert on public.order_items
  for each row execute function private.snapshot_item_cost();

insert into public.money_item_costs (order_item_id, unit_cost_minor)
  select i.id, c.cost_minor from public.order_items i
  join public.product_costs c on c.product_id = i.product_id
  on conflict do nothing;

-- 3. The book ------------------------------------------------------------------
create type public.money_account as enum ('cash', 'vodafone_cash', 'instapay', 'courier');

create table public.money_settings (
  id boolean primary key default true check (id),
  start_date date not null default date '2027-01-01'
);
insert into public.money_settings default values;

create table public.money_categories (
  id bigint generated always as identity primary key,
  name_en text not null check (char_length(name_en) between 2 and 60),
  name_ar text not null check (char_length(name_ar) between 2 and 60),
  is_active boolean not null default true
);
insert into public.money_categories (name_en, name_ar) values
  ('Ads', 'إعلانات'), ('Packaging', 'تغليف'), ('Shipping extras', 'مصاريف شحن إضافية'),
  ('Salaries', 'مرتبات'), ('Rent and bills', 'إيجار وفواتير'), ('Repairs and tools', 'صيانة وأدوات'),
  ('Photography', 'تصوير'), ('Website and apps', 'موقع واشتراكات'), ('Damaged or free pieces', 'قطع تالفة أو هدايا'),
  ('Other', 'مصاريف أخرى');

create table public.money_partners (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 80),
  share_bps integer not null check (share_bps between 0 and 10000),
  is_active boolean not null default true
);

-- Sales made outside the website (the rows of the old spreadsheet).
create table public.money_sales (
  id bigint generated always as identity primary key,
  sold_on date not null,
  customer_name text check (customer_name is null or char_length(customer_name) <= 120),
  channel text not null default 'instagram' check (channel in ('instagram','facebook','whatsapp','tiktok','store','other')),
  description text check (description is null or char_length(description) <= 300),
  pieces integer not null default 1 check (pieces between 1 and 1000),
  price_minor bigint not null check (price_minor between 0 and 10000000000),
  cost_minor bigint not null check (cost_minor between 0 and 10000000000),
  shipping_charged_minor bigint not null default 0 check (shipping_charged_minor between 0 and 10000000000),
  courier_fee_minor bigint not null default 0 check (courier_fee_minor between 0 and 10000000000),
  deposit_minor bigint not null default 0 check (deposit_minor between 0 and 10000000000),
  deposit_account public.money_account not null default 'vodafone_cash',
  collect_account public.money_account not null default 'courier',
  courier_paid_from public.money_account not null default 'courier',
  status text not null default 'pending' check (status in ('pending','delivered','returned','cancelled')),
  delivered_on date,
  closed_on date,
  return_fee_minor bigint not null default 0 check (return_fee_minor between 0 and 10000000000),
  refunded_minor bigint not null default 0 check (refunded_minor between 0 and 10000000000),
  refund_account public.money_account not null default 'cash',
  note text check (note is null or char_length(note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (deposit_minor <= price_minor + shipping_charged_minor),
  check (status <> 'delivered' or delivered_on is not null),
  check (status not in ('returned','cancelled') or closed_on is not null)
);
create index money_sales_dates_idx on public.money_sales (sold_on, delivered_on);

-- What the website does not know about its own orders.
create table public.money_order_extras (
  order_id uuid primary key references public.orders(id) on delete cascade,
  cost_minor bigint check (cost_minor between 0 and 10000000000),
  courier_fee_minor bigint check (courier_fee_minor between 0 and 10000000000),
  return_fee_minor bigint not null default 0 check (return_fee_minor between 0 and 10000000000),
  refunded_minor bigint not null default 0 check (refunded_minor between 0 and 10000000000),
  refund_account public.money_account not null default 'cash',
  refunded_on date,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Money moved by hand. Rows are cancelled, never deleted.
create table public.money_entries (
  id bigint generated always as identity primary key,
  occurred_on date not null,
  account public.money_account not null,
  amount_minor bigint not null check (amount_minor <> 0 and abs(amount_minor) <= 10000000000),
  kind text not null check (kind in ('expense','purchase','other_income','partner_withdrawal','partner_deposit','opening','adjustment','transfer')),
  category_id bigint references public.money_categories(id),
  partner_id bigint references public.money_partners(id),
  transfer_group uuid,
  note text check (note is null or char_length(note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references auth.users(id) on delete set null,
  check (kind <> 'expense' or category_id is not null),
  check (kind not in ('partner_withdrawal','partner_deposit') or partner_id is not null),
  check (kind not in ('expense','purchase','partner_withdrawal') or amount_minor < 0),
  check (kind not in ('other_income','partner_deposit') or amount_minor > 0)
);
create index money_entries_date_idx on public.money_entries (occurred_on) where voided_at is null;

alter table public.money_settings enable row level security;
alter table public.money_categories enable row level security;
alter table public.money_partners enable row level security;
alter table public.money_sales enable row level security;
alter table public.money_order_extras enable row level security;
alter table public.money_entries enable row level security;
-- No direct access: everything goes through the functions below, for admins only.
revoke all on public.money_settings, public.money_categories, public.money_partners,
  public.money_sales, public.money_order_extras, public.money_entries from public, anon, authenticated;

create function private.money_guard()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null
    or not private.has_any_role(array['admin','super_admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end;
$$;

create function private.money_day(p_at timestamptz)
returns date language sql immutable set search_path = '' as $$
  select (p_at at time zone 'Africa/Cairo')::date
$$;

-- 4. Website orders with everything the book needs -----------------------------
create view private.money_orders as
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
  -- Until the real fee is typed in, assume the courier took what the customer paid for delivery.
  coalesce(x.courier_fee_minor, o.shipping_minor) as courier_fee_minor,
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
  ) as has_return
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

-- 5. Every movement of cash ----------------------------------------------------
create view private.money_flows as
-- typed in by hand
select e.occurred_on, e.account, e.amount_minor, e.kind, e.category_id, e.partner_id, e.note,
  'manual'::text as source, null::text as ref, e.id as entry_id
from public.money_entries e where e.voided_at is null
union all
-- sales outside the website
select s.sold_on, s.deposit_account, s.deposit_minor, 'sale_payment', null, null, s.customer_name,
  'sale', s.id::text, null
from public.money_sales s where s.deposit_minor > 0
union all
select s.delivered_on, s.collect_account, s.price_minor + s.shipping_charged_minor - s.deposit_minor,
  'sale_payment', null, null, s.customer_name, 'sale', s.id::text, null
from public.money_sales s
where s.status in ('delivered','returned') and s.delivered_on is not null
  and s.price_minor + s.shipping_charged_minor > s.deposit_minor
union all
select coalesce(s.delivered_on, s.closed_on), s.courier_paid_from, -s.courier_fee_minor, 'courier_fee', null, null,
  s.customer_name, 'sale', s.id::text, null
from public.money_sales s where s.status in ('delivered','returned') and s.courier_fee_minor > 0
union all
select s.closed_on, s.courier_paid_from, -s.return_fee_minor, 'courier_fee', null, null,
  s.customer_name, 'sale', s.id::text, null
from public.money_sales s where s.status = 'returned' and s.return_fee_minor > 0
union all
select s.closed_on, s.refund_account, -s.refunded_minor, 'refund', null, null,
  s.customer_name, 'sale', s.id::text, null
from public.money_sales s where s.status in ('returned','cancelled') and s.refunded_minor > 0
union all
-- website orders
select o.advance_on, o.advance_account, o.advance_minor, 'sale_payment', null, null, o.order_number,
  'order', o.id::text, null
from private.money_orders o where o.advance_minor > 0
union all
select o.delivered_on, 'courier'::public.money_account, o.total_minor - o.advance_minor, 'sale_payment', null, null,
  o.order_number, 'order', o.id::text, null
from private.money_orders o
where o.delivered_on is not null and o.payment_method = 'cod' and o.total_minor > o.advance_minor
union all
select coalesce(o.delivered_on, o.closed_on), 'courier'::public.money_account, -o.courier_fee_minor, 'courier_fee',
  null, null, o.order_number, 'order', o.id::text, null
from private.money_orders o
where o.courier_fee_minor > 0 and (o.delivered_on is not null or (o.closed_on is not null and o.was_shipped))
union all
select coalesce(o.refunded_on, o.closed_on, o.delivered_on), 'courier'::public.money_account, -o.return_fee_minor,
  'courier_fee', null, null, o.order_number, 'order', o.id::text, null
from private.money_orders o where o.return_fee_minor > 0 and coalesce(o.refunded_on, o.closed_on, o.delivered_on) is not null
union all
select coalesce(o.refunded_on, o.closed_on, o.delivered_on), o.refund_account, -o.refunded_minor, 'refund',
  null, null, o.order_number, 'order', o.id::text, null
from private.money_orders o where o.refunded_minor > 0 and coalesce(o.refunded_on, o.closed_on, o.delivered_on) is not null
union all
-- refunds paid through the returns screen
select private.money_day(r.refund_completed_at),
  (case r.refund_method::text
    when 'vodafone_cash' then 'vodafone_cash'
    when 'instapay' then 'instapay'
    when 'bank_transfer' then 'instapay'
    when 'original_payment' then case when o.payment_method = 'cod' then 'cash' else o.advance_account::text end
    else 'cash'
  end)::public.money_account,
  -r.refund_amount_minor, 'refund', null, null, o.order_number, 'order', o.id::text, null
from public.return_requests r
join private.money_orders o on o.id = r.order_id
where r.refund_completed_at is not null and r.refund_amount_minor > 0 and r.resolution::text = 'refund';

-- 6. Every line of profit ------------------------------------------------------
create view private.money_profit as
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
from public.money_sales s where s.status = 'returned' and s.delivered_on is not null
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

revoke all on private.money_orders, private.money_flows, private.money_profit from public, anon, authenticated;

create function private.money_balance(p_account public.money_account, p_until date)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(sum(f.amount_minor), 0)::bigint
  from private.money_flows f, public.money_settings s
  where f.account = p_account and f.occurred_on >= s.start_date and f.occurred_on <= p_until
$$;
revoke all on function private.money_balance(public.money_account, date) from public, anon, authenticated;

-- Each active partner's part of an amount. Whole piasters that add up exactly: what is left
-- over after rounding down goes to the largest remainders.
create function private.money_shares(p_amount bigint)
returns table (partner_id bigint, share bigint) language sql stable security definer set search_path = '' as $$
  with raw as (
    select m.id, m.share_bps, floor(p_amount * m.share_bps / 10000.0)::bigint as whole,
      p_amount * m.share_bps / 10000.0 - floor(p_amount * m.share_bps / 10000.0) as part,
      sum(m.share_bps) over () as total_bps
    from public.money_partners m where m.is_active
  ), ranked as (
    select r.id, r.whole, row_number() over (order by r.part desc, r.share_bps desc, r.id) as place,
      round(p_amount * r.total_bps / 10000.0) - sum(r.whole) over () as leftover
    from raw r
  )
  select id, whole + case when place <= leftover then 1 else 0 end from ranked
$$;
revoke all on function private.money_shares(bigint) from public, anon, authenticated;

-- 7. What the screens read -----------------------------------------------------
create function public.money_report(p_from date, p_to date)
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
        and not exists (select 1 from public.return_requests q where q.order_id = o.id and q.refund_completed_at is not null)),
    'productsWithoutCost', (select count(*) from public.products p where p.status = 'active'
      and not exists (select 1 from public.product_costs c where c.product_id = p.id))
  ) into v_result;
  return v_result;
end;
$$;

-- Sales of both kinds in one list, each with the profit it has made so far.
create function public.money_sales_list(p_from date, p_to date, p_view text default 'period', p_limit integer default 50, p_offset integer default 0)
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
      s.refund_account::text as refund_account, s.note, false as courier_estimated
    from public.money_sales s, public.money_settings m
    where s.sold_on >= m.start_date or s.delivered_on >= m.start_date
    union all
    select 'order', o.id::text, null, o.order_number,
      o.sold_on, o.delivered_on, o.closed_on,
      case when o.status = 'returned' then 'returned' when o.status = 'cancelled' then 'cancelled'
        when o.delivered_on is not null then 'delivered' else 'pending' end,
      o.customer_name, 'website', null, o.pieces,
      o.total_minor - o.shipping_minor, o.shipping_minor, o.cost_minor, o.courier_fee_minor, o.return_fee_minor,
      o.refunded_minor, o.advance_minor, o.advance_account::text, null, null, o.refund_account::text, null, o.courier_estimated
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

create function public.money_ledger(p_from date, p_to date, p_account public.money_account default null, p_limit integer default 100, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  perform private.money_guard();
  with chosen as (
    select f.*, row_number() over (order by f.occurred_on desc, f.entry_id desc nulls last, f.ref, f.kind, f.amount_minor) as n
    from private.money_flows f, public.money_settings s
    where f.occurred_on >= greatest(p_from, s.start_date) and f.occurred_on <= p_to
      and (p_account is null or f.account = p_account)
  )
  select jsonb_build_object(
    'total', (select count(*) from chosen),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'date', c.occurred_on, 'account', c.account, 'amount', c.amount_minor, 'kind', c.kind,
        'categoryAr', k.name_ar, 'categoryEn', k.name_en, 'partner', m.name, 'note', c.note,
        'source', c.source, 'ref', c.ref, 'entryId', c.entry_id
      ) order by c.n)
      from (select * from chosen order by n limit least(greatest(p_limit, 1), 5000) offset greatest(p_offset, 0)) c
      left join public.money_categories k on k.id = c.category_id
      left join public.money_partners m on m.id = c.partner_id), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create function public.money_lookups()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.money_guard();
  return jsonb_build_object(
    'startDate', (select start_date from public.money_settings),
    'today', private.money_day(now()),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nameAr', name_ar, 'nameEn', name_en, 'active', is_active) order by id), '[]'::jsonb) from public.money_categories),
    'partners', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'shareBps', share_bps, 'active', is_active) order by share_bps desc, id), '[]'::jsonb) from public.money_partners),
    'balances', (select jsonb_object_agg(a.account, private.money_balance(a.account, private.money_day(now())))
      from unnest(enum_range(null::public.money_account)) a(account))
  );
end;
$$;

-- 8. What the screens write ----------------------------------------------------
create function private.money_check_date(p_date date)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_date is null then raise exception 'DATE_REQUIRED' using errcode = '22023'; end if;
  if p_date < (select start_date from public.money_settings) then raise exception 'BEFORE_START' using errcode = '22023'; end if;
  if p_date > private.money_day(now()) then raise exception 'DATE_IN_FUTURE' using errcode = '22023'; end if;
end;
$$;
revoke all on function private.money_check_date(date) from public, anon, authenticated;

create function public.money_save_sale(p_id bigint, p jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint := p_id;
  v_old public.money_sales%rowtype;
  v_sold date := (p ->> 'sold_on')::date;
  v_price bigint := coalesce((p ->> 'price_minor')::bigint, 0);
  v_shipping bigint := coalesce((p ->> 'shipping_charged_minor')::bigint, 0);
  v_deposit bigint := coalesce((p ->> 'deposit_minor')::bigint, 0);
begin
  perform private.money_guard();
  perform private.money_check_date(v_sold);
  if v_deposit > v_price + v_shipping then raise exception 'DEPOSIT_TOO_BIG' using errcode = '22023'; end if;
  if v_id is not null then
    select * into v_old from public.money_sales where id = v_id for update;
    if v_old.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
    if v_old.delivered_on < v_sold or v_old.closed_on < v_sold then raise exception 'DATE_ORDER' using errcode = '22023'; end if;
    update public.money_sales set
      sold_on = v_sold,
      customer_name = nullif(trim(p ->> 'customer_name'), ''),
      channel = coalesce(p ->> 'channel', 'instagram'),
      description = nullif(trim(p ->> 'description'), ''),
      pieces = coalesce((p ->> 'pieces')::integer, 1),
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
      nullif(trim(p ->> 'description'), ''), coalesce((p ->> 'pieces')::integer, 1), v_price, (p ->> 'cost_minor')::bigint,
      v_shipping, coalesce((p ->> 'courier_fee_minor')::bigint, 0), v_deposit,
      coalesce((p ->> 'deposit_account')::public.money_account, 'vodafone_cash'),
      coalesce((p ->> 'collect_account')::public.money_account, 'courier'),
      coalesce((p ->> 'courier_paid_from')::public.money_account, 'courier'),
      nullif(trim(p ->> 'note'), ''), (select auth.uid()))
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

create function public.money_set_sale_status(p_id bigint, p_status text, p_date date,
  p_return_fee bigint default 0, p_refunded bigint default 0, p_refund_account public.money_account default 'cash')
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
    updated_at = now()
  where id = p_id;
end;
$$;

-- A mistake while typing: the sale was never real.
create function public.money_delete_sale(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  delete from public.money_sales where id = p_id and status = 'pending' and deposit_minor = 0;
  if not found then raise exception 'ONLY_UNPAID_PENDING' using errcode = 'P0001'; end if;
end;
$$;

create function public.money_save_order(p_order_id uuid, p_cost bigint, p_courier bigint,
  p_return_fee bigint default 0, p_refunded bigint default 0, p_refund_account public.money_account default 'cash')
returns void language plpgsql security definer set search_path = '' as $$
declare v_order private.money_orders%rowtype;
begin
  perform private.money_guard();
  select * into v_order from private.money_orders where id = p_order_id;
  if v_order.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if coalesce(p_refunded, 0) > (case when v_order.delivered_on is not null then v_order.total_minor else v_order.advance_minor end) then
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

create function public.money_add_entry(p_kind text, p_date date, p_account public.money_account, p_amount bigint,
  p_to_account public.money_account default null, p_category bigint default null, p_partner bigint default null, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_note text := nullif(trim(p_note), '');
  v_group uuid;
  v_amount bigint;
begin
  perform private.money_guard();
  perform private.money_check_date(p_date);
  if p_account is null then raise exception 'ACCOUNT_REQUIRED' using errcode = '22023'; end if;
  if p_amount is null or p_amount < 0 or (p_amount = 0 and p_kind <> 'adjustment') then
    raise exception 'INVALID_AMOUNT' using errcode = '22023';
  end if;
  -- One entry at a time, so a count is compared with a balance that cannot move underneath it.
  perform pg_catalog.pg_advisory_xact_lock(746463002);

  if p_kind = 'transfer' then
    if p_to_account is null or p_to_account = p_account then raise exception 'SAME_ACCOUNT' using errcode = '22023'; end if;
    v_group := gen_random_uuid();
    insert into public.money_entries (occurred_on, account, amount_minor, kind, transfer_group, note, created_by)
    values (p_date, p_account, -p_amount, 'transfer', v_group, v_note, (select auth.uid())),
      (p_date, p_to_account, p_amount, 'transfer', v_group, v_note, (select auth.uid()));
    return;
  end if;

  if p_kind = 'adjustment' then
    -- p_amount is what was actually counted; the entry is the difference.
    v_amount := p_amount - private.money_balance(p_account, p_date);
    if v_amount = 0 then return; end if;
  elsif p_kind in ('expense','purchase','partner_withdrawal') then
    v_amount := -p_amount;
  elsif p_kind in ('other_income','partner_deposit','opening') then
    v_amount := p_amount;
  else
    raise exception 'INVALID_KIND' using errcode = '22023';
  end if;
  if p_kind = 'expense' and p_category is null then raise exception 'CATEGORY_REQUIRED' using errcode = '22023'; end if;
  if p_kind in ('partner_withdrawal','partner_deposit') and p_partner is null then
    raise exception 'PARTNER_REQUIRED' using errcode = '22023';
  end if;

  insert into public.money_entries (occurred_on, account, amount_minor, kind, category_id, partner_id, note, created_by)
  values (p_date, p_account, v_amount, p_kind,
    case when p_kind = 'expense' then p_category end,
    case when p_kind in ('partner_withdrawal','partner_deposit') then p_partner end,
    v_note, (select auth.uid()));
end;
$$;

create function public.money_void_entry(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_entry public.money_entries%rowtype;
begin
  perform private.money_guard();
  select * into v_entry from public.money_entries where id = p_id and voided_at is null for update;
  if v_entry.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  update public.money_entries set voided_at = now(), voided_by = (select auth.uid())
  where voided_at is null and (id = p_id or transfer_group = v_entry.transfer_group);
end;
$$;

create function public.money_save_partner(p_id bigint, p_name text, p_share_bps integer, p_active boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  perform pg_catalog.pg_advisory_xact_lock(746463002);
  if p_id is null then
    insert into public.money_partners (name, share_bps, is_active) values (trim(p_name), p_share_bps, coalesce(p_active, true));
  else
    update public.money_partners set name = trim(p_name), share_bps = p_share_bps, is_active = coalesce(p_active, true) where id = p_id;
    if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
  if (select coalesce(sum(share_bps), 0) from public.money_partners where is_active) > 10000 then
    raise exception 'SHARES_OVER_100' using errcode = '22023';
  end if;
end;
$$;

create function public.money_save_category(p_id bigint, p_name_ar text, p_name_en text, p_active boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  if p_id is null then
    insert into public.money_categories (name_ar, name_en, is_active) values (trim(p_name_ar), trim(p_name_en), coalesce(p_active, true));
  else
    update public.money_categories set name_ar = trim(p_name_ar), name_en = trim(p_name_en), is_active = coalesce(p_active, true) where id = p_id;
    if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
end;
$$;

create function public.money_set_start_date(p_date date)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  if p_date is null or p_date < date '2020-01-01' or p_date > date '2100-01-01' then
    raise exception 'DATE_REQUIRED' using errcode = '22023';
  end if;
  update public.money_settings set start_date = p_date;
end;
$$;

revoke all on function private.money_guard(), private.money_day(timestamptz) from public, anon, authenticated;
revoke all on function
  public.money_report(date, date),
  public.money_sales_list(date, date, text, integer, integer),
  public.money_ledger(date, date, public.money_account, integer, integer),
  public.money_lookups(),
  public.money_save_sale(bigint, jsonb),
  public.money_set_sale_status(bigint, text, date, bigint, bigint, public.money_account),
  public.money_delete_sale(bigint),
  public.money_save_order(uuid, bigint, bigint, bigint, bigint, public.money_account),
  public.money_add_entry(text, date, public.money_account, bigint, public.money_account, bigint, bigint, text),
  public.money_void_entry(bigint),
  public.money_save_partner(bigint, text, integer, boolean),
  public.money_save_category(bigint, text, text, boolean),
  public.money_set_start_date(date)
  from public, anon;
grant execute on function
  public.money_report(date, date),
  public.money_sales_list(date, date, text, integer, integer),
  public.money_ledger(date, date, public.money_account, integer, integer),
  public.money_lookups(),
  public.money_save_sale(bigint, jsonb),
  public.money_set_sale_status(bigint, text, date, bigint, bigint, public.money_account),
  public.money_delete_sale(bigint),
  public.money_save_order(uuid, bigint, bigint, bigint, bigint, public.money_account),
  public.money_add_entry(text, date, public.money_account, bigint, public.money_account, bigint, bigint, text),
  public.money_void_entry(bigint),
  public.money_save_partner(bigint, text, integer, boolean),
  public.money_save_category(bigint, text, text, boolean),
  public.money_set_start_date(date)
  to authenticated;
