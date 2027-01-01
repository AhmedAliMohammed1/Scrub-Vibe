-- Workshop workers: who made each piece, what they are paid per piece, what is still
-- owed to them, and their pay taken out of profit.

-- Forms that record money or pay carry a one-off key, so a request that arrives twice
-- (a retry, or the back button) is saved once.
create table private.workshop_submissions (
  id uuid primary key,
  created_at timestamptz not null default now()
);
revoke all on private.workshop_submissions from public, anon, authenticated;

create function private.workshop_once(p_key uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null then return; end if;
  insert into private.workshop_submissions (id) values (p_key) on conflict do nothing;
  if not found then raise exception 'ALREADY_SAVED' using errcode = 'P0001'; end if;
end;
$$;
revoke all on function private.workshop_once(uuid) from public, anon, authenticated;

-- People, kinds of work and prices ---------------------------------------------
create table public.workshop_workers (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 80),
  phone text check (phone is null or char_length(phone) <= 30),
  note text check (note is null or char_length(note) <= 500),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index workshop_workers_name_idx on public.workshop_workers (lower(name));

-- A kind of work paid by the piece. rate_minor is the price used when no special one applies.
create table public.workshop_jobs (
  id bigint generated always as identity primary key,
  name_ar text not null check (char_length(name_ar) between 1 and 60),
  name_en text not null check (char_length(name_en) between 1 and 60),
  rate_minor bigint not null default 0 check (rate_minor between 0 and 10000000),
  is_active boolean not null default true
);
insert into public.workshop_jobs (name_ar, name_en) values
  ('قص', 'Cutting'), ('خياطة', 'Sewing'), ('تشطيب وكي', 'Finishing and ironing');

-- Special prices, for one worker, one product, or both.
create table public.workshop_rates (
  id bigint generated always as identity primary key,
  job_id bigint not null references public.workshop_jobs(id) on delete cascade,
  worker_id bigint references public.workshop_workers(id) on delete cascade,
  product_id bigint references public.products(id) on delete cascade,
  rate_minor bigint not null check (rate_minor between 0 and 10000000),
  check (worker_id is not null or product_id is not null),
  unique nulls not distinct (job_id, worker_id, product_id)
);
create index workshop_rates_worker_idx on public.workshop_rates(worker_id);
create index workshop_rates_product_idx on public.workshop_rates(product_id);

-- What was done. The price is copied here, so changing prices later changes no past pay.
create table public.workshop_work (
  id bigint generated always as identity primary key,
  worker_id bigint not null references public.workshop_workers(id),
  kind text not null default 'piece' check (kind in ('piece','bonus','deduction')),
  job_id bigint references public.workshop_jobs(id),
  order_id uuid references public.orders(id) on delete set null,
  sale_id bigint references public.money_sales(id) on delete set null,
  variant_id bigint references public.product_variants(id) on delete set null,
  label_ar text,
  label_en text,
  quantity integer not null default 1 check (quantity between 1 and 1000),
  rate_minor bigint not null check (rate_minor between 0 and 100000000),
  -- Recorded with no price typed and none saved. A price of zero given on purpose is not this.
  needs_price boolean not null default false,
  amount_minor bigint not null generated always as
    (case when kind = 'deduction' then -1 else 1 end * quantity * rate_minor) stored,
  done_on date not null,
  note text check (note is null or char_length(note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references auth.users(id) on delete set null,
  check (order_id is null or sale_id is null),
  check (kind <> 'piece' or job_id is not null)
);
create index workshop_work_worker_idx on public.workshop_work(worker_id, done_on);
create index workshop_work_order_idx on public.workshop_work(order_id);
create index workshop_work_sale_idx on public.workshop_work(sale_id);
create index workshop_work_job_idx on public.workshop_work(job_id);
create index workshop_work_variant_idx on public.workshop_work(variant_id);

alter table public.workshop_workers enable row level security;
alter table public.workshop_jobs enable row level security;
alter table public.workshop_rates enable row level security;
alter table public.workshop_work enable row level security;
revoke all on public.workshop_workers, public.workshop_jobs, public.workshop_rates, public.workshop_work
  from public, anon, authenticated;

-- Paying a worker is money out, but not a second cost: profit already counts the work.
alter table public.money_entries
  add column worker_id bigint references public.workshop_workers(id),
  drop constraint money_entries_kind_check,
  add constraint money_entries_kind_check check (kind in
    ('expense','purchase','other_income','partner_withdrawal','partner_deposit','opening','adjustment','transfer','worker_payment')),
  add constraint money_entries_worker_check check (kind <> 'worker_payment' or (worker_id is not null and amount_minor < 0));
create index money_entries_worker_idx on public.money_entries(worker_id) where voided_at is null;

-- Helpers ------------------------------------------------------------------------
create function private.workshop_is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and private.has_any_role(array['admin','super_admin']::public.app_role[])
$$;

-- The most exact price wins: this worker on this product, this worker, this product, the job.
create function private.workshop_rate(p_worker bigint, p_job bigint, p_product bigint)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select rate_minor from public.workshop_rates where job_id = p_job and worker_id = p_worker and product_id = p_product),
    (select rate_minor from public.workshop_rates where job_id = p_job and worker_id = p_worker and product_id is null),
    (select rate_minor from public.workshop_rates where job_id = p_job and worker_id is null and product_id = p_product),
    (select rate_minor from public.workshop_jobs where id = p_job))
$$;

-- How many pieces of one colour and size an order or outside sale has.
create function private.workshop_ordered(p_order uuid, p_sale bigint, p_variant bigint)
returns integer language sql stable security definer set search_path = '' as $$
  select case
    when p_order is not null then
      (select coalesce(sum(i.quantity), 0) from public.order_items i
        where i.order_id = p_order and i.variant_id is not distinct from p_variant)
    when exists (select 1 from public.money_sale_items i where i.sale_id = p_sale) then
      (select coalesce(sum(i.quantity), 0) from public.money_sale_items i
        where i.sale_id = p_sale and i.variant_id is not distinct from p_variant)
    -- A sale recorded without naming its pieces only knows how many there are.
    when p_variant is null then (select coalesce(s.pieces, 0) from public.money_sales s where s.id = p_sale)
    else 0
  end::integer
$$;

-- One job cannot be recorded for more pieces than the order has.
create function private.workshop_check_room(p_order uuid, p_sale bigint, p_variant bigint, p_job bigint, p_quantity integer, p_skip bigint default null)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_order is null and p_sale is null then return; end if;
  if p_quantity + (
      select coalesce(sum(w.quantity), 0) from public.workshop_work w
      where w.voided_at is null and w.kind = 'piece' and w.job_id = p_job
        and w.order_id is not distinct from p_order and w.sale_id is not distinct from p_sale
        and w.variant_id is not distinct from p_variant and w.id is distinct from p_skip
    ) > private.workshop_ordered(p_order, p_sale, p_variant) then
    raise exception 'WORK_TOO_MANY' using errcode = '22023';
  end if;
end;
$$;

create function private.workshop_add(p_worker bigint, p_job bigint, p_order uuid, p_sale bigint, p_variant bigint,
  p_quantity integer, p_rate bigint, p_done_on date default null, p_note text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_product bigint; v_rate bigint; v_needs boolean;
begin
  if coalesce(p_quantity, 0) not between 1 and 1000 then raise exception 'INVALID_QUANTITY' using errcode = '22023'; end if;
  if p_rate is not null and p_rate not between 0 and 10000000 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  perform 1 from public.workshop_workers where id = p_worker and is_active;
  if not found then raise exception 'WORKER_NOT_FOUND' using errcode = 'P0002'; end if;
  perform 1 from public.workshop_jobs where id = p_job and is_active;
  if not found then raise exception 'JOB_NOT_FOUND' using errcode = 'P0002'; end if;
  perform private.workshop_check_room(p_order, p_sale, p_variant, p_job, p_quantity);
  select product_id into v_product from public.product_variants where id = p_variant;
  v_rate := coalesce(p_rate, private.workshop_rate(p_worker, p_job, v_product));
  v_needs := p_rate is null and v_rate = 0 and not exists (select 1 from public.workshop_rates r
    where r.job_id = p_job and (r.worker_id is null or r.worker_id = p_worker) and (r.product_id is null or r.product_id = v_product));
  insert into public.workshop_work (worker_id, job_id, order_id, sale_id, variant_id, label_ar, label_en,
    quantity, rate_minor, needs_price, done_on, note, created_by)
  values (p_worker, p_job, p_order, p_sale, p_variant,
    coalesce(private.money_variant_label(p_variant, 'ar'),
      (select s.description from public.money_sales s where s.id = p_sale)),
    coalesce(private.money_variant_label(p_variant, 'en'),
      (select s.description from public.money_sales s where s.id = p_sale)),
    p_quantity, v_rate, v_needs,
    coalesce(p_done_on, private.money_day(now())), nullif(left(trim(p_note), 500), ''), (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function private.workshop_is_admin(), private.workshop_rate(bigint, bigint, bigint),
  private.workshop_ordered(uuid, bigint, bigint), private.workshop_check_room(uuid, bigint, bigint, bigint, integer, bigint),
  private.workshop_add(bigint, bigint, uuid, bigint, bigint, integer, bigint, date, text)
  from public, anon, authenticated;

-- Recording what was made, now with who made it ----------------------------------
drop function public.workshop_made(bigint, integer, text, text, bigint, public.money_account, integer);

-- p_work: [{"workerId":1,"jobId":2,"rate":2500}] — each applies to every piece recorded.
-- "rate" is optional and only an admin may send it.
create function public.workshop_made(p_variant_id bigint, p_quantity integer, p_source text default null, p_ref text default null,
  p_paid_minor bigint default 0, p_account public.money_account default 'cash', p_seen_needed integer default null,
  p_work jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_line record;
  v_work record;
  v_left integer := coalesce(p_quantity, 0);
  v_give integer;
  v_to_orders integer := 0;
  v_unit bigint;
  v_product bigint;
  v_label text;
begin
  perform private.workshop_guard();
  if v_left not between 1 and 500 then raise exception 'INVALID_QUANTITY' using errcode = '22023'; end if;
  if coalesce(p_paid_minor, 0) < 0 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  select product_id into v_product from public.product_variants where id = p_variant_id;
  if v_product is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if p_work is not null then
    if jsonb_typeof(p_work) <> 'array' or jsonb_array_length(p_work) > 20 then
      raise exception 'INVALID_QUANTITY' using errcode = '22023';
    end if;
    -- One person per job in one go; to split the pieces, record them in two goes.
    if (select count(*) <> count(distinct x ->> 'jobId') from jsonb_array_elements(p_work) x) then
      raise exception 'WORK_TOO_MANY' using errcode = '22023';
    end if;
    if not private.workshop_is_admin() and exists (select 1 from jsonb_array_elements(p_work) x where x ->> 'rate' is not null) then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;
  end if;
  -- One record at a time, so two people cannot fill the same order twice.
  perform pg_catalog.pg_advisory_xact_lock(746463003);
  -- A screen opened before someone else recorded the same batch must not add it to stock again.
  if p_seen_needed is not null and p_seen_needed <> (
      select coalesce(sum(w.quantity), 0) from private.waiting_to_make w where w.variant_id = p_variant_id) then
    raise exception 'STALE_SCREEN' using errcode = 'P0001';
  end if;
  if coalesce(p_paid_minor, 0) > 0 then v_unit := round(p_paid_minor::numeric / p_quantity); end if;

  for v_line in
    select * from private.waiting_to_make w
    where w.variant_id = p_variant_id and (p_ref is null or (w.source = p_source and w.ref = p_ref))
    order by w.since, w.line_id
  loop
    exit when v_left = 0;
    v_give := least(v_left, v_line.quantity);
    perform private.stock_make(p_variant_id, v_give, true,
      case v_line.source when 'order' then 'order' else 'money_sale' end, v_line.ref, 'Made in the workshop');
    if v_line.source = 'order' then
      update public.order_items set allocated = allocated + v_give, made_quantity = least(quantity, made_quantity + v_give)
      where id = v_line.line_id;
      if v_unit is not null then
        -- The price paid is what these pieces cost; the rest of the line keeps its own cost.
        insert into public.money_item_costs (order_item_id, unit_cost_minor)
        select i.id, v_unit from public.order_items i where i.id = v_line.line_id
        on conflict (order_item_id) do update set unit_cost_minor = (
          select round((public.money_item_costs.unit_cost_minor * (i.quantity - v_give) + v_unit * v_give)::numeric / i.quantity)
          from public.order_items i where i.id = v_line.line_id);
      end if;
    else
      update public.money_sale_items set allocated = allocated + v_give where id = v_line.line_id;
      if v_unit is not null then
        update public.money_sales set cost_minor = v_unit * pieces where id = v_line.ref::bigint and cost_minor is null;
      end if;
    end if;
    for v_work in select * from jsonb_to_recordset(coalesce(p_work, '[]'::jsonb)) as x("workerId" bigint, "jobId" bigint, rate bigint)
    loop
      perform private.workshop_add(v_work."workerId", v_work."jobId",
        case when v_line.source = 'order' then v_line.ref::uuid end,
        case when v_line.source = 'sale' then v_line.ref::bigint end,
        p_variant_id, v_give, v_work.rate);
    end loop;
    v_left := v_left - v_give;
    v_to_orders := v_to_orders + v_give;
  end loop;

  if v_left > 0 then
    if p_ref is not null then raise exception 'INVALID_QUANTITY' using errcode = '22023'; end if;
    perform private.stock_make(p_variant_id, v_left, false, 'workshop', null, 'Made in the workshop');
    for v_work in select * from jsonb_to_recordset(coalesce(p_work, '[]'::jsonb)) as x("workerId" bigint, "jobId" bigint, rate bigint)
    loop
      perform private.workshop_add(v_work."workerId", v_work."jobId", null, null, p_variant_id, v_left, v_work.rate);
    end loop;
  end if;

  if v_unit is not null then
    perform private.money_guard();
    insert into public.product_costs (product_id, cost_minor) values (v_product, v_unit) on conflict (product_id) do nothing;
    v_label := private.money_variant_label(p_variant_id, 'ar');
    perform public.money_add_entry('purchase', private.money_day(now()), p_account, p_paid_minor,
      null, null, null, concat('الورشة: ', p_quantity, ' × ', v_label));
  end if;
  return jsonb_build_object('toOrders', v_to_orders, 'toStock', v_left);
end;
$$;

-- What the screens read -----------------------------------------------------------
-- What the "who made it?" boxes need. Prices are sent to admins only.
create function public.workshop_options(p_variants bigint[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_admin boolean;
begin
  perform private.workshop_guard();
  v_admin := private.workshop_is_admin();
  return jsonb_build_object(
    'canPrice', v_admin,
    'workers', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb)
      from public.workshop_workers where is_active),
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nameAr', name_ar, 'nameEn', name_en,
        'rate', case when v_admin then rate_minor end) order by id), '[]'::jsonb)
      from public.workshop_jobs where is_active),
    'rates', (select coalesce(jsonb_agg(jsonb_build_object('jobId', job_id, 'workerId', worker_id,
        'productId', product_id, 'rate', rate_minor)), '[]'::jsonb)
      from public.workshop_rates where v_admin),
    'products', (select coalesce(jsonb_object_agg(id, product_id), '{}'::jsonb)
      from public.product_variants where id = any(p_variants)));
end;
$$;

-- One order or outside sale: its pieces, who worked on them and, for admins, its sums.
create function public.workshop_job(p_source text, p_ref text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin boolean;
  v_order private.money_orders%rowtype;
  v_sale public.money_sales%rowtype;
  v_order_id uuid;
  v_sale_id bigint;
  v_lines jsonb;
  v_work jsonb;
  v_money jsonb;
  v_counted boolean;
  v_workers bigint;
begin
  perform private.workshop_guard();
  v_admin := private.workshop_is_admin();
  if p_source = 'order' then
    select * into v_order from private.money_orders where id = p_ref::uuid;
    v_order_id := v_order.id;
  elsif p_source = 'sale' then
    select * into v_sale from public.money_sales where id = p_ref::bigint;
    v_sale_id := v_sale.id;
  end if;
  if v_order_id is null and v_sale_id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;

  if v_order_id is not null then
    select coalesce(jsonb_agg(to_jsonb(l) order by l."labelAr"), '[]'::jsonb) into v_lines from (
      select i.variant_id as "variantId",
        min(concat_ws(' · ', i.title_ar, i.colour_ar, i.size, private.sleeve_name(i.sleeve, 'ar'))) as "labelAr",
        min(concat_ws(' · ', i.title_en, i.colour_en, i.size, private.sleeve_name(i.sleeve, 'en'))) as "labelEn",
        sum(i.quantity)::integer as quantity,
        case when v_admin then round(sum(i.quantity * i.unit_price_minor)::numeric / sum(i.quantity)) end as "unitPrice",
        case when v_admin and count(*) filter (where coalesce(s.unit_cost_minor, c.cost_minor) is null) = 0
          then round(sum(i.quantity * coalesce(s.unit_cost_minor, c.cost_minor))::numeric / sum(i.quantity)) end as "unitCost"
      from public.order_items i
      left join public.money_item_costs s on s.order_item_id = i.id
      left join public.product_costs c on c.product_id = i.product_id
      where i.order_id = v_order_id
      group by i.variant_id) l;
  else
    select coalesce(jsonb_agg(to_jsonb(l) order by l."labelAr"), '[]'::jsonb) into v_lines from (
      select i.variant_id as "variantId", min(i.label_ar) as "labelAr", min(i.label_en) as "labelEn",
        sum(i.quantity)::integer as quantity, null::numeric as "unitPrice", null::numeric as "unitCost"
      from public.money_sale_items i where i.sale_id = v_sale_id group by i.variant_id
      union all
      select null, coalesce(v_sale.description, 'قطع البيعة'), coalesce(v_sale.description, 'Pieces in the sale'),
        v_sale.pieces, null, null
      where not exists (select 1 from public.money_sale_items i where i.sale_id = v_sale_id)) l;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', w.id, 'variantId', w.variant_id, 'labelAr', w.label_ar, 'labelEn', w.label_en,
      'workerId', w.worker_id, 'worker', p.name, 'jobId', w.job_id, 'jobAr', j.name_ar, 'jobEn', j.name_en,
      'quantity', w.quantity, 'rate', case when v_admin then w.rate_minor end,
      'amount', case when v_admin then w.amount_minor end, 'doneOn', w.done_on, 'note', w.note,
      'canRemove', v_admin or (w.created_by = (select auth.uid()) and private.money_day(w.created_at) = private.money_day(now()))
    ) order by w.job_id, w.id), '[]'::jsonb), coalesce(sum(w.amount_minor), 0)
  into v_work, v_workers
  from public.workshop_work w
  join public.workshop_workers p on p.id = w.worker_id
  left join public.workshop_jobs j on j.id = w.job_id
  where w.voided_at is null and (w.order_id = v_order_id or w.sale_id = v_sale_id);

  if v_admin then
    v_counted := case when v_order_id is not null then coalesce(v_order.delivered_on, v_order.closed_on) is not null
      else coalesce(v_sale.delivered_on, v_sale.closed_on) is not null end;
    if v_counted then
      -- Exactly what the money book counts for it, returns and refunds included.
      select jsonb_object_agg(line, amount) into v_money from (
        select line, sum(amount_minor) as amount from private.money_profit
        where source = p_source and ref = coalesce(v_order_id::text, v_sale_id::text) group by line) l;
    elsif v_order_id is not null then
      v_money := jsonb_build_object('sales', v_order.total_minor - v_order.shipping_minor, 'delivery', v_order.shipping_minor,
        'goods_cost', -coalesce(v_order.cost_minor, 0), 'courier', -v_order.courier_fee_minor, 'workers', -v_workers);
    else
      v_money := jsonb_build_object('sales', v_sale.price_minor, 'delivery', v_sale.shipping_charged_minor,
        'goods_cost', -v_sale.cost_minor, 'courier', -v_sale.courier_fee_minor, 'workers', -v_workers);
    end if;
    v_money := jsonb_build_object('counted', v_counted, 'lines', coalesce(v_money, '{}'::jsonb),
      'profit', (select coalesce(sum(value::numeric), 0) from jsonb_each_text(coalesce(v_money, '{}'::jsonb))),
      'workers', v_workers,
      'missingCost', v_order_id is not null and v_order.cost_minor is null,
      'courierEstimated', coalesce(v_order.courier_estimated, false));
  end if;

  return jsonb_build_object(
    'source', p_source, 'ref', p_ref, 'canPrice', v_admin,
    'number', v_order.order_number,
    'customer', coalesce(v_order.customer_name, v_sale.customer_name),
    'status', coalesce(v_order.status, v_sale.status),
    'date', coalesce(v_order.sold_on, v_sale.sold_on),
    'lines', v_lines, 'work', v_work, 'money', v_money);
