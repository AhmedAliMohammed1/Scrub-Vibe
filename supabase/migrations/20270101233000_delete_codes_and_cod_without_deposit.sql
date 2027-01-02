-- Two things staff asked for: deleting a discount code, and a switch that allows cash on
-- delivery with no deposit for products whose deposit is 0.

-- Deleting a code keeps what it already did: past orders keep their amounts, and the
-- redemption stays so campaign budgets still count it.
alter table public.discount_redemptions
  alter column discount_code_id drop not null,
  drop constraint discount_redemptions_discount_code_id_fkey,
  add constraint discount_redemptions_discount_code_id_fkey
    foreign key (discount_code_id) references public.discount_codes(id) on delete set null;

alter table public.shop_settings
  add column cod_without_deposit boolean not null default false;

create function public.save_cod_without_deposit(p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.has_any_role(array['admin','super_admin']::public.app_role[])) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_enabled is null then raise exception 'INVALID_VALUE' using errcode = '22023'; end if;
  update public.shop_settings set cod_without_deposit = p_enabled, updated_at = now() where true;
end;
$$;

revoke all on function public.save_cod_without_deposit(boolean) from public, anon;
grant execute on function public.save_cod_without_deposit(boolean) to authenticated;

-- As before. While the switch is on, a cash-on-delivery order made only of 0-deposit
-- products needs no transfer: it waits for staff to confirm it and never expires by itself.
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
  -- Cash on delivery with nothing to pay first: no receipt, and staff confirm the order by hand.
  v_no_deposit boolean := false;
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
  if v_method = 'cod' and v_shop.cod_without_deposit then
    v_no_deposit := not exists (
      select 1
      from jsonb_array_elements(p_order -> 'items') i
      join public.product_variants pv on pv.id = (i.value ->> 'variant_id')::bigint
      join public.products p on p.id = pv.product_id
      where p.cod_deposit_minor > 0
    );
  end if;
  -- The checkout and the shop must agree on whether anything is transferred first.
  if v_method = 'cod' and (
    (v_no_deposit and coalesce(p_proof_path, '') <> '')
    or (not v_no_deposit and coalesce((p_order ->> 'cod_without_deposit')::boolean, false))
  ) then
    raise exception 'COD_DEPOSIT_CHANGED' using errcode = 'P0001';
  end if;
  if v_method = 'cod' and not v_no_deposit
     and coalesce(v_deposit_method, '') not in ('vodafone_cash', 'instapay') then
    raise exception 'COD_DEPOSIT_METHOD_REQUIRED' using errcode = 'P0001';
  end if;
  if v_method <> 'cod' or v_no_deposit then v_deposit_method := null; end if;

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
    when v_no_deposit then 'cod_due'::public.payment_status
    when v_method in ('cod', 'vodafone_cash', 'instapay') then 'proof_submitted'::public.payment_status
    else 'pending'::public.payment_status
  end;
  if v_method in ('cod', 'vodafone_cash', 'instapay') and not v_no_deposit and coalesce(p_proof_path, '') = '' then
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
    case when v_no_deposit then null
         when v_method = 'paymob' then now() + interval '30 minutes'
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
    if v_method = 'cod' and v_variant.cod_deposit_minor <= 0 and not v_shop.cod_without_deposit then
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
  -- A deposit set on a product between the check above and here.
  if v_no_deposit and v_cod_deposit > 0 then raise exception 'COD_DEPOSIT_CHANGED' using errcode = 'P0001'; end if;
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
    case when v_no_deposit then 'Cash on delivery order, no deposit'
         when v_method = 'cod' then 'COD deposit submitted for review' else 'Order created after phone verification' end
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
