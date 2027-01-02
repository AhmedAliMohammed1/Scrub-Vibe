-- What a returned order costs, worked out by itself.
-- The courier's part is real money: the delivery out is in the book already, and the charge
-- for bringing it back is now filled in automatically. Other items (the advertising spent to
-- win the order, say) are shown as part of that return's loss only, because the money itself
-- is already recorded as an expense; taking it off the profit again would count it twice.

-- 1. The items staff choose ----------------------------------------------------
create table public.money_return_items (
  id bigint generated always as identity primary key,
  name_ar text not null check (char_length(name_ar) between 2 and 60),
  name_en text not null check (char_length(name_en) between 2 and 60),
  -- Empty: the same as what the courier took to deliver that order.
  amount_minor bigint check (amount_minor between 0 and 10000000000),
  paid_to_courier boolean not null default false
);
insert into public.money_return_items (name_ar, name_en, amount_minor, paid_to_courier) values
  ('شحن الرجوع', 'Delivery back', null, true),
  ('خسارة الإعلان', 'Advertising lost', 20000, false);

-- 2. What each return cost on the day it came back ------------------------------
create table public.money_returns (
  id bigint generated always as identity primary key,
  order_id uuid unique references public.orders(id) on delete cascade,
  sale_id bigint unique references public.money_sales(id) on delete cascade,
  returned_on date not null,
  -- Only some pieces came back: the sale stands, so only the courier's charge is lost.
  partial boolean not null default false,
  -- What the courier's charge for bringing it back was made of, as the items were named that day.
  back_name_ar text,
  back_name_en text,
  check (num_nonnulls(order_id, sale_id) = 1)
);
create index money_returns_day_idx on public.money_returns (returned_on);

-- Names and amounts are copied, so changing the items later leaves old returns as they were.
create table public.money_return_losses (
  id bigint generated always as identity primary key,
  return_id bigint not null references public.money_returns(id) on delete cascade,
  name_ar text not null,
  name_en text not null,
  amount_minor bigint not null check (amount_minor > 0)
);
create index money_return_losses_return_idx on public.money_return_losses (return_id);

alter table public.money_return_items enable row level security;
alter table public.money_returns enable row level security;
alter table public.money_return_losses enable row level security;
revoke all on public.money_return_items, public.money_returns, public.money_return_losses
  from public, anon, authenticated;

create function private.money_keep_losses(p_return_id bigint, p_courier_out bigint)
returns void language sql security definer set search_path = '' as $$
  insert into public.money_return_losses (return_id, name_ar, name_en, amount_minor)
  select p_return_id, i.name_ar, i.name_en, coalesce(i.amount_minor, p_courier_out)
  from public.money_return_items i
  where not i.paid_to_courier and coalesce(i.amount_minor, p_courier_out) > 0
  order by i.id
$$;
revoke all on function private.money_keep_losses(bigint, bigint) from public, anon, authenticated;

create function private.money_name_return()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select string_agg(i.name_ar, ' + ' order by i.id), string_agg(i.name_en, ' + ' order by i.id)
  into new.back_name_ar, new.back_name_en
  from public.money_return_items i where i.paid_to_courier;
  return new;
end;
$$;
revoke all on function private.money_name_return() from public, anon, authenticated;

-- 3. Website orders -------------------------------------------------------------
create function private.money_order_returned()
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

  v_out := coalesce((select x.courier_fee_minor from public.money_order_extras x where x.order_id = new.id), new.shipping_minor);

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
revoke all on function private.money_order_returned() from public, anon, authenticated;
create trigger orders_record_return
after update of status on public.orders
for each row when (old.status is distinct from new.status)
execute function private.money_order_returned();

-- 4. Sales made outside the website ---------------------------------------------
-- The charge for bringing it back is on the form, filled in from the items and editable.
create function private.money_sale_returned()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  if old.status = 'returned' then
    delete from public.money_returns where sale_id = new.id;
  end if;
  if new.status = 'returned' then
    insert into public.money_returns (sale_id, returned_on) values (new.id, new.closed_on)
    returning id into v_id;
    perform private.money_keep_losses(v_id, new.courier_fee_minor);
  end if;
  return null;
end;
$$;
revoke all on function private.money_sale_returned() from public, anon, authenticated;
create trigger money_sales_record_return
after update of status on public.money_sales
for each row when (old.status is distinct from new.status)
execute function private.money_sale_returned();

-- Returns recorded before this: listed with their courier charges, nothing added to them.
insert into public.money_returns (order_id, returned_on, partial)
select o.id,
  private.money_day(coalesce((select min(h.created_at) from public.order_status_history h
    where h.order_id = o.id and h.status = o.status), o.updated_at)),
  o.status::text = 'partially_returned'