end;
$$;

-- Names (and, for admins, pay) for the orders and sales shown on a list.
create function public.workshop_summaries(p_orders uuid[] default '{}', p_sales bigint[] default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_admin boolean; v_result jsonb;
begin
  perform private.workshop_guard();
  v_admin := private.workshop_is_admin();
  select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) into v_result from (
    select case when w.order_id is not null then 'order' else 'sale' end as source,
      coalesce(w.order_id::text, w.sale_id::text) as ref,
      string_agg(distinct p.name, '، ') as workers,
      case when v_admin then sum(w.amount_minor) end as pay
    from public.workshop_work w join public.workshop_workers p on p.id = w.worker_id
    where w.voided_at is null and (w.order_id = any(p_orders) or w.sale_id = any(p_sales))
    group by 1, 2) s;
  return v_result;
end;
$$;

-- Every worker with what they did and were paid in a period, and what is owed now.
create function public.workshop_team(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  perform private.money_guard();
  with work as (
    select worker_id,
      coalesce(sum(amount_minor), 0) as earned_all,
      coalesce(sum(amount_minor) filter (where done_on between p_from and p_to), 0) as earned,
      coalesce(sum(quantity) filter (where kind = 'piece' and done_on between p_from and p_to), 0) as pieces
    from public.workshop_work where voided_at is null group by worker_id
  ), paid as (
    select worker_id,
      coalesce(-sum(amount_minor), 0) as paid_all,
      coalesce(-sum(amount_minor) filter (where occurred_on between p_from and p_to), 0) as paid
    from public.money_entries where voided_at is null and kind = 'worker_payment' group by worker_id
  ), team as (
    select p.id, p.name, p.phone, p.is_active as active,
      coalesce(w.pieces, 0) as pieces, coalesce(w.earned, 0) as earned, coalesce(d.paid, 0) as paid,
      coalesce(w.earned_all, 0) - coalesce(d.paid_all, 0) as balance
    from public.workshop_workers p
    left join work w on w.worker_id = p.id
    left join paid d on d.worker_id = p.id
  )
  select jsonb_build_object(
    'workers', coalesce((select jsonb_agg(to_jsonb(t) order by t.active desc, t.name) from team t), '[]'::jsonb),
    'pieces', (select coalesce(sum(pieces), 0) from team),
    'earned', (select coalesce(sum(earned), 0) from team),
    'paid', (select coalesce(sum(paid), 0) from team),
    'owed', (select coalesce(sum(balance) filter (where balance > 0), 0) from team),
    'advanced', (select coalesce(-sum(balance) filter (where balance < 0), 0) from team),
    'unpriced', (select count(*) from public.workshop_work where voided_at is null and needs_price),
    'jobsWithoutPrice', (select count(*) from public.workshop_jobs where is_active and rate_minor = 0)
  ) into v_result;
  return v_result;
end;
$$;

create function public.workshop_worker(p_id bigint, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  perform private.money_guard();
  select jsonb_build_object(
    'worker', jsonb_build_object('id', p.id, 'name', p.name, 'phone', p.phone, 'note', p.note, 'active', p.is_active),
    'earnedAll', (select coalesce(sum(amount_minor), 0) from public.workshop_work where worker_id = p.id and voided_at is null),
    'paidAll', (select coalesce(-sum(amount_minor), 0) from public.money_entries
      where worker_id = p.id and kind = 'worker_payment' and voided_at is null),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'date', e.occurred_on, 'amount', -e.amount_minor,
        'account', e.account, 'note', e.note) order by e.occurred_on desc, e.id desc), '[]'::jsonb)
      from public.money_entries e
      where e.worker_id = p.id and e.kind = 'worker_payment' and e.voided_at is null and e.occurred_on between p_from and p_to)
  ) into v_result
  from public.workshop_workers p where p.id = p_id;
  if v_result is null then raise exception 'WORKER_NOT_FOUND' using errcode = 'P0002'; end if;
  return v_result;
