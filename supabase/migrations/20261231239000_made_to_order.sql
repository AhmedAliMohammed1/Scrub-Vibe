-- Made to order: the shop takes an order without stock, the workshop makes what is
-- missing, and whatever comes back is inspected before it can be sold again.

create table public.shop_settings (
  id boolean primary key default true check (id),
  made_to_order boolean not null default true,
  make_days_min smallint not null default 3 check (make_days_min between 1 and 60),
  make_days_max smallint not null default 5 check (make_days_max between 1 and 90),
  updated_at timestamptz not null default now(),
  check (make_days_max >= make_days_min)
);
insert into public.shop_settings default values;
alter table public.shop_settings enable row level security;
revoke all on public.shop_settings from public, anon, authenticated;
grant select on public.shop_settings to anon, authenticated;
create policy shop_settings_read on public.shop_settings for select to anon, authenticated using (true);

-- For each order line: how many pieces are held for it on the shelf, and how many
-- of those the workshop made. The rest of the line is still to be made.
alter table public.order_items
  add column allocated integer not null default 0,
  add column made_quantity integer not null default 0;
update public.order_items i set allocated = i.quantity
from public.orders o where o.id = i.order_id and o.status::text <> 'cancelled';
alter table public.order_items
  add constraint order_items_allocated_check check (allocated between 0 and quantity),
  add constraint order_items_made_check check (made_quantity between 0 and quantity);

alter table public.orders
  add column pieces_to_make integer not null default 0,
  add column make_days_min smallint,
  add column make_days_max smallint;

alter table public.money_sale_items
  add column allocated integer not null default 0;
update public.money_sale_items i set allocated = i.quantity
from public.money_sales s where s.id = i.sale_id and s.stock_state in ('held','out');
alter table public.money_sale_items
  add constraint money_sale_items_allocated_check check (allocated between 0 and quantity);

-- Orders sent back without ever being delivered used to stay held for good.
with stuck as (
  select i.variant_id, sum(i.quantity)::integer as quantity
  from public.order_items i join public.orders o on o.id = i.order_id
  where o.status::text = 'returned' and o.delivered_at is null and i.variant_id is not null
  group by i.variant_id
)
update public.inventory v set reserved = greatest(0, v.reserved - s.quantity), updated_at = now()
from stuck s where s.variant_id = v.variant_id;
update public.order_items i set allocated = 0
from public.orders o where o.id = i.order_id and o.status::text = 'returned' and o.delivered_at is null;

-- Pieces that came back, waiting to be looked at -------------------------------
create table public.returned_pieces (
  id bigint generated always as identity primary key,
  source text not null check (source in ('order','sale','return')),
  order_id uuid references public.orders(id) on delete cascade,
  sale_id bigint references public.money_sales(id) on delete cascade,
  return_item_id bigint references public.return_request_items(id) on delete cascade,
  variant_id bigint references public.product_variants(id) on delete set null,
  label_ar text not null,
  label_en text not null,
  quantity integer not null check (quantity > 0),
  -- Had the customer received them? If not, their cost was never counted as sold.
  was_delivered boolean not null,
  reason text check (reason in ('refused','no_answer','size','colour','changed_mind','defect','shipping_damage','other')),
  verdict text check (verdict in ('good','problem')),
  problem text check (problem in ('sewing','fabric','stain','wrong_size','wrong_colour','shipping_damage','other')),
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  inspected_on date,
  inspected_by uuid references auth.users(id) on delete set null,
  fixed_on date,
  fixed_by uuid references auth.users(id) on delete set null,
  check ((source = 'sale') = (sale_id is not null)),
  check (source = 'sale' or order_id is not null),
  check ((verdict is null) = (inspected_on is null)),
  check (fixed_on is null or verdict = 'problem')
);
create index returned_pieces_order_idx on public.returned_pieces(order_id);
create index returned_pieces_sale_idx on public.returned_pieces(sale_id);
create index returned_pieces_return_item_idx on public.returned_pieces(return_item_id);
create index returned_pieces_variant_idx on public.returned_pieces(variant_id);
create index returned_pieces_waiting_idx on public.returned_pieces(created_at) where verdict is null;
alter table public.returned_pieces enable row level security;
revoke all on public.returned_pieces from public, anon, authenticated;

-- Shelf helpers ----------------------------------------------------------------
create function private.made_to_order()
returns boolean language sql stable security definer set search_path = '' as $$
  select made_to_order from public.shop_settings
$$;