from public.orders o
where o.status::text in ('returned','partially_returned')
  or (o.status::text = 'cancelled' and o.shipped_at is not null);

insert into public.money_returns (sale_id, returned_on)
select s.id, s.closed_on from public.money_sales s where s.status = 'returned';

-- From here on; the older returns above keep the plain "delivery back" label.
create trigger money_returns_name
before insert on public.money_returns
for each row execute function private.money_name_return();

-- 5. What the screens read and write --------------------------------------------
create view private.money_return_rows as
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
    when o.shipped_at is not null or o.delivered_at is not null then coalesce(x.courier_fee_minor, o.shipping_minor)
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
revoke all on private.money_return_rows from public, anon, authenticated;

create function private.money_return_json(r private.money_return_rows)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'source', r.source, 'ref', r.ref, 'orderNumber', r.order_number, 'customerName', r.customer_name,
    'description', r.description, 'returnedOn', r.returned_on, 'partial', r.partial,
    'out', r.out_minor, 'back', r.back_minor, 'losses', r.losses, 'backNameAr', r.back_name_ar, 'backNameEn', r.back_name_en,
    'total', r.out_minor + r.back_minor + r.losses_minor)
$$;
revoke all on function private.money_return_json(private.money_return_rows) from public, anon, authenticated;

create function public.money_return_report(p_from date, p_to date, p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_from date;
  v_result jsonb;
begin
  perform private.money_guard();
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'INVALID_PERIOD' using errcode = '22023';
  end if;
  select greatest(p_from, start_date) into v_from from public.money_settings;

  with chosen as (
    select * from private.money_return_rows r where r.returned_on between v_from and p_to
  )
  select jsonb_build_object(
    'count', (select count(*) from chosen),
    'out', (select coalesce(sum(out_minor), 0) from chosen),
    'back', (select coalesce(sum(back_minor), 0) from chosen),
    'total', (select coalesce(sum(out_minor + back_minor + losses_minor), 0) from chosen),
    'losses', (select coalesce(jsonb_agg(jsonb_build_object('nameAr', n.name_ar, 'nameEn', n.name_en, 'amount', n.amount) order by n.amount desc, n.name_ar), '[]'::jsonb)
      from (select l.name_ar, l.name_en, sum(l.amount_minor) as amount
        from chosen c join public.money_return_losses l on l.return_id = c.id group by l.name_ar, l.name_en) n),
    'rows', (select coalesce(jsonb_agg(private.money_return_json(p) order by p.returned_on desc, p.id desc), '[]'::jsonb)
      from (select * from private.money_return_rows r where r.returned_on between v_from and p_to
        order by r.returned_on desc, r.id desc
        limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)) p)
  ) into v_result;
  return v_result;
end;
$$;

-- The returns among the sales and orders a screen is showing.
create function public.money_returns_for(p_orders uuid[], p_sales bigint[])
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.money_guard();
  return (
    select coalesce(jsonb_agg(private.money_return_json(r)), '[]'::jsonb)
    from private.money_return_rows r
    where (r.source = 'order' and r.ref = any (select o::text from unnest(p_orders) o))
      or (r.source = 'sale' and r.ref = any (select s::text from unnest(p_sales) s))
  );
end;
$$;

create function public.money_return_item_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.money_guard();
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nameAr', name_ar, 'nameEn', name_en,
      'amount', amount_minor, 'paidToCourier', paid_to_courier) order by id), '[]'::jsonb)
    from public.money_return_items
  );
end;
$$;

create function public.money_save_return_item(p_id bigint, p_name_ar text, p_name_en text, p_amount bigint, p_paid_to_courier boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  if p_id is null then
    insert into public.money_return_items (name_ar, name_en, amount_minor, paid_to_courier)
    values (trim(p_name_ar), trim(p_name_en), p_amount, coalesce(p_paid_to_courier, false));
  else
    update public.money_return_items set name_ar = trim(p_name_ar), name_en = trim(p_name_en),
      amount_minor = p_amount, paid_to_courier = coalesce(p_paid_to_courier, false) where id = p_id;
    if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
end;
$$;

create function public.money_delete_return_item(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  delete from public.money_return_items where id = p_id;
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
end;
$$;

revoke all on function
  public.money_return_report(date, date, integer, integer),
  public.money_returns_for(uuid[], bigint[]),
  public.money_return_item_list(),
  public.money_save_return_item(bigint, text, text, bigint, boolean),
  public.money_delete_return_item(bigint)
  from public, anon;
grant execute on function
  public.money_return_report(date, date, integer, integer),
  public.money_returns_for(uuid[], bigint[]),
  public.money_return_item_list(),
  public.money_save_return_item(bigint, text, text, bigint, boolean),
  public.money_delete_return_item(bigint)
  to authenticated;