end;
$$;

-- The work list. With p_unpriced, every piece recorded at no price, whatever its date.
create function public.workshop_log(p_from date, p_to date, p_worker bigint default null, p_unpriced boolean default false,
  p_limit integer default 100, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  perform private.money_guard();
  with chosen as (
    select w.* from public.workshop_work w
    where w.voided_at is null and (p_worker is null or w.worker_id = p_worker)
      and case when p_unpriced then w.needs_price else w.done_on between p_from and p_to end
  )
  select jsonb_build_object(
    'total', (select count(*) from chosen),
    'sum', (select coalesce(sum(amount_minor), 0) from chosen),
    'pieces', (select coalesce(sum(quantity) filter (where kind = 'piece'), 0) from chosen),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'kind', c.kind, 'workerId', c.worker_id, 'worker', p.name, 'jobAr', j.name_ar, 'jobEn', j.name_en,
        'labelAr', c.label_ar, 'labelEn', c.label_en, 'quantity', c.quantity, 'rate', c.rate_minor, 'amount', c.amount_minor,
        'doneOn', c.done_on, 'note', c.note, 'number', o.order_number,
        'source', case when c.order_id is not null then 'order' when c.sale_id is not null then 'sale' end,
        'ref', coalesce(c.order_id::text, c.sale_id::text)
      ) order by c.done_on desc, c.id desc)
      from (select * from chosen order by done_on desc, id desc
        limit least(greatest(p_limit, 1), 5000) offset greatest(p_offset, 0)) c
      join public.workshop_workers p on p.id = c.worker_id
      left join public.workshop_jobs j on j.id = c.job_id
      left join public.orders o on o.id = c.order_id), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