-- Holds up to p_wanted free pieces and says how many it got.
create function private.stock_take(p_variant_id bigint, p_wanted integer, p_ref_type text, p_ref text, p_reason text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_taken integer;
begin
  select greatest(0, least(on_hand - reserved, p_wanted)) into v_taken
  from public.inventory where variant_id = p_variant_id for update;
  if coalesce(v_taken, 0) <= 0 then return 0; end if;
  update public.inventory set reserved = reserved + v_taken, updated_at = now() where variant_id = p_variant_id;
  insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
  values (p_variant_id, 'reservation', v_taken, p_ref_type, p_ref, p_reason, (select auth.uid()));
  return v_taken;
end;
$$;

-- Newly made pieces arrive, held for whoever was waiting when p_hold is true.
create function private.stock_make(p_variant_id bigint, p_quantity integer, p_hold boolean, p_ref_type text, p_ref text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_quantity, 0) <= 0 then return; end if;
  insert into public.inventory (variant_id) values (p_variant_id) on conflict (variant_id) do nothing;
  update public.inventory set on_hand = on_hand + p_quantity,
    reserved = reserved + case when p_hold then p_quantity else 0 end, updated_at = now()
  where variant_id = p_variant_id;
  insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
  select p_variant_id, m.kind::public.inventory_movement_type, p_quantity, p_ref_type, p_ref, p_reason, (select auth.uid())
  from (values ('receipt', true), ('reservation', p_hold)) m(kind, happened) where m.happened;
end;
$$;

-- What is still to be made on a website order, kept on the order for the lists.
create function private.order_count(p_order_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.orders o set pieces_to_make = case
    when o.status::text in ('cancelled','returned','delivered','partially_returned') then 0
    else coalesce((select sum(i.quantity - i.allocated) from public.order_items i
      where i.order_id = o.id and i.variant_id is not null), 0)
  end
  where o.id = p_order_id
$$;

create function private.order_items_count()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.order_count(coalesce(new.order_id, old.order_id));
  return null;
end;
$$;
create trigger order_items_count_to_make
after insert or delete or update of allocated, quantity on public.order_items
for each row execute function private.order_items_count();

-- Holds what the shelf has; with p_make_rest the missing pieces count as made now.
create function private.order_fill(p_order_id uuid, p_make_rest boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_line record; v_taken integer; v_missing integer;
begin
  for v_line in
    select id, variant_id, quantity, allocated from public.order_items
    where order_id = p_order_id and variant_id is not null and allocated < quantity order by variant_id, id
  loop
    v_taken := private.stock_take(v_line.variant_id, v_line.quantity - v_line.allocated,
      'order', p_order_id::text, 'Taken from stock for the order');
    v_missing := case when p_make_rest then v_line.quantity - v_line.allocated - v_taken else 0 end;
    if v_missing > 0 then
      if not private.made_to_order() then
        raise exception 'INSUFFICIENT_STOCK_AT_FULFILMENT' using errcode = 'P0001';
      end if;
      perform private.stock_make(v_line.variant_id, v_missing, true, 'order', p_order_id::text, 'Made for the order');
    end if;
    update public.order_items set allocated = v_line.allocated + v_taken + v_missing,
      made_quantity = made_quantity + v_missing where id = v_line.id;
  end loop;
end;
$$;

-- Gives back what an order was holding. With p_left the pieces are out of the shop
-- (they were with the courier), so they leave the shelf until someone looks at them.
create function private.order_release(p_order_id uuid, p_left boolean, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_line record;
begin
  for v_line in
    select id, variant_id, allocated from public.order_items
    where order_id = p_order_id and variant_id is not null and allocated > 0 order by variant_id, id
  loop
    update public.inventory set
      reserved = greatest(0, reserved - v_line.allocated),
      on_hand = case when p_left then greatest(greatest(0, reserved - v_line.allocated), on_hand - v_line.allocated) else on_hand end,
      updated_at = now()
    where variant_id = v_line.variant_id;
    insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
    select v_line.variant_id, m.kind::public.inventory_movement_type, -v_line.allocated, 'order', p_order_id::text, p_reason, (select auth.uid())
    from (values ('release', true), ('adjustment', p_left)) m(kind, happened) where m.happened;
    update public.order_items set allocated = 0 where id = v_line.id;
  end loop;
end;
$$;

create function private.order_came_back_pieces(p_order_id uuid, p_delivered boolean)
returns void language sql security definer set search_path = '' as $$
  insert into public.returned_pieces (source, order_id, variant_id, label_ar, label_en, quantity, was_delivered)
  select 'order', i.order_id, i.variant_id,
    concat_ws(' · ', i.title_ar, i.colour_ar, i.size), concat_ws(' · ', i.title_en, i.colour_en, i.size),
    i.quantity, p_delivered
  from public.order_items i
  where i.order_id = p_order_id
    and not exists (select 1 from public.returned_pieces r where r.order_id = p_order_id and r.source = 'order')
  order by i.id
$$;

revoke all on function private.made_to_order(), private.stock_take(bigint, integer, text, text, text),
  private.stock_make(bigint, integer, boolean, text, text, text), private.order_count(uuid), private.order_items_count(),
  private.order_fill(uuid, boolean), private.order_release(uuid, boolean, text), private.order_came_back_pieces(uuid, boolean)
  from public, anon, authenticated;
-- admin_update_return runs as the signed-in member of staff and reaches these
-- only through admin_update_order, which runs as the owner.

-- Checkout ---------------------------------------------------------------------
create or replace function public.create_verified_order(
  p_verification_token_hash text,
  p_tracking_token_hash text,
  p_user_id uuid,
  p_order jsonb,
  p_proof_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_verification public.checkout_phone_verifications%rowtype;
  v_order_id uuid := gen_random_uuid();
  v_order_number text;
  v_method public.payment_method;
  v_status public.order_status;
  v_payment_status public.payment_status;
  v_item jsonb;
  v_variant record;
  v_zone record;
  v_city record;
  v_quantity integer;
  v_subtotal bigint := 0;
  v_shipping_base bigint := 0;
  v_shipping_discount bigint := 0;
  v_cod_surcharge bigint := 0;
  v_shipping bigint := 0;
  v_cod_deposit bigint := 0;
  v_available integer;
  v_allocated integer;
  v_item_count integer := 0;
  v_deposit_method text;
  v_city_code text;
  v_city_en text;
  v_city_ar text;
  v_shop public.shop_settings%rowtype;
begin
  select * into v_shop from public.shop_settings;
  select * into v_verification
  from public.checkout_phone_verifications
  where token_hash = p_verification_token_hash
  for update;

  if v_verification.id is null or v_verification.consumed_at is not null or v_verification.expires_at <= now() then
    raise exception 'PHONE_VERIFICATION_INVALID' using errcode = 'P0001';
  end if;
  if coalesce(p_order ->> 'phone', '') <> v_verification.phone then
    raise exception 'PHONE_VERIFICATION_MISMATCH' using errcode = 'P0001';
  end if;

  v_method := (p_order ->> 'payment_method')::public.payment_method;
  v_deposit_method := nullif(p_order ->> 'cod_deposit_method', '');
  if v_method = 'cod' and v_deposit_method not in ('vodafone_cash', 'instapay') then
    raise exception 'COD_DEPOSIT_METHOD_REQUIRED' using errcode = 'P0001';
  end if;
  if v_method <> 'cod' then v_deposit_method := null; end if;

  select
    z.id, z.code, z.name_en, z.name_ar, z.shipping_fee_minor,
    z.free_shipping_threshold_minor, z.cod_enabled, z.cod_surcharge_minor,
    z.delivery_min_days, z.delivery_max_days,
    g.code as governorate_code, g.name_en as governorate_name_en,
    g.name_ar as governorate_name_ar
  into v_zone
  from public.shipping_governorates g
  join public.shipping_zones z on z.id = g.zone_id
  where g.code = p_order ->> 'governorate_code'
    and g.is_active and z.is_active;

  if v_zone.id is null then
    raise exception 'SHIPPING_AREA_UNAVAILABLE' using errcode = 'P0001';
  end if;
  if v_method = 'cod' and not v_zone.cod_enabled then
    raise exception 'COD_UNAVAILABLE_FOR_ZONE' using errcode = 'P0001';
  end if;

  v_city_code := p_order ->> 'city_code';
  if v_city_code = 'other' then
    v_city_en := trim(p_order ->> 'city');
    v_city_ar := v_city_en;
    if char_length(v_city_en) < 2 or char_length(v_city_en) > 100 then
      raise exception 'INVALID_CITY' using errcode = 'P0001';
    end if;
  else
    select c.name_en, c.name_ar into v_city
    from public.shipping_cities c
    where c.governorate_code = v_zone.governorate_code
      and c.code = v_city_code and c.is_active;
    if v_city.name_en is null then
      raise exception 'INVALID_CITY' using errcode = 'P0001';
    end if;
    v_city_en := v_city.name_en;
    v_city_ar := v_city.name_ar;
  end if;

  v_status := case
    when v_method in ('cod', 'vodafone_cash', 'instapay') then 'payment_review'::public.order_status
    else 'awaiting_payment'::public.order_status
  end;
  v_payment_status := case
    when v_method in ('cod', 'vodafone_cash', 'instapay') then 'proof_submitted'::public.payment_status
    else 'pending'::public.payment_status
  end;
  if v_method in ('cod', 'vodafone_cash', 'instapay') and coalesce(p_proof_path, '') = '' then
    raise exception 'PAYMENT_PROOF_REQUIRED' using errcode = 'P0001';
  end if;

  v_order_number := 'SV-' || to_char(now() at time zone 'Africa/Cairo', 'YYMMDD') || '-' || upper(substr(replace(v_order_id::text, '-', ''), 1, 6));

  insert into public.orders (
    id, order_number, user_id, tracking_token_hash, customer_name, email, phone,
    phone_verified_at, governorate, city, street_address, building, floor,
    apartment, landmark, customer_notes, status, payment_status, payment_method,
    cod_deposit_method, reservation_expires_at,
    shipping_zone_id, shipping_zone_code, shipping_zone_name_en, shipping_zone_name_ar,
    shipping_governorate_code, shipping_governorate_name_en, shipping_governorate_name_ar,
    shipping_city_code, shipping_city_name_en, shipping_city_name_ar,
    delivery_min_days, delivery_max_days
  ) values (
    v_order_id, v_order_number, p_user_id, p_tracking_token_hash,
    trim(p_order ->> 'customer_name'), nullif(trim(p_order ->> 'email'), ''),
    v_verification.phone, v_verification.verified_at, v_zone.governorate_name_en,
    v_city_en, trim(p_order ->> 'street_address'),
    nullif(trim(p_order ->> 'building'), ''), nullif(trim(p_order ->> 'floor'), ''),
    nullif(trim(p_order ->> 'apartment'), ''), nullif(trim(p_order ->> 'landmark'), ''),
    nullif(trim(p_order ->> 'customer_notes'), ''), v_status, v_payment_status, v_method,
    v_deposit_method,
    case when v_method = 'paymob' then now() + interval '30 minutes'
         when v_method in ('cod', 'vodafone_cash', 'instapay') then now() + interval '24 hours'
         else null end,
    v_zone.id, v_zone.code, v_zone.name_en, v_zone.name_ar,
    v_zone.governorate_code, v_zone.governorate_name_en, v_zone.governorate_name_ar,
    v_city_code, v_city_en, v_city_ar, v_zone.delivery_min_days, v_zone.delivery_max_days
  );

  for v_item in select value from jsonb_array_elements(p_order -> 'items') loop
    v_item_count := v_item_count + 1;
    if v_item_count > 30 then raise exception 'TOO_MANY_ORDER_LINES' using errcode = 'P0001'; end if;
    v_quantity := (v_item ->> 'quantity')::integer;
    if v_quantity < 1 or v_quantity > 10 then raise exception 'INVALID_QUANTITY' using errcode = 'P0001'; end if;

    select
      pv.id as variant_id, pv.product_id, pv.sku,
      coalesce(pv.price_override_minor, p.base_price_minor) as price_minor,
      p.cod_deposit_minor,
      coalesce(en.title, p.slug) as title_en,
      coalesce(ar.title, en.title, p.slug) as title_ar,
      (select pov.code from public.product_variant_values pvv join public.product_option_values pov on pov.id = pvv.option_value_id join public.product_options po on po.id = pov.option_id where pvv.variant_id = pv.id and po.code = 'color' limit 1) as colour_code,
      (select pov.label_en from public.product_variant_values pvv join public.product_option_values pov on pov.id = pvv.option_value_id join public.product_options po on po.id = pov.option_id where pvv.variant_id = pv.id and po.code = 'color' limit 1) as colour_en,
      (select pov.label_ar from public.product_variant_values pvv join public.product_option_values pov on pov.id = pvv.option_value_id join public.product_options po on po.id = pov.option_id where pvv.variant_id = pv.id and po.code = 'color' limit 1) as colour_ar,
      (select pov.label_en from public.product_variant_values pvv join public.product_option_values pov on pov.id = pvv.option_value_id join public.product_options po on po.id = pov.option_id where pvv.variant_id = pv.id and po.code = 'size' limit 1) as size,
      (select pi.storage_path from public.product_images pi where pi.product_id = p.id order by pi.position, pi.id limit 1) as image_url
    into v_variant
    from public.product_variants pv
    join public.products p on p.id = pv.product_id
    left join public.product_translations en on en.product_id = p.id and en.locale = 'en'
    left join public.product_translations ar on ar.product_id = p.id and ar.locale = 'ar'
    where pv.id = (v_item ->> 'variant_id')::bigint
      and pv.is_active and p.status = 'active' and p.published_at <= now();

    if v_variant.variant_id is null then raise exception 'VARIANT_UNAVAILABLE' using errcode = 'P0001'; end if;
    if v_method = 'cod' and v_variant.cod_deposit_minor <= 0 then
      raise exception 'COD_DEPOSIT_NOT_CONFIGURED' using errcode = 'P0001';
    end if;
    v_available := null;
    select on_hand - reserved into v_available
    from public.inventory where variant_id = v_variant.variant_id for update;
    if not v_shop.made_to_order and (v_available is null or v_available < v_quantity) then
      raise exception 'INSUFFICIENT_STOCK' using errcode = 'P0001';
    end if;
    -- What the shelf has is held now; the rest is made after the payment is approved.
    v_allocated := private.stock_take(v_variant.variant_id, v_quantity, 'order', v_order_id::text,
      'Reserved for ' || v_order_number);

    insert into public.order_items (
      order_id, product_id, variant_id, sku, title_en, title_ar, colour_code,
      colour_en, colour_ar, size, image_url, unit_price_minor, quantity,
      cod_deposit_unit_minor, allocated
    ) values (
      v_order_id, v_variant.product_id, v_variant.variant_id, v_variant.sku,
      v_variant.title_en, v_variant.title_ar, v_variant.colour_code,
      v_variant.colour_en, v_variant.colour_ar, v_variant.size,
      v_variant.image_url, v_variant.price_minor, v_quantity,
      case when v_method = 'cod' then v_variant.cod_deposit_minor else 0 end, v_allocated
    );
    v_subtotal := v_subtotal + (v_variant.price_minor * v_quantity);
    if v_method = 'cod' then
      v_cod_deposit := v_cod_deposit + (v_variant.cod_deposit_minor * v_quantity);
    end if;
  end loop;

  if v_item_count = 0 then raise exception 'EMPTY_ORDER' using errcode = 'P0001'; end if;
  v_shipping_base := v_zone.shipping_fee_minor;
  if v_zone.free_shipping_threshold_minor is not null
     and v_subtotal >= v_zone.free_shipping_threshold_minor then
    v_shipping_discount := v_shipping_base;
  end if;
  if v_method = 'cod' then v_cod_surcharge := v_zone.cod_surcharge_minor; end if;
  v_shipping := v_shipping_base - v_shipping_discount + v_cod_surcharge;

  update public.orders set
    subtotal_minor = v_subtotal,
    shipping_minor = v_shipping,
    shipping_base_minor = v_shipping_base,
    shipping_discount_minor = v_shipping_discount,
    cod_surcharge_minor = v_cod_surcharge,
    total_minor = v_subtotal + v_shipping,
    cod_deposit_minor = v_cod_deposit,
    cod_balance_due_minor = case when v_method = 'cod' then v_subtotal + v_shipping - v_cod_deposit else 0 end,
    make_days_min = case when pieces_to_make > 0 then v_shop.make_days_min end,
    make_days_max = case when pieces_to_make > 0 then v_shop.make_days_max end,
    updated_at = now()
  where id = v_order_id;

  if p_proof_path is not null then
    insert into public.payment_proofs (order_id, storage_path, submitted_by, amount_minor)
    values (
      v_order_id, p_proof_path, p_user_id,
      case when v_method = 'cod' then v_cod_deposit else v_subtotal + v_shipping end
    );
  end if;
  insert into public.order_status_history (order_id, status, payment_status, note)
  values (
    v_order_id, v_status, v_payment_status,
    case when v_method = 'cod' then 'COD deposit submitted for review' else 'Order created after phone verification' end
  );
  update public.checkout_phone_verifications set consumed_at = now() where id = v_verification.id;

  return jsonb_build_object(
    'id', v_order_id, 'order_number', v_order_number, 'subtotal_minor', v_subtotal,
    'shipping_minor', v_shipping, 'shipping_base_minor', v_shipping_base,
    'shipping_discount_minor', v_shipping_discount, 'cod_surcharge_minor', v_cod_surcharge,
    'total_minor', v_subtotal + v_shipping, 'cod_deposit_minor', v_cod_deposit,
    'cod_balance_due_minor', case when v_method = 'cod' then v_subtotal + v_shipping - v_cod_deposit else 0 end,
    'status', v_status, 'payment_status', v_payment_status
  );
end;
$$;

create or replace function public.release_expired_order_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order record;
  v_released integer := 0;
begin
  for v_order in
    select id from public.orders
    where reservation_expires_at <= now()
      and status in ('awaiting_payment', 'payment_review')
      and payment_status not in ('paid', 'cod_collected')
    for update skip locked
  loop
    perform private.order_release(v_order.id, false, 'Expired checkout reservation');
    update public.orders set
      status = 'cancelled', cancelled_at = now(), updated_at = now()
    where id = v_order.id;
    perform private.order_count(v_order.id);
    insert into public.order_status_history (order_id, status, payment_status, note)
    select id, 'cancelled', payment_status, 'Payment window expired' from public.orders where id = v_order.id;
    v_released := v_released + 1;
  end loop;
  return v_released;
end;
$$;

-- Order status changes ----------------------------------------------------------
create or replace function public.admin_update_order(
  p_order_id uuid,
  p_status public.order_status,
  p_payment_status public.payment_status,
  p_note text default null,
  p_shipment_number text default null,
  p_courier text default null,
  p_tracking_url text default null,
  p_proof_status text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_previous public.orders%rowtype;
  v_line record;
  v_status public.order_status := p_status;
  v_payment_status public.payment_status := p_payment_status;
  v_proofs_updated integer := 0;
  v_was_out boolean;
begin
  if v_actor is null or not (select private.has_any_role(array['support','warehouse','admin','super_admin']::public.app_role[])) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_proof_status is not null and p_proof_status not in ('approved', 'rejected') then
    raise exception 'INVALID_PROOF_STATUS' using errcode = '22023';
  end if;
  if p_proof_status is not null and not (select private.has_any_role(array['support','admin','super_admin']::public.app_role[])) then
    raise exception 'PROOF_REVIEW_FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_previous from public.orders where id = p_order_id for update;
  if v_previous.id is null then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_previous.status in ('cancelled', 'returned') and p_status <> v_previous.status then
    raise exception 'TERMINAL_ORDER' using errcode = 'P0001';
  end if;

  if p_proof_status is not null then
    if v_previous.payment_method not in ('cod', 'vodafone_cash', 'instapay') then
      raise exception 'PROOF_NOT_SUPPORTED' using errcode = '22023';
    end if;

    update public.payment_proofs set
      status = p_proof_status,
      reviewer_id = v_actor,
      review_note = nullif(trim(p_note), ''),
      reviewed_at = now()
    where order_id = p_order_id and status = 'pending';
    get diagnostics v_proofs_updated = row_count;
    if v_proofs_updated = 0 then
      raise exception 'PROOF_NOT_PENDING' using errcode = 'P0001';
    end if;

    if p_proof_status = 'approved' then
      v_status := 'confirmed';
      v_payment_status := case
        when v_previous.payment_method = 'cod' then 'cod_due'::public.payment_status
        else 'paid'::public.payment_status
      end;
    else
      v_status := 'payment_review';
      v_payment_status := 'rejected';
    end if;
  elsif v_previous.payment_method in ('cod', 'vodafone_cash', 'instapay')
    and v_previous.payment_status = 'proof_submitted'
    and p_payment_status in ('paid', 'cod_due') then
    raise exception 'PROOF_APPROVAL_REQUIRED' using errcode = 'P0001';
  end if;

  if v_previous.payment_method = 'paymob'
    and v_previous.payment_status <> 'paid'
    and v_payment_status = 'paid' then
    raise exception 'PAYMOB_WEBHOOK_REQUIRED' using errcode = 'P0001';
  end if;
  if v_status in ('shipped', 'out_for_delivery') and coalesce(trim(p_shipment_number), '') = '' then
    raise exception 'SHIPMENT_NUMBER_REQUIRED' using errcode = '22023';
  end if;
  if v_status = 'cancelled' and v_previous.status in ('delivered', 'partially_returned') then
    raise exception 'ALREADY_DELIVERED' using errcode = 'P0001';
  end if;
  -- Only what was sent can come back; an order still here is cancelled instead.
  if v_status in ('returned', 'partially_returned') and v_status <> v_previous.status
    and v_previous.status not in ('shipped', 'out_for_delivery', 'delivered', 'partially_returned') then
    raise exception 'ORDER_NOT_SENT' using errcode = 'P0001';
  end if;

  v_was_out := v_previous.status in ('shipped', 'out_for_delivery');
  if v_status <> v_previous.status then
    if v_status in ('confirmed', 'processing') and v_previous.status in ('awaiting_payment', 'payment_review') then
      -- Pieces that reached the shelf since the order was placed are used first.
      perform private.order_fill(p_order_id, false);
    elsif v_status in ('shipped', 'out_for_delivery', 'delivered') and v_previous.status <> 'delivered'
      and v_previous.status <> 'partially_returned' then
      -- What leaves the shop exists: anything not marked as made yet was made.
      perform private.order_fill(p_order_id, true);
    end if;

    if v_status = 'delivered' and v_previous.status <> 'partially_returned' then
      for v_line in select variant_id, quantity from public.order_items where order_id = p_order_id and variant_id is not null order by variant_id loop
        update public.inventory set on_hand = on_hand - v_line.quantity, reserved = greatest(0, reserved - v_line.quantity), updated_at = now()
        where variant_id = v_line.variant_id and on_hand >= v_line.quantity;
        if not found then raise exception 'INSUFFICIENT_STOCK_AT_FULFILMENT' using errcode = 'P0001'; end if;
        insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
        values (v_line.variant_id, 'sale', -v_line.quantity, 'order', p_order_id::text, 'Order delivered', v_actor);
      end loop;
    elsif v_status = 'returned' and v_previous.status in ('delivered', 'partially_returned') then
      -- A return request has its own pieces; without one, the whole order came back.
      if not exists (select 1 from public.return_requests r where r.order_id = p_order_id and r.status::text in ('received', 'completed')) then
        perform private.order_came_back_pieces(p_order_id, true);
      end if;
    elsif v_status in ('cancelled', 'returned') and v_was_out then
      perform private.order_release(p_order_id, true, 'Sent out and not delivered');
      perform private.order_came_back_pieces(p_order_id, false);
    elsif v_status in ('cancelled', 'returned') then
      perform private.order_release(p_order_id, false, 'Order cancelled');
    elsif v_previous.status = 'delivered' and v_status <> 'partially_returned' then
      -- "Delivered" was marked by mistake: the pieces are still ours and still this order's.
      for v_line in select variant_id, quantity from public.order_items where order_id = p_order_id and variant_id is not null order by variant_id loop
        update public.inventory set on_hand = on_hand + v_line.quantity, reserved = reserved + v_line.quantity, updated_at = now()
        where variant_id = v_line.variant_id;
        insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
        values (v_line.variant_id, 'return', v_line.quantity, 'order', p_order_id::text, 'Delivery undone', v_actor);
      end loop;
    end if;
  end if;

  update public.orders set
    status = v_status,
    payment_status = v_payment_status,
    shipment_number = nullif(trim(p_shipment_number), ''),
    courier = nullif(trim(p_courier), ''),
    tracking_url = nullif(trim(p_tracking_url), ''),
    paid_at = case when v_payment_status in ('paid', 'cod_collected') then coalesce(paid_at, now()) else paid_at end,
    shipped_at = case when v_status in ('shipped', 'out_for_delivery', 'delivered') then coalesce(shipped_at, now()) else shipped_at end,
    delivered_at = case when v_status = 'delivered' then coalesce(delivered_at, now()) else delivered_at end,
    cancelled_at = case when v_status = 'cancelled' then coalesce(cancelled_at, now()) else cancelled_at end,
    updated_at = now()
  where id = p_order_id;
  perform private.order_count(p_order_id);

  insert into public.order_status_history (order_id, status, payment_status, note, actor_id)
  values (
    p_order_id,
    v_status,
    v_payment_status,
    coalesce(
      nullif(trim(p_note), ''),
      case p_proof_status
        when 'approved' then 'Payment proof approved'
        when 'rejected' then 'Payment proof rejected'
        else null
      end
    ),
    v_actor
  );
end;
$$;

-- The courier brought it back (refused, no answer...) or the customer sent it all back.
create function public.order_came_back(p_order_id uuid, p_reason text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype;
begin
  if (select auth.uid()) is null or not private.has_any_role(array['support','warehouse','admin','super_admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_reason is null or p_reason not in ('refused','no_answer','size','colour','changed_mind','defect','shipping_damage','other') then
    raise exception 'REASON_REQUIRED' using errcode = '22023';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.id is null then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_order.status::text not in ('shipped','out_for_delivery','delivered') then
    raise exception 'ORDER_NOT_SENT' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.return_requests r where r.order_id = p_order_id
      and r.status::text in ('requested','reviewing','approved','received')) then
    raise exception 'RETURN_REQUEST_OPEN' using errcode = 'P0001';
  end if;
  perform public.admin_update_order(p_order_id, 'returned', v_order.payment_status, p_note,
    v_order.shipment_number, v_order.courier, v_order.tracking_url, null);
  update public.returned_pieces set reason = p_reason, note = nullif(left(trim(p_note), 500), '')
  where order_id = p_order_id and source = 'order' and verdict is null;
end;
$$;

-- Returns requested by customers ---------------------------------------------------
-- Receiving a piece puts it in the inspection list. It reaches the shelf from there.
create function private.sync_return_pieces()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_item record; v_waiting integer; v_target integer; v_delta integer; v_row record; v_reason text;
begin
  if new.status::text not in ('received','completed') then return null; end if;
  v_reason := case new.reason_code
    when 'size' then 'size' when 'colour' then 'colour' when 'quality' then 'defect'
    when 'damaged' then 'shipping_damage' when 'changed_mind' then 'changed_mind' else 'other'
  end;
  for v_item in
    select ri.id, ri.received_quantity, ri.restocked_quantity, i.variant_id,
      concat_ws(' · ', i.title_ar, i.colour_ar, i.size) as label_ar, concat_ws(' · ', i.title_en, i.colour_en, i.size) as label_en
    from public.return_request_items ri join public.order_items i on i.id = ri.order_item_id
    where ri.return_request_id = new.id order by ri.id
  loop
    select coalesce(sum(quantity) filter (where verdict is null), 0),
      greatest(0, v_item.received_quantity - v_item.restocked_quantity - coalesce(sum(quantity) filter (where verdict = 'problem'), 0))
    into v_waiting, v_target
    from public.returned_pieces where return_item_id = v_item.id;
    v_delta := v_target - v_waiting;
    if v_delta > 0 then
      insert into public.returned_pieces (source, order_id, return_item_id, variant_id, label_ar, label_en, quantity, was_delivered, reason)
      values ('return', new.order_id, v_item.id, v_item.variant_id, v_item.label_ar, v_item.label_en, v_delta, true, v_reason);
    elsif v_delta < 0 then
      v_delta := -v_delta;
      for v_row in select id, quantity from public.returned_pieces
        where return_item_id = v_item.id and verdict is null order by id desc for update
      loop
        exit when v_delta = 0;
        if v_row.quantity <= v_delta then
          delete from public.returned_pieces where id = v_row.id;
          v_delta := v_delta - v_row.quantity;
        else
          update public.returned_pieces set quantity = quantity - v_delta where id = v_row.id;
          v_delta := 0;
        end if;
      end loop;
    end if;
    -- Fewer received than were already inspected cannot be true.
    if v_item.received_quantity < v_item.restocked_quantity + (select coalesce(sum(quantity), 0) from public.returned_pieces
        where return_item_id = v_item.id and verdict = 'problem') then
      raise exception 'ALREADY_INSPECTED' using errcode = 'P0001';
    end if;
  end loop;
  return null;
end;
$$;
revoke all on function private.sync_return_pieces() from public, anon, authenticated;
create trigger return_requests_inspection
after update on public.return_requests
for each row execute function private.sync_return_pieces();

-- Inspection ---------------------------------------------------------------------
create function private.workshop_guard()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null
    or not private.has_any_role(array['support','warehouse','admin','super_admin']::public.app_role[]) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.workshop_guard() from public, anon, authenticated;

create function public.inspect_returned(p_id bigint, p_good integer, p_bad integer, p_problem text default null, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_piece public.returned_pieces%rowtype;
  v_good integer := coalesce(p_good, 0);
  v_bad integer := coalesce(p_bad, 0);
  v_left integer;
  v_today date := private.money_day(now());
  v_actor uuid := (select auth.uid());
  v_note text := nullif(left(trim(p_note), 500), '');
begin
  perform private.workshop_guard();
  select * into v_piece from public.returned_pieces where id = p_id for update;
  if v_piece.id is null then raise exception 'NOT_FOUND' using errcode = 'P0002'; end if;
  if v_piece.verdict is not null then raise exception 'ALREADY_INSPECTED' using errcode = 'P0001'; end if;
  if v_good < 0 or v_bad < 0 or v_good + v_bad = 0 or v_good + v_bad > v_piece.quantity then
    raise exception 'INVALID_QUANTITY' using errcode = '22023';
  end if;
  if v_bad > 0 and (p_problem is null or p_problem not in ('sewing','fabric','stain','wrong_size','wrong_colour','shipping_damage','other')) then
    raise exception 'PROBLEM_REQUIRED' using errcode = '22023';
  end if;
  v_left := v_piece.quantity - v_good - v_bad;

  -- The row takes the first verdict; other verdicts and what is left get rows of their own.
  update public.returned_pieces set
    quantity = case when v_good > 0 then v_good else v_bad end,
    verdict = case when v_good > 0 then 'good' else 'problem' end,
    problem = case when v_good > 0 then null else p_problem end,
    note = coalesce(v_note, note), inspected_on = v_today, inspected_by = v_actor
  where id = p_id;
  if v_good > 0 and v_bad > 0 then
    insert into public.returned_pieces (source, order_id, sale_id, return_item_id, variant_id, label_ar, label_en,
      quantity, was_delivered, reason, verdict, problem, note, created_at, inspected_on, inspected_by)
    values (v_piece.source, v_piece.order_id, v_piece.sale_id, v_piece.return_item_id, v_piece.variant_id,
      v_piece.label_ar, v_piece.label_en, v_bad, v_piece.was_delivered, v_piece.reason, 'problem', p_problem,
      coalesce(v_note, v_piece.note), v_piece.created_at, v_today, v_actor);
  end if;
  if v_left > 0 then
    insert into public.returned_pieces (source, order_id, sale_id, return_item_id, variant_id, label_ar, label_en,
      quantity, was_delivered, reason, note, created_at)
    values (v_piece.source, v_piece.order_id, v_piece.sale_id, v_piece.return_item_id, v_piece.variant_id,
      v_piece.label_ar, v_piece.label_en, v_left, v_piece.was_delivered, v_piece.reason, v_piece.note, v_piece.created_at);
  end if;

  if v_good > 0 then
    if v_piece.variant_id is not null then
      insert into public.inventory (variant_id) values (v_piece.variant_id) on conflict (variant_id) do nothing;
      update public.inventory set on_hand = on_hand + v_good, updated_at = now() where variant_id = v_piece.variant_id;
      insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
      values (v_piece.variant_id, 'return', v_good, 'returned_piece', p_id::text, 'Inspected and fit to sell', v_actor);
    end if;
    if v_piece.return_item_id is not null then
      update public.return_request_items set restocked_quantity = restocked_quantity + v_good where id = v_piece.return_item_id;
    end if;
  end if;
end;
$$;

-- A faulty piece that was repaired goes back on the shelf.
create function public.fix_returned(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_piece public.returned_pieces%rowtype;
begin
  perform private.workshop_guard();
  select * into v_piece from public.returned_pieces where id = p_id for update;
  if v_piece.id is null or v_piece.verdict is distinct from 'problem' or v_piece.fixed_on is not null then
    raise exception 'NOT_FOUND' using errcode = 'P0002';
  end if;
  update public.returned_pieces set fixed_on = private.money_day(now()), fixed_by = (select auth.uid()) where id = p_id;
  if v_piece.variant_id is not null then
    insert into public.inventory (variant_id) values (v_piece.variant_id) on conflict (variant_id) do nothing;
    update public.inventory set on_hand = on_hand + v_piece.quantity, updated_at = now() where variant_id = v_piece.variant_id;
    insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
    values (v_piece.variant_id, 'return', v_piece.quantity, 'returned_piece', p_id::text, 'Repaired', (select auth.uid()));
  end if;
end;
$$;

-- admin_update_return no longer puts pieces on the shelf: inspection does.
-- Only the two lines about restocked quantities change in the existing function.
do $$
declare v_definition text;
begin
  v_definition := pg_catalog.pg_get_functiondef(
    'private.admin_update_return(uuid,public.return_request_status,public.return_resolution,text,text,bigint,public.return_refund_method,text,jsonb)'::regprocedure);
  if position('v_new_restocked := (v_line ->> ''restocked_quantity'')::integer;' in v_definition) = 0
    or position('if v_new_received < 0' in v_definition) = 0 then
    raise exception 'admin_update_return is not the version this change expects';
  end if;
  v_definition := replace(v_definition, 'v_new_restocked := (v_line ->> ''restocked_quantity'')::integer;', '');
  v_definition := replace(v_definition, 'if v_new_received < 0', 'v_new_restocked := v_item.restocked_quantity;
    if v_new_received < 0');
  execute v_definition;
end;
$$;

-- The workshop screen ----------------------------------------------------------------
-- Every line still waiting for pieces, website orders and outside sales together.
create view private.waiting_to_make as
select 'order'::text as source, o.id::text as ref, i.id as line_id, i.variant_id,
  o.order_number as number, o.customer_name, i.quantity - i.allocated as quantity, o.created_at as since,
  concat_ws(' · ', i.title_ar, i.colour_ar, i.size) as label_ar, concat_ws(' · ', i.title_en, i.colour_en, i.size) as label_en
from public.order_items i
join public.orders o on o.id = i.order_id
where o.status::text in ('confirmed','processing','ready_to_ship') and i.variant_id is not null and i.quantity > i.allocated
union all
select 'sale', s.id::text, i.id, i.variant_id, null, s.customer_name, i.quantity - i.allocated, s.created_at,
  i.label_ar, i.label_en
from public.money_sale_items i
join public.money_sales s on s.id = i.sale_id
where s.status = 'pending' and i.variant_id is not null and i.quantity > i.allocated;

create function public.workshop_board()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_result jsonb;
begin
  perform private.workshop_guard();
  select jsonb_build_object(
    'settings', (select jsonb_build_object('madeToOrder', made_to_order, 'daysMin', make_days_min, 'daysMax', make_days_max) from public.shop_settings),
    'toMake', coalesce((
      select jsonb_agg(jsonb_build_object(
          'variantId', g.variant_id, 'labelAr', g.label_ar, 'labelEn', g.label_en, 'quantity', g.quantity,
          'free', coalesce((select greatest(0, on_hand - reserved) from public.inventory v where v.variant_id = g.variant_id), 0),
          'lines', g.lines) order by g.since)
      from (
        select variant_id, min(label_ar) as label_ar, min(label_en) as label_en, sum(quantity)::integer as quantity, min(since) as since,
          jsonb_agg(jsonb_build_object('source', source, 'ref', ref, 'number', number, 'customer', customer_name,
            'quantity', quantity, 'since', since) order by since, line_id) as lines
        from private.waiting_to_make group by variant_id
      ) g), '[]'::jsonb),
    'waiting', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'source', r.source, 'number', o.order_number, 'saleId', r.sale_id,
          'customer', coalesce(o.customer_name, s.customer_name), 'labelAr', r.label_ar, 'labelEn', r.label_en,
          'quantity', r.quantity, 'reason', r.reason, 'note', r.note, 'wasDelivered', r.was_delivered, 'since', r.created_at)
        order by r.created_at, r.id)
      from public.returned_pieces r
      left join public.orders o on o.id = r.order_id
      left join public.money_sales s on s.id = r.sale_id
      where r.verdict is null), '[]'::jsonb),
    'problems', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'source', r.source, 'number', o.order_number, 'saleId', r.sale_id,
          'labelAr', r.label_ar, 'labelEn', r.label_en, 'quantity', r.quantity, 'reason', r.reason,
          'problem', r.problem, 'note', r.note, 'inspectedOn', r.inspected_on)
        order by r.inspected_on desc, r.id desc)
      from public.returned_pieces r
      left join public.orders o on o.id = r.order_id
      where r.verdict = 'problem' and r.fixed_on is null), '[]'::jsonb),
    'done', coalesce((
      select jsonb_agg(to_jsonb(d)) from (
        select r.id, o.order_number as number, r.sale_id as "saleId", r.label_ar as "labelAr", r.label_en as "labelEn",
          r.quantity, r.verdict, r.problem, r.inspected_on as "inspectedOn", r.fixed_on as "fixedOn"
        from public.returned_pieces r left join public.orders o on o.id = r.order_id
        where r.verdict is not null
        order by coalesce(r.fixed_on, r.inspected_on) desc, r.id desc limit 20
      ) d), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

-- Holds shelf pieces for whoever has waited longest, instead of making them.
create function public.workshop_use_stock(p_variant_id bigint, p_source text default null, p_ref text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_line record; v_taken integer; v_total integer := 0;
begin
  perform private.workshop_guard();
  perform pg_catalog.pg_advisory_xact_lock(746463003);
  for v_line in
    select * from private.waiting_to_make w
    where w.variant_id = p_variant_id and (p_ref is null or (w.source = p_source and w.ref = p_ref))
    order by w.since, w.line_id
  loop
    v_taken := private.stock_take(p_variant_id, v_line.quantity,
      case v_line.source when 'order' then 'order' else 'money_sale' end, v_line.ref, 'Taken from stock instead of making');
    exit when v_taken = 0;
    if v_line.source = 'order' then
      update public.order_items set allocated = allocated + v_taken where id = v_line.line_id;
    else
      update public.money_sale_items set allocated = allocated + v_taken where id = v_line.line_id;
    end if;
    v_total := v_total + v_taken;
  end loop;
  return v_total;
end;
$$;

-- Records what the workshop made. It goes to whoever has waited longest; anything
-- beyond that goes on the shelf. What was paid can be recorded at the same time.
create function public.workshop_made(p_variant_id bigint, p_quantity integer, p_source text default null, p_ref text default null,
  p_paid_minor bigint default 0, p_account public.money_account default 'cash', p_seen_needed integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_line record;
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
    v_left := v_left - v_give;
    v_to_orders := v_to_orders + v_give;
  end loop;

  if v_left > 0 then
    if p_ref is not null then raise exception 'INVALID_QUANTITY' using errcode = '22023'; end if;
    perform private.stock_make(p_variant_id, v_left, false, 'workshop', null, 'Made in the workshop');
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

create function public.save_shop_settings(p_made_to_order boolean, p_days_min integer, p_days_max integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  if p_days_min is null or p_days_max is null or p_days_min < 1 or p_days_max < p_days_min or p_days_max > 60 then
    raise exception 'INVALID_DAYS' using errcode = '22023';
  end if;
  update public.shop_settings set made_to_order = coalesce(p_made_to_order, made_to_order),
    make_days_min = p_days_min, make_days_max = p_days_max, updated_at = now();
end;
$$;

revoke all on function public.order_came_back(uuid, text, text), public.inspect_returned(bigint, integer, integer, text, text),
  public.fix_returned(bigint), public.workshop_board(), public.workshop_use_stock(bigint, text, text),
  public.workshop_made(bigint, integer, text, text, bigint, public.money_account, integer),
  public.save_shop_settings(boolean, integer, integer) from public, anon;
grant execute on function public.order_came_back(uuid, text, text), public.inspect_returned(bigint, integer, integer, text, text),
  public.fix_returned(bigint), public.workshop_board(), public.workshop_use_stock(bigint, text, text),
  public.workshop_made(bigint, integer, text, text, bigint, public.money_account, integer),
  public.save_shop_settings(boolean, integer, integer) to authenticated;

-- Sales outside the website ------------------------------------------------------
-- Moves a sale's pieces between held, out and in. What the shelf cannot give is made.
create or replace function private.money_move_stock(p_sale_id bigint, p_to text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_from text;
  v_item record;
  v_taken integer;
  v_missing integer;
  v_on_hand integer;
  v_reserved integer;
  v_actor uuid := (select auth.uid());
begin
  select stock_state into v_from from public.money_sales where id = p_sale_id for update;
  if v_from is null or v_from = p_to then return; end if;
  -- Always in the same order, so two staff saving at once cannot lock each other out.
  for v_item in
    select id, variant_id, quantity, allocated, label_ar, label_en from public.money_sale_items
    where sale_id = p_sale_id and variant_id is not null order by variant_id
  loop
    if v_from = 'held' and v_item.allocated > 0 then
      update public.inventory set reserved = greatest(0, reserved - v_item.allocated), updated_at = now()
      where variant_id = v_item.variant_id;
      insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
      values (v_item.variant_id, 'release', -v_item.allocated, 'money_sale', p_sale_id::text, 'Sale outside the website', v_actor);
    elsif v_from = 'out' then
      update public.inventory set on_hand = on_hand + v_item.quantity, updated_at = now() where variant_id = v_item.variant_id;
      insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
      values (v_item.variant_id, 'return', v_item.quantity, 'money_sale', p_sale_id::text, 'Sale outside the website', v_actor);
    end if;

    v_taken := 0;
    if p_to in ('held', 'out') then
      insert into public.inventory (variant_id) values (v_item.variant_id) on conflict (variant_id) do nothing;
      select on_hand, reserved into v_on_hand, v_reserved from public.inventory where variant_id = v_item.variant_id for update;
      v_missing := greatest(0, v_item.quantity - (v_on_hand - v_reserved));
      if v_missing > 0 and not private.made_to_order() then
        -- Both names, so the screen can show the one in its own language.
        raise exception 'STOCK_SHORT' using errcode = 'P0001', detail = v_item.label_ar || E'\n' || v_item.label_en;
      end if;
      if p_to = 'held' then
        v_taken := private.stock_take(v_item.variant_id, v_item.quantity, 'money_sale', p_sale_id::text, 'Sale outside the website');
      else
        perform private.stock_make(v_item.variant_id, v_missing, false, 'money_sale', p_sale_id::text, 'Made for the sale');
        update public.inventory set on_hand = on_hand - v_item.quantity, updated_at = now() where variant_id = v_item.variant_id;
        insert into public.inventory_movements (variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, actor_id)
        values (v_item.variant_id, 'sale', -v_item.quantity, 'money_sale', p_sale_id::text, 'Sale outside the website', v_actor);
        v_taken := v_item.quantity;
      end if;
    end if;
    update public.money_sale_items set allocated = v_taken where id = v_item.id;
  end loop;
  update public.money_sales set stock_state = p_to where id = p_sale_id;
end;
$$;

create or replace function private.money_sync_stock(p_sale_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare v_to text;
begin
  select case
    when status = 'pending' then 'held'
    when status = 'delivered' then 'out'
    when status = 'cancelled' then 'in'
    -- Came back: the pieces are out of the shop until they are inspected.
    when exists (select 1 from public.returned_pieces r where r.sale_id = s.id) then 'out'
    else stock_state
  end into v_to from public.money_sales s where id = p_sale_id;
  perform private.money_move_stock(p_sale_id, v_to);
end;
$$;

-- The pieces of a sale that came back cannot be swapped for others afterwards.
create function private.keep_returned_sale_items()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.returned_pieces r where r.sale_id = old.sale_id)
    and exists (select 1 from public.money_sales s where s.id = old.sale_id) then
    raise exception 'ALREADY_CAME_BACK' using errcode = 'P0001';
  end if;
  return old;
end;
$$;
revoke all on function private.keep_returned_sale_items() from public, anon, authenticated;
create trigger money_sale_items_keep_returned
before delete on public.money_sale_items
for each row execute function private.keep_returned_sale_items();

drop function public.money_set_sale_status(bigint, text, date, bigint, bigint, public.money_account, boolean);
create function public.money_set_sale_status(p_id bigint, p_status text, p_date date,
  p_return_fee bigint default 0, p_refunded bigint default 0, p_refund_account public.money_account default 'cash',
  p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_sale public.money_sales%rowtype;
begin
  perform private.money_guard();
  if p_status is null or p_status not in ('pending','delivered','returned','cancelled') then
    raise exception 'INVALID_STATUS' using errcode = '22023';
  end if;
  if p_reason is not null and p_reason not in ('refused','no_answer','size','colour','changed_mind','defect','shipping_damage','other') then
    raise exception 'REASON_REQUIRED' using errcode = '22023';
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
  if v_sale.status = 'returned' and p_status <> 'returned' then
    if exists (select 1 from public.returned_pieces r where r.sale_id = p_id and r.verdict is not null) then
      raise exception 'ALREADY_INSPECTED' using errcode = 'P0001';
    end if;
    delete from public.returned_pieces where sale_id = p_id;
  end if;

  update public.money_sales set
    status = p_status,
    delivered_on = case p_status when 'delivered' then p_date when 'returned' then delivered_on else null end,
    closed_on = case when p_status in ('returned','cancelled') then p_date end,
    return_fee_minor = case when p_status = 'returned' then coalesce(p_return_fee, 0) else 0 end,
    refunded_minor = case when p_status in ('returned','cancelled') then coalesce(p_refunded, 0) else 0 end,
    refund_account = coalesce(p_refund_account, 'cash'),
    restocked = case when p_status = 'returned' and v_sale.status = 'returned' then restocked else true end,
    updated_at = now()
  where id = p_id;

  if p_status = 'returned' and v_sale.status <> 'returned' then
    insert into public.returned_pieces (source, sale_id, variant_id, label_ar, label_en, quantity, was_delivered, reason)
    select 'sale', p_id, i.variant_id, i.label_ar, i.label_en, i.quantity, v_sale.delivered_on is not null, p_reason
    from public.money_sale_items i where i.sale_id = p_id order by i.id;
    -- A sale typed by hand, with nothing picked from stock.
    insert into public.returned_pieces (source, sale_id, label_ar, label_en, quantity, was_delivered, reason)
    select 'sale', p_id, coalesce(v_sale.description, 'قطعة من بيعة #' || p_id), coalesce(v_sale.description, 'Piece from sale #' || p_id),
      greatest(v_sale.pieces, 1), v_sale.delivered_on is not null, p_reason
    where not exists (select 1 from public.money_sale_items i where i.sale_id = p_id);
  end if;
  perform private.money_sync_stock(p_id);
end;
$$;
revoke all on function public.money_set_sale_status(bigint, text, date, bigint, bigint, public.money_account, text) from public, anon;
grant execute on function public.money_set_sale_status(bigint, text, date, bigint, bigint, public.money_account, text) to authenticated;

-- Profit ---------------------------------------------------------------------------
-- What each inspected lot cost to make, taken from where that sale's cost lives.
create view private.returned_costs as
select r.id, r.source, r.verdict, r.was_delivered, r.inspected_on, r.fixed_on, r.order_id, r.sale_id,
  exists (select 1 from public.return_request_items ri join public.return_requests q on q.id = ri.return_request_id
    where ri.id = r.return_item_id and q.resolution::text in ('refund','store_credit')) as refunded_return,
  coalesce(case
    when r.source = 'sale' then round(s.cost_minor::numeric * r.quantity / greatest(s.pieces, 1))
    when x.cost_minor is not null then round(x.cost_minor::numeric * r.quantity / greatest(items.pieces, 1))
    else r.quantity * coalesce(line.unit_cost_minor, c.cost_minor)
  end, 0)::bigint as cost_minor
from public.returned_pieces r
left join public.money_sales s on s.id = r.sale_id
left join public.money_order_extras x on x.order_id = r.order_id
left join lateral (select sum(i.quantity)::integer as pieces from public.order_items i where i.order_id = r.order_id) items on true
left join lateral (
  select m.unit_cost_minor, i.product_id from public.order_items i
  left join public.money_item_costs m on m.order_item_id = i.id
  where i.order_id = r.order_id and i.variant_id is not distinct from r.variant_id
  order by i.id limit 1
) line on true
left join public.product_costs c on c.product_id = line.product_id
where r.verdict is not null;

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
-- marked returned before inspection existed: the pieces came back
select coalesce(o.refunded_on, o.delivered_on), 'goods_cost', null, coalesce(o.cost_minor, 0), 'order', o.id::text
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
  ri.restocked_quantity * coalesce(s.unit_cost_minor, c.cost_minor, 0), 'order', r.order_id::text
from public.return_requests r
join public.return_request_items ri on ri.return_request_id = r.id
join public.order_items i on i.id = ri.order_item_id
left join public.money_item_costs s on s.order_item_id = i.id
left join public.product_costs c on c.product_id = i.product_id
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
