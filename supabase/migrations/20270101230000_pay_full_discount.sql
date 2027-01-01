-- A discount for paying the whole order up front instead of a cash-on-delivery deposit.
-- Staff choose the percentage, switch it on and off, and can give it a start and an end.
-- The amount is part of orders.discount_minor, so totals and the money book need no change;
-- orders.pay_full_discount_minor says how much of the discount it was.

alter table public.shop_settings
  add column pay_full_enabled boolean not null default false,
  add column pay_full_percent_bp integer not null default 0 check (pay_full_percent_bp between 0 and 5000),
  add column pay_full_starts_at timestamptz,
  add column pay_full_ends_at timestamptz,
  add constraint shop_settings_pay_full_rate check (not pay_full_enabled or pay_full_percent_bp > 0),
  add constraint shop_settings_pay_full_window
    check (pay_full_starts_at is null or pay_full_ends_at is null or pay_full_ends_at > pay_full_starts_at);

alter table public.orders
  add column pay_full_discount_minor bigint not null default 0,
  add constraint orders_pay_full_discount_valid
    check (pay_full_discount_minor >= 0 and pay_full_discount_minor <= discount_minor);

-- A percentage of the products, rounded up to a whole pound so the amount to transfer stays simple.
-- p_grace keeps an offer that has just ended good for a customer who already transferred the money.
create function private.pay_full_discount(p_base bigint, p_grace interval)
returns bigint
language sql
stable
set search_path = ''
as $$
  select coalesce((
    select least(greatest(p_base, 0), ((greatest(p_base, 0) * s.pay_full_percent_bp + 999999) / 1000000) * 100)
    from public.shop_settings s
    where s.pay_full_enabled
      and (s.pay_full_starts_at is null or now() >= s.pay_full_starts_at)
      and (s.pay_full_ends_at is null or now() < s.pay_full_ends_at + p_grace)
    limit 1
  ), 0::bigint);
$$;

revoke all on function private.pay_full_discount(bigint, interval) from public, anon, authenticated;