create function public.workshop_prices()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.money_guard();
  return jsonb_build_object(
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nameAr', name_ar, 'nameEn', name_en,
        'rate', rate_minor, 'active', is_active) order by id), '[]'::jsonb) from public.workshop_jobs),
    'workers', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]'::jsonb)
      from public.workshop_workers where is_active),
    'products', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id,
        'ar', private.money_product_title(p.id, 'ar'), 'en', private.money_product_title(p.id, 'en')) order by p.id), '[]'::jsonb)
      from public.products p where p.status <> 'archived'),
    'rates', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'jobId', r.job_id, 'workerId', r.worker_id,
        'worker', w.name, 'productId', r.product_id,
        'productAr', private.money_product_title(r.product_id, 'ar'), 'productEn', private.money_product_title(r.product_id, 'en'),
        'rate', r.rate_minor) order by r.job_id, w.name nulls last, r.product_id nulls first), '[]'::jsonb)
      from public.workshop_rates r left join public.workshop_workers w on w.id = r.worker_id));
end;
$$;

-- What the screens write -----------------------------------------------------------
create function public.workshop_save_worker(p_id bigint, p_name text, p_phone text default null, p_note text default null, p_active boolean default true)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_name text := trim(coalesce(p_name, ''));
begin
  perform private.money_guard();
  if char_length(v_name) not between 1 and 80 then raise exception 'NAME_REQUIRED' using errcode = '22023'; end if;
  if exists (select 1 from public.workshop_workers where lower(name) = lower(v_name) and id is distinct from p_id) then
    raise exception 'NAME_TAKEN' using errcode = '23505';
  end if;
  if p_id is null then
    insert into public.workshop_workers (name, phone, note, is_active)
    values (v_name, nullif(trim(p_phone), ''), nullif(trim(p_note), ''), coalesce(p_active, true)) returning id into v_id;
  else
    update public.workshop_workers set name = v_name, phone = nullif(trim(p_phone), ''), note = nullif(trim(p_note), ''),
      is_active = coalesce(p_active, true) where id = p_id returning id into v_id;
    if v_id is null then raise exception 'WORKER_NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
  return v_id;
end;
$$;

create function public.workshop_save_job(p_id bigint, p_name_ar text, p_name_en text, p_rate bigint, p_active boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ar text := trim(coalesce(p_name_ar, '')); v_en text := trim(coalesce(p_name_en, ''));
begin
  perform private.money_guard();
  -- One language is enough; the other screen shows the same name.
  if v_ar = '' then v_ar := v_en; end if;
  if v_en = '' then v_en := v_ar; end if;
  if char_length(v_ar) not between 1 and 60 or char_length(v_en) not between 1 and 60 then
    raise exception 'NAME_REQUIRED' using errcode = '22023';
  end if;
  if p_rate is null or p_rate not between 0 and 10000000 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if p_id is null then
    insert into public.workshop_jobs (name_ar, name_en, rate_minor, is_active) values (v_ar, v_en, p_rate, coalesce(p_active, true));
  else
    update public.workshop_jobs set name_ar = v_ar, name_en = v_en, rate_minor = p_rate, is_active = coalesce(p_active, true)
    where id = p_id;
    if not found then raise exception 'JOB_NOT_FOUND' using errcode = 'P0002'; end if;
  end if;
end;
$$;

-- A special price. Sending no price removes it.
create function public.workshop_save_rate(p_job bigint, p_rate bigint default null, p_worker bigint default null, p_product bigint default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  if p_worker is null and p_product is null then raise exception 'RATE_TARGET_REQUIRED' using errcode = '22023'; end if;
  if p_rate is null then
    delete from public.workshop_rates
    where job_id = p_job and worker_id is not distinct from p_worker and product_id is not distinct from p_product;
    return;
  end if;
  if p_rate not between 0 and 10000000 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  insert into public.workshop_rates (job_id, worker_id, product_id, rate_minor)
  values (p_job, p_worker, p_product, p_rate)
  on conflict (job_id, worker_id, product_id) do update set rate_minor = excluded.rate_minor;
end;
$$;

-- Adds a worker to an order or outside sale after the pieces were made.
create function public.workshop_assign(p_source text, p_ref text, p_variant_id bigint, p_worker bigint, p_job bigint,
  p_quantity integer, p_rate bigint default null, p_note text default null, p_key uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order uuid; v_sale bigint;
begin
  perform private.workshop_guard();
  if p_rate is not null and not private.workshop_is_admin() then raise exception 'FORBIDDEN' using errcode = '42501'; end if;
  perform private.workshop_once(p_key);
  if p_source = 'order' then select id into v_order from public.orders where id = p_ref::uuid;
  elsif p_source = 'sale' then select id into v_sale from public.money_sales where id = p_ref::bigint;
  end if;
  if v_order is null and v_sale is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform pg_catalog.pg_advisory_xact_lock(746463003);
  if private.workshop_ordered(v_order, v_sale, p_variant_id) = 0 then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  perform private.workshop_add(p_worker, p_job, v_order, v_sale, p_variant_id, p_quantity, p_rate, null, p_note);
end;
$$;

-- Admin entries not tied to an order: pieces made for the shelf, a bonus or a deduction.
create function public.workshop_add_entry(p_worker bigint, p_kind text, p_done_on date, p_job bigint default null,
  p_variant_id bigint default null, p_quantity integer default 1, p_rate bigint default null, p_note text default null,
  p_key uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  perform private.workshop_once(p_key);
  if p_done_on is null then raise exception 'DATE_REQUIRED' using errcode = '22023'; end if;
  if p_done_on > private.money_day(now()) then raise exception 'DATE_IN_FUTURE' using errcode = '22023'; end if;
  if p_kind = 'piece' then
    perform private.workshop_add(p_worker, p_job, null, null, p_variant_id, p_quantity, p_rate, p_done_on, p_note);
  elsif p_kind in ('bonus','deduction') then
    if p_rate is null or p_rate not between 1 and 100000000 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
    perform 1 from public.workshop_workers where id = p_worker;
    if not found then raise exception 'WORKER_NOT_FOUND' using errcode = 'P0002'; end if;
    insert into public.workshop_work (worker_id, kind, quantity, rate_minor, done_on, note, created_by)
    values (p_worker, p_kind, 1, p_rate, p_done_on, nullif(left(trim(p_note), 500), ''), (select auth.uid()));
  else
    raise exception 'INVALID_KIND' using errcode = '22023';
  end if;
end;
$$;

create function public.workshop_edit_work(p_id bigint, p_quantity integer, p_rate bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_work public.workshop_work%rowtype;
begin
  perform private.money_guard();
  perform pg_catalog.pg_advisory_xact_lock(746463003);
  select * into v_work from public.workshop_work where id = p_id and voided_at is null for update;
  if v_work.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if coalesce(p_quantity, 0) not between 1 and 1000 then raise exception 'INVALID_QUANTITY' using errcode = '22023'; end if;
  if p_rate is null or p_rate not between 0 and 100000000 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  if v_work.kind = 'piece' and p_quantity > v_work.quantity then
    perform private.workshop_check_room(v_work.order_id, v_work.sale_id, v_work.variant_id, v_work.job_id, p_quantity, v_work.id);
  end if;
  update public.workshop_work set quantity = p_quantity, rate_minor = p_rate, needs_price = false where id = p_id;
end;
$$;

-- Admins cancel any entry; others only what they recorded themselves the same day.
create function public.workshop_remove_work(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.workshop_guard();
  update public.workshop_work set voided_at = now(), voided_by = (select auth.uid())
  where id = p_id and voided_at is null
    and (private.workshop_is_admin()
      or (created_by = (select auth.uid()) and private.money_day(created_at) = private.money_day(now())));
  if not found then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
end;
$$;

-- Fills in pieces recorded at no price with the prices set since.
create function public.workshop_price_unpriced()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  perform private.money_guard();
  with priced as (
    select w.id, private.workshop_rate(w.worker_id, w.job_id, v.product_id) as rate
    from public.workshop_work w
    left join public.product_variants v on v.id = w.variant_id
    where w.voided_at is null and w.needs_price
  )
  update public.workshop_work w set rate_minor = p.rate, needs_price = false from priced p where p.id = w.id and p.rate > 0;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create function public.workshop_pay(p_worker bigint, p_amount bigint, p_account public.money_account, p_date date,
  p_note text default null, p_key uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  perform private.workshop_once(p_key);
  perform private.money_check_date(p_date);
  if p_account is null then raise exception 'ACCOUNT_REQUIRED' using errcode = '22023'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then raise exception 'INVALID_AMOUNT' using errcode = '22023'; end if;
  perform 1 from public.workshop_workers where id = p_worker;
  if not found then raise exception 'WORKER_NOT_FOUND' using errcode = 'P0002'; end if;
  insert into public.money_entries (occurred_on, account, amount_minor, kind, worker_id, note, created_by)
  values (p_date, p_account, -p_amount, 'worker_payment', p_worker, nullif(left(trim(p_note), 500), ''), (select auth.uid()));
end;
$$;

revoke all on function
  public.workshop_made(bigint, integer, text, text, bigint, public.money_account, integer, jsonb),
  public.workshop_options(bigint[]), public.workshop_job(text, text), public.workshop_summaries(uuid[], bigint[]),
  public.workshop_team(date, date), public.workshop_worker(bigint, date, date),
  public.workshop_log(date, date, bigint, boolean, integer, integer), public.workshop_prices(),
  public.workshop_save_worker(bigint, text, text, text, boolean), public.workshop_save_job(bigint, text, text, bigint, boolean),
  public.workshop_save_rate(bigint, bigint, bigint, bigint),
  public.workshop_assign(text, text, bigint, bigint, bigint, integer, bigint, text, uuid),
  public.workshop_add_entry(bigint, text, date, bigint, bigint, integer, bigint, text, uuid),
  public.workshop_edit_work(bigint, integer, bigint), public.workshop_remove_work(bigint),
  public.workshop_price_unpriced(), public.workshop_pay(bigint, bigint, public.money_account, date, text, uuid)
  from public, anon;
grant execute on function
  public.workshop_made(bigint, integer, text, text, bigint, public.money_account, integer, jsonb),
  public.workshop_options(bigint[]), public.workshop_job(text, text), public.workshop_summaries(uuid[], bigint[]),
  public.workshop_team(date, date), public.workshop_worker(bigint, date, date),
  public.workshop_log(date, date, bigint, boolean, integer, integer), public.workshop_prices(),
  public.workshop_save_worker(bigint, text, text, text, boolean), public.workshop_save_job(bigint, text, text, bigint, boolean),
  public.workshop_save_rate(bigint, bigint, bigint, bigint),
  public.workshop_assign(text, text, bigint, bigint, bigint, integer, bigint, text, uuid),
  public.workshop_add_entry(bigint, text, date, bigint, bigint, integer, bigint, text, uuid),
  public.workshop_edit_work(bigint, integer, bigint), public.workshop_remove_work(bigint),
  public.workshop_price_unpriced(), public.workshop_pay(bigint, bigint, public.money_account, date, text, uuid)
  to authenticated;

-- The money book ---------------------------------------------------------------------
-- Workers' pay is a line of profit of its own. Work on an order or sale counts with
-- it, on the day the customer receives it (or the day it ends without reaching them).
-- Other work counts on the day it was done. The existing lines are kept as they are.
do $$
declare v_definition text;
begin
  v_definition := rtrim(pg_catalog.pg_get_viewdef('private.money_profit'::regclass), E'; \n');
  execute 'create or replace view private.money_profit as ' || v_definition || $view$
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
where x.occurred_on is not null
$view$;
end;
$$;

-- The same list as before, now naming the worker a payment went to.
create or replace function public.money_ledger(p_from date, p_to date, p_account public.money_account default null, p_limit integer default 100, p_offset integer default 0)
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
        'categoryAr', k.name_ar, 'categoryEn', k.name_en, 'partner', m.name, 'worker', w.name, 'note', c.note,
        'source', c.source, 'ref', c.ref, 'entryId', c.entry_id
      ) order by c.n)
      from (select * from chosen order by n limit least(greatest(p_limit, 1), 5000) offset greatest(p_offset, 0)) c
      left join public.money_categories k on k.id = c.category_id
      left join public.money_partners m on m.id = c.partner_id
      left join public.money_entries e on e.id = c.entry_id
      left join public.workshop_workers w on w.id = e.worker_id), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;