-- The two times are what staff read on an Egyptian clock.
create function public.save_pay_full_discount(
  p_enabled boolean,
  p_percent_bp integer,
  p_starts_local timestamp default null,
  p_ends_local timestamp default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_starts timestamptz := p_starts_local at time zone 'Africa/Cairo';
  v_ends timestamptz := p_ends_local at time zone 'Africa/Cairo';
begin
  if not (select private.has_any_role(array['admin','super_admin']::public.app_role[])) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_enabled is null or p_percent_bp is null or p_percent_bp < 0 or p_percent_bp > 5000
     or (p_enabled and p_percent_bp = 0) then
    raise exception 'INVALID_PERCENT' using errcode = '22023';
  end if;
  if v_starts is not null and v_ends is not null and v_ends <= v_starts then
    raise exception 'INVALID_WINDOW' using errcode = '22023';
  end if;
  update public.shop_settings set
    pay_full_enabled = p_enabled,
    pay_full_percent_bp = p_percent_bp,
    pay_full_starts_at = v_starts,
    pay_full_ends_at = v_ends,
    updated_at = now()
  where true;
end;
$$;

revoke all on function public.save_pay_full_discount(boolean, integer, timestamp, timestamp) from public, anon;
grant execute on function public.save_pay_full_discount(boolean, integer, timestamp, timestamp) to authenticated;

-- As before, plus the pay-in-full discount after any code.
create or replace function public.create_promotional_order(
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
  v_result jsonb;
  v_order public.orders%rowtype;
  v_code public.discount_codes%rowtype;
  v_campaign public.discount_campaigns%rowtype;
  v_zone public.shipping_zones%rowtype;
  v_code_text text := upper(trim(coalesce(p_order ->> 'discount_code', '')));
  -- What the checkout showed the customer, who has already transferred that much less.
  v_shown bigint := coalesce((p_order ->> 'pay_full_discount_minor')::bigint, 0);
  v_offer bigint;
  v_discount bigint;
  v_usage integer;
  v_customer_usage integer;
  v_campaign_spend bigint;
  v_shipping_discount bigint := 0;
  v_shipping bigint;
  v_total bigint;
  v_today date := (now() at time zone 'Africa/Cairo')::date;
begin
  v_result := public.create_verified_order(
    p_verification_token_hash, p_tracking_token_hash, p_user_id, p_order, p_proof_path
  );
  if v_code_text = '' and v_shown <= 0 then return v_result; end if;

  select * into v_order from public.orders where id = (v_result ->> 'id')::uuid for update;

  if v_code_text <> '' then
    select * into v_code from public.discount_codes where code = v_code_text for update;
    if v_code.id is null then raise exception 'DISCOUNT_CODE_INVALID' using errcode = 'P0001'; end if;
    if not v_code.is_active then raise exception 'DISCOUNT_CODE_INACTIVE' using errcode = 'P0001'; end if;
    if (v_code.starts_on is not null and v_today < v_code.starts_on)
       or (v_code.ends_on is not null and v_today > v_code.ends_on) then
      raise exception 'DISCOUNT_CODE_EXPIRED' using errcode = 'P0001';
    end if;

    if v_code.campaign_id is not null then
      select * into v_campaign from public.discount_campaigns where id = v_code.campaign_id for update;
      if v_campaign.id is null or not v_campaign.is_active
         or v_today < v_campaign.starts_on or v_today > v_campaign.ends_on then
        raise exception 'DISCOUNT_CAMPAIGN_INACTIVE' using errcode = 'P0001';
      end if;
    end if;
    if v_order.subtotal_minor < v_code.minimum_subtotal_minor then
      raise exception 'DISCOUNT_MINIMUM_NOT_MET' using errcode = 'P0001';
    end if;

    select count(*)::integer into v_usage from public.discount_redemptions where discount_code_id = v_code.id;
    if v_code.usage_limit is not null and v_usage >= v_code.usage_limit then
      raise exception 'DISCOUNT_USAGE_LIMIT_REACHED' using errcode = 'P0001';
    end if;
    select count(*)::integer into v_customer_usage
    from public.discount_redemptions dr join public.orders o on o.id = dr.order_id
    where dr.discount_code_id = v_code.id and o.phone = v_order.phone;
    if v_customer_usage >= v_code.per_customer_limit then
      raise exception 'DISCOUNT_CUSTOMER_LIMIT_REACHED' using errcode = 'P0001';
    end if;

    v_discount := private.discount_amount(v_code.discount_type, v_code.value,
      v_code.maximum_discount_minor, v_order.subtotal_minor,
      case when v_order.payment_method = 'cod' then v_order.cod_deposit_minor else 0 end);
    if v_discount <= 0 then raise exception 'DISCOUNT_NOT_APPLICABLE' using errcode = 'P0001'; end if;
    if v_campaign.id is not null and v_campaign.budget_minor is not null then
      select coalesce(sum(discount_minor), 0) into v_campaign_spend
      from public.discount_redemptions where campaign_id = v_campaign.id;
      if v_campaign_spend + v_discount > v_campaign.budget_minor then
        raise exception 'DISCOUNT_CAMPAIGN_BUDGET_EXHAUSTED' using errcode = 'P0001';
      end if;
    end if;

    select * into v_zone from public.shipping_zones where id = v_order.shipping_zone_id;
    if v_zone.free_shipping_threshold_minor is not null
       and v_order.subtotal_minor - v_discount >= v_zone.free_shipping_threshold_minor then
      v_shipping_discount := v_order.shipping_base_minor;
    end if;
    v_shipping := v_order.shipping_base_minor - v_shipping_discount + v_order.cod_surcharge_minor;
    v_total := v_order.subtotal_minor - v_discount + v_shipping;

    update public.orders set
      discount_code_id = v_code.id,
      discount_code = v_code.code,
      discount_campaign_id = v_campaign.id,
      discount_campaign_name_en = v_campaign.name_en,
      discount_campaign_name_ar = v_campaign.name_ar,
      discount_minor = v_discount,
      shipping_discount_minor = v_shipping_discount,
      shipping_minor = v_shipping,
      total_minor = v_total,
      cod_balance_due_minor = case when payment_method = 'cod' then v_total - cod_deposit_minor else 0 end,
      updated_at = now()
    where id = v_order.id;

    update public.payment_proofs set amount_minor = case
      when v_order.payment_method = 'cod' then v_order.cod_deposit_minor else v_total end
    where order_id = v_order.id;

    insert into public.discount_redemptions (
      discount_code_id, campaign_id, order_id, user_id, subtotal_minor, discount_minor
    ) values (v_code.id, v_campaign.id, v_order.id, p_user_id, v_order.subtotal_minor, v_discount);

    update public.order_status_history set note = concat_ws(' · ', note, 'Discount ', v_code.code, ' applied')
    where id = (select max(id) from public.order_status_history where order_id = v_order.id);

    v_result := v_result || jsonb_build_object(
      'discount_code', v_code.code,
      'discount_minor', v_discount,
      'shipping_minor', v_shipping,
      'shipping_discount_minor', v_shipping_discount,
      'total_minor', v_total,
      'cod_balance_due_minor', case when v_order.payment_method = 'cod' then v_total - v_order.cod_deposit_minor else 0 end
    );
    select * into v_order from public.orders where id = v_order.id;
  end if;

  if v_shown > 0 and v_order.payment_method <> 'cod' then
    -- The discount is worked out on the products after any code, and never changes the delivery price.
    v_offer := private.pay_full_discount(v_order.subtotal_minor - v_order.discount_minor, interval '30 minutes');
    -- Never more than the shop offers, and never less than the customer was shown.
    if v_shown > v_offer then raise exception 'PAY_FULL_OFFER_CHANGED' using errcode = 'P0001'; end if;

    update public.orders set
      discount_minor = discount_minor + v_shown,
      pay_full_discount_minor = v_shown,
      total_minor = total_minor - v_shown,
      updated_at = now()
    where id = v_order.id
    returning * into v_order;

    update public.payment_proofs set amount_minor = v_order.total_minor where order_id = v_order.id;

    v_result := v_result || jsonb_build_object(
      'discount_minor', v_order.discount_minor,
      'pay_full_discount_minor', v_order.pay_full_discount_minor,
      'total_minor', v_order.total_minor
    );
  end if;

  return v_result;
end;
$$;

revoke execute on function public.create_promotional_order(text, text, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_promotional_order(text, text, uuid, jsonb, text) to service_role;
