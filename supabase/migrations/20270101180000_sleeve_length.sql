-- Half sleeve or full sleeve: a third option beside colour and size.
-- Each length is its own variant, so stock, making to order and returns stay apart.

create function private.variant_sleeve(p_variant_id bigint)
returns text language sql stable security definer set search_path = '' as $$
  select ov.code from public.product_variant_values pv
  join public.product_option_values ov on ov.id = pv.option_value_id
  join public.product_options o on o.id = ov.option_id
  where pv.variant_id = p_variant_id and o.code = 'sleeve'
  limit 1
$$;

create function private.sleeve_name(p_sleeve text, p_locale text)
returns text language sql immutable set search_path = '' as $$
  select case p_sleeve
    when 'short' then case when p_locale = 'ar' then 'نص كم' else 'Half sleeve' end
    when 'long' then case when p_locale = 'ar' then 'كم كامل' else 'Full sleeve' end
  end
$$;

-- The lengths a product sells now; empty when it has no sleeve choice.
create function private.product_sleeves(p_product_id bigint)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct s.code) filter (where s.code is not null), '{}')
  from public.product_variants v
  cross join lateral (select private.variant_sleeve(v.id) as code) s
  where v.product_id = p_product_id and v.is_active
$$;

-- Makes the product's variants match the lengths it sells. A variant from before
-- this option existed takes the first length asked for, keeping its stock.
create function private.sync_sleeves(p_product_id bigint, p_sleeves text[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_option_id bigint;
  v_wanted text[];
  v_combo record;
  v_length text;
  v_value_id bigint;
  v_variant_id bigint;
  v_kept bigint[];
  v_all bigint[] := '{}';
  v_sku text;
begin
  select coalesce(array_agg(code order by code desc), '{}') into v_wanted
  from (select distinct unnest(p_sleeves) as code) w;
  if not v_wanted <@ array['short', 'long'] then raise exception 'Invalid sleeve length'; end if;

  select id into v_option_id from public.product_options where product_id = p_product_id and code = 'sleeve';
  if v_option_id is null then
    if cardinality(v_wanted) = 0 then return; end if;
    insert into public.product_options (product_id, code, name_en, name_ar, position)
    values (p_product_id, 'sleeve', 'Sleeve', 'الكم', 30)
    returning id into v_option_id;
  end if;
  insert into public.product_option_values (option_id, code, label_en, label_ar, position)
  select v_option_id, c.code, private.sleeve_name(c.code, 'en'), private.sleeve_name(c.code, 'ar'), c.position
  from (values ('short', 1), ('long', 2)) as c (code, position)
  on conflict (option_id, code) do nothing;

  -- One row for each colour and size on sale, with every variant that stands for it.
  for v_combo in
    with piece as (
      select v.id, v.is_active, v.sku,
        array_agg(pv.option_value_id order by o.code) filter (where o.code <> 'sleeve') as rest
      from public.product_variants v
      join public.product_variant_values pv on pv.variant_id = v.id
      join public.product_option_values ov on ov.id = pv.option_value_id
      join public.product_options o on o.id = ov.option_id
      where v.product_id = p_product_id
      group by v.id
    )
    select rest, array_agg(id order by is_active desc, id) as ids,
      (array_agg(sku order by (private.variant_sleeve(id) = 'long') nulls first, id))[1] as sku
    from piece group by rest having bool_or(is_active)
  loop
    v_kept := '{}';
    if cardinality(v_wanted) = 0 then
      select x.id into v_variant_id from unnest(v_combo.ids) with ordinality as x (id, n)
      order by (private.variant_sleeve(x.id) = 'long') nulls first, x.n limit 1;
      delete from public.product_variant_values pv using public.product_option_values ov
      where pv.variant_id = v_variant_id and ov.id = pv.option_value_id and ov.option_id = v_option_id;
      v_kept := array[v_variant_id];
    else
      -- 'short' comes first, so an unmarked variant becomes the half sleeve when both are sold.
      foreach v_length in array v_wanted loop
        select id into v_value_id from public.product_option_values where option_id = v_option_id and code = v_length;
        select x.id into v_variant_id from unnest(v_combo.ids) with ordinality as x (id, n)
        where private.variant_sleeve(x.id) = v_length order by x.n limit 1;
        if v_variant_id is null then
          select x.id into v_variant_id from unnest(v_combo.ids) with ordinality as x (id, n)
          where private.variant_sleeve(x.id) is null and x.id <> all (v_kept) order by x.n limit 1;
          if v_variant_id is null then
            v_sku := v_combo.sku || '-' || upper(v_length);
            if exists (select 1 from public.product_variants where sku = v_sku) then
              v_sku := v_sku || '-' || v_value_id || '-' || v_combo.rest[1] || '-' || v_combo.rest[2];
            end if;
            insert into public.product_variants (product_id, sku, price_override_minor, cost_minor, weight_grams, is_active)
            select product_id, v_sku, price_override_minor, cost_minor, weight_grams, true
            from public.product_variants where id = v_combo.ids[1]
            returning id into v_variant_id;
            insert into public.product_variant_values (variant_id, option_value_id)
            select v_variant_id, unnest(v_combo.rest);
            insert into public.inventory (variant_id, on_hand, low_stock_threshold)
            values (v_variant_id, 0, 3) on conflict (variant_id) do nothing;
          end if;
          insert into public.product_variant_values (variant_id, option_value_id) values (v_variant_id, v_value_id);
        end if;
        v_kept := v_kept || v_variant_id;
      end loop;
    end if;
    v_all := v_all || v_kept;
    update public.product_variants set is_active = (id = any (v_kept))
    where id = any (v_combo.ids || v_kept) and is_active <> (id = any (v_kept));
  end loop;
  update public.products set updated_at = now() where id = p_product_id;
end;
$$;

revoke all on function private.variant_sleeve(bigint), private.sleeve_name(text, text),
  private.product_sleeves(bigint), private.sync_sleeves(bigint, text[]) from public, anon, authenticated;

-- Orders keep the length that was bought, like the colour and the size.
alter table public.order_items add column sleeve text check (sleeve in ('short', 'long'));

create function private.order_item_sleeve()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.sleeve := private.variant_sleeve(new.variant_id);
  return new;
end;
$$;
revoke all on function private.order_item_sleeve() from public, anon, authenticated;
create trigger order_items_sleeve before insert on public.order_items
for each row execute function private.order_item_sleeve();

-- Saving a product ---------------------------------------------------------------------
alter function public.admin_update_product(bigint, text, text, text, text, text, bigint, text, public.product_status, bigint, bigint, bigint, bigint, text, text, jsonb, text[], text, jsonb) set schema private;
alter function private.admin_update_product(bigint, text, text, text, text, text, bigint, text, public.product_status, bigint, bigint, bigint, bigint, text, text, jsonb, text[], text, jsonb) rename to update_product_base;
revoke all on function private.update_product_base(bigint, text, text, text, text, text, bigint, text, public.product_status, bigint, bigint, bigint, bigint, text, text, jsonb, text[], text, jsonb) from public, anon, authenticated;

-- The same save as before, then the sleeve lengths, in one transaction.
create function public.admin_update_product(
  p_product_id bigint,
  p_slug text,
  p_title_en text,
  p_title_ar text,
  p_description_en text,
  p_description_ar text,
  p_category_id bigint,
  p_gender text,
  p_status public.product_status,
  p_base_price_minor bigint,
  p_compare_at_price_minor bigint default null,
  p_cost_minor bigint default null,
  p_cod_deposit_minor bigint default null,
  p_material text default null,
  p_fit text default null,
  p_colours jsonb default '[]'::jsonb,
  p_sizes text[] default '{}'::text[],
  p_image_url text default null,
  p_images jsonb default null,
  p_sleeves text[] default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Read before saving: the save leaves one variant for each colour and size.
  v_sleeves text[] := coalesce(p_sleeves, private.product_sleeves(p_product_id));
  v_result boolean;
begin
  v_result := private.update_product_base(p_product_id, p_slug, p_title_en, p_title_ar, p_description_en, p_description_ar, p_category_id, p_gender, p_status, p_base_price_minor, p_compare_at_price_minor, p_cost_minor, p_cod_deposit_minor, p_material, p_fit, p_colours, p_sizes, p_image_url, p_images);
  perform private.sync_sleeves(p_product_id, v_sleeves);
  return v_result;
end;
$$;
revoke all on function public.admin_update_product(bigint, text, text, text, text, text, bigint, text, public.product_status, bigint, bigint, bigint, bigint, text, text, jsonb, text[], text, jsonb, text[]) from public, anon;
grant execute on function public.admin_update_product(bigint, text, text, text, text, text, bigint, text, public.product_status, bigint, bigint, bigint, bigint, text, text, jsonb, text[], text, jsonb, text[]) to authenticated;

alter function public.admin_create_product_with_colours(text, text, text, bigint, bigint, text, text[], integer, integer, public.product_status, text, text, bigint, bigint, text, text, jsonb, text, jsonb) set schema private;
alter function private.admin_create_product_with_colours(text, text, text, bigint, bigint, text, text[], integer, integer, public.product_status, text, text, bigint, bigint, text, text, jsonb, text, jsonb) rename to create_product_base;
revoke all on function private.create_product_base(text, text, text, bigint, bigint, text, text[], integer, integer, public.product_status, text, text, bigint, bigint, text, text, jsonb, text, jsonb) from public, anon, authenticated;

-- The same save as before, then the sleeve lengths, in one transaction.
create function public.admin_create_product_with_colours(
  p_slug text,
  p_title_en text,
  p_title_ar text,
  p_base_price_minor bigint,
  p_category_id bigint,
  p_gender text,
  p_sizes text[],
  p_stock integer,
  p_low_stock_threshold integer,
  p_status public.product_status,
  p_description_en text,
  p_description_ar text,
  p_compare_at_price_minor bigint,
  p_cost_minor bigint,
  p_material text,
  p_fit text,
  p_colours jsonb,
  p_image_url text default null,
  p_images jsonb default null,
  p_sleeves text[] default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result bigint;
begin
  v_result := private.create_product_base(p_slug, p_title_en, p_title_ar, p_base_price_minor, p_category_id, p_gender, p_sizes, p_stock, p_low_stock_threshold, p_status, p_description_en, p_description_ar, p_compare_at_price_minor, p_cost_minor, p_material, p_fit, p_colours, p_image_url, p_images);
  perform private.sync_sleeves(v_result, coalesce(p_sleeves, '{}'));
  -- "How many of each size" counts for each length the new product is sold in.
  update public.inventory i set on_hand = p_stock
  from public.product_variants v
  where v.id = i.variant_id and v.product_id = v_result and v.is_active;
  return v_result;
end;
$$;
revoke all on function public.admin_create_product_with_colours(text, text, text, bigint, bigint, text, text[], integer, integer, public.product_status, text, text, bigint, bigint, text, text, jsonb, text, jsonb, text[]) from public, anon;
grant execute on function public.admin_create_product_with_colours(text, text, text, bigint, bigint, text, text[], integer, integer, public.product_status, text, text, bigint, bigint, text, text, jsonb, text, jsonb, text[]) to authenticated;

-- The workshop lists say which length to make ----------------------------------------
create or replace view private.waiting_to_make as
select 'order'::text as source, o.id::text as ref, i.id as line_id, i.variant_id,
  o.order_number as number, o.customer_name, i.quantity - i.allocated as quantity, o.created_at as since,
  concat_ws(' · ', i.title_ar, i.colour_ar, i.size, private.sleeve_name(i.sleeve, 'ar')) as label_ar,
  concat_ws(' · ', i.title_en, i.colour_en, i.size, private.sleeve_name(i.sleeve, 'en')) as label_en
from public.order_items i
join public.orders o on o.id = i.order_id
where o.status::text in ('confirmed','processing','ready_to_ship') and i.variant_id is not null and i.quantity > i.allocated
union all
select 'sale', s.id::text, i.id, i.variant_id, null, s.customer_name, i.quantity - i.allocated, s.created_at,
  i.label_ar, i.label_en
from public.money_sale_items i
join public.money_sales s on s.id = i.sale_id
where s.status = 'pending' and i.variant_id is not null and i.quantity > i.allocated;

create or replace function private.order_came_back_pieces(p_order_id uuid, p_delivered boolean)
returns void language sql security definer set search_path = '' as $$
  insert into public.returned_pieces (source, order_id, variant_id, label_ar, label_en, quantity, was_delivered)
  select 'order', i.order_id, i.variant_id,
    concat_ws(' · ', i.title_ar, i.colour_ar, i.size, private.sleeve_name(i.sleeve, 'ar')),
    concat_ws(' · ', i.title_en, i.colour_en, i.size, private.sleeve_name(i.sleeve, 'en')),
    i.quantity, p_delivered
  from public.order_items i
  where i.order_id = p_order_id
    and not exists (select 1 from public.returned_pieces r where r.order_id = p_order_id and r.source = 'order')
  order by i.id
$$;

-- The saved bag and the bag reminder know the length --------------------------------
create or replace function public.sync_customer_cart_and_wishlist(
  p_cart jsonb default '[]'::jsonb,
  p_wishlist bigint[] default array[]::bigint[]
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_cart_result jsonb;
  v_wishlist_result jsonb;
  v_item record;
  v_product_id bigint;
begin
  v_user_id := (select auth.uid());
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  -- 1. Ingest guest cart items (idempotent: greatest of existing and incoming, capped at 10)
  if p_cart is not null and jsonb_array_length(p_cart) > 0 then
    for v_item in
      select
        coalesce((elem->>'variant_id')::bigint, 0) as variant_id,
        coalesce((elem->>'quantity')::int, 0) as quantity
      from jsonb_array_elements(p_cart) as elem
    loop
      if v_item.variant_id > 0 and v_item.quantity > 0 then
        insert into public.cart_items (user_id, variant_id, quantity)
        values (v_user_id, v_item.variant_id, least(greatest(v_item.quantity, 1), 10))
        on conflict (user_id, variant_id)
        do update set
          quantity = least(greatest(greatest(public.cart_items.quantity, excluded.quantity), 1), 10),
          updated_at = timezone('utc'::text, now());
      end if;
    end loop;
  end if;

  -- 2. Ingest guest wishlist items (idempotent: on conflict do nothing)
  if p_wishlist is not null and array_length(p_wishlist, 1) > 0 then
    foreach v_product_id in array p_wishlist
    loop
      if v_product_id > 0 then
        insert into public.wishlist_items (user_id, product_id)
        values (v_user_id, v_product_id)
        on conflict (user_id, product_id) do nothing;
      end if;
    end loop;
  end if;

  -- 3. Return aggregated cart lines with variant + option details
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', ci.id,
      'variant_id', ci.variant_id,
      'product_id', p.id::text,
      'slug', p.slug,
      'quantity', ci.quantity,
      'price_minor', coalesce(pv.price_override_minor, p.base_price_minor),
      'cod_deposit_minor', p.cod_deposit_minor,
      'title_en', coalesce(en.title, p.slug),
      'title_ar', coalesce(ar.title, en.title, p.slug),
      'colour_code', (
        select pov.code
        from public.product_variant_values pvv
        join public.product_option_values pov on pov.id = pvv.option_value_id
        join public.product_options po on po.id = pov.option_id
        where pvv.variant_id = pv.id and po.code = 'color'
        limit 1
      ),
      'colour_en', (
        select pov.label_en
        from public.product_variant_values pvv
        join public.product_option_values pov on pov.id = pvv.option_value_id
        join public.product_options po on po.id = pov.option_id
        where pvv.variant_id = pv.id and po.code = 'color'
        limit 1
      ),
      'colour_ar', (
        select pov.label_ar
        from public.product_variant_values pvv
        join public.product_option_values pov on pov.id = pvv.option_value_id
        join public.product_options po on po.id = pov.option_id
        where pvv.variant_id = pv.id and po.code = 'color'
        limit 1
      ),
      'swatch', coalesce((
        select pov.swatch_hex
        from public.product_variant_values pvv
        join public.product_option_values pov on pov.id = pvv.option_value_id
        join public.product_options po on po.id = pov.option_id
        where pvv.variant_id = pv.id and po.code = 'color'
        limit 1
      ), '#171717'),
      'size', (
        select pov.label_en
        from public.product_variant_values pvv
        join public.product_option_values pov on pov.id = pvv.option_value_id
        join public.product_options po on po.id = pov.option_id
        where pvv.variant_id = pv.id and po.code = 'size'
        limit 1
      ),
      'sleeve', (
        select pov.code
        from public.product_variant_values pvv
        join public.product_option_values pov on pov.id = pvv.option_value_id
        join public.product_options po on po.id = pov.option_id
        where pvv.variant_id = pv.id and po.code = 'sleeve'
        limit 1
      ),
      'image_url', (
        select pi.storage_path
        from public.product_images pi
        where pi.product_id = p.id
        order by pi.position, pi.id
        limit 1
      ),
      'available_stock', coalesce((
        select inv.on_hand - inv.reserved
        from public.inventory inv
        where inv.variant_id = pv.id
      ), 0)
    )
    order by ci.created_at asc
  ), '[]'::jsonb)
  into v_cart_result
  from public.cart_items ci
  join public.product_variants pv on pv.id = ci.variant_id
  join public.products p on p.id = pv.product_id
  left join public.product_translations en on en.product_id = p.id and en.locale = 'en'
  left join public.product_translations ar on ar.product_id = p.id and ar.locale = 'ar'
  where ci.user_id = v_user_id and pv.is_active and p.status = 'active';

  select coalesce(jsonb_agg(wi.product_id::text), '[]'::jsonb)
  into v_wishlist_result
  from public.wishlist_items wi
  join public.products p on p.id = wi.product_id
  where wi.user_id = v_user_id and p.status = 'active';

  return jsonb_build_object(
    'cart', v_cart_result,
    'wishlist', v_wishlist_result
  );
end;
$$;

create or replace function public.find_abandoned_cart_candidates(
  p_stage text,
  p_delay_hours integer,
  p_limit integer default 20
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_threshold timestamptz := now() - (p_delay_hours || ' hours')::interval;
  v_result jsonb;
begin
  if p_stage not in ('first_reminder', 'second_reminder', 'discount_offer') then
    raise exception 'INVALID_RECOVERY_STAGE' using errcode = '22023';
  end if;

  with user_carts as (
    select
      ci.user_id,
      max(ci.updated_at) as last_cart_activity,
      count(ci.id) as cart_item_count
    from public.cart_items ci
    group by ci.user_id
    having max(ci.updated_at) <= v_threshold
  ),
  eligible_users as (
    select
      uc.user_id,
      uc.last_cart_activity,
      uc.cart_item_count,
      p.email,
      p.full_name,
      p.preferred_locale
    from user_carts uc
    join public.profiles p on p.id = uc.user_id
    where p.email is not null
      and length(trim(p.email)) >= 3
      and not p.cart_recovery_opt_out
      -- No order placed since the last cart update
      and not exists (
        select 1 from public.orders o
        where o.user_id = uc.user_id
          and o.created_at >= uc.last_cart_activity
      )
      -- No notification for this stage since the last cart update
      and not exists (
        select 1 from public.abandoned_cart_notifications acn
        where acn.user_id = uc.user_id
          and acn.stage = p_stage
          and acn.created_at >= uc.last_cart_activity
      )
      -- Stage progression constraints:
      and (
        p_stage = 'first_reminder'
        or (
          p_stage = 'second_reminder'
          and exists (
            select 1 from public.abandoned_cart_notifications acn1
            where acn1.user_id = uc.user_id
              and acn1.stage = 'first_reminder'
              and acn1.created_at >= uc.last_cart_activity
          )
        )
        or (
          p_stage = 'discount_offer'
          and exists (
            select 1 from public.abandoned_cart_notifications acn2
            where acn2.user_id = uc.user_id
              and acn2.stage = 'second_reminder'
              and acn2.created_at >= uc.last_cart_activity
          )
        )
      )
    order by uc.last_cart_activity asc
    limit p_limit
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'user_id', eu.user_id::text,
      'email', eu.email,
      'full_name', eu.full_name,
      'locale', coalesce(eu.preferred_locale, 'en'),
      'last_cart_activity_at', eu.last_cart_activity,
      'cart_item_count', eu.cart_item_count,
      'cart_value_minor', (
        select coalesce(sum(ci.quantity * coalesce(pv.price_override_minor, p.base_price_minor)), 0)
        from public.cart_items ci
        join public.product_variants pv on pv.id = ci.variant_id
        join public.products p on p.id = pv.product_id
        where ci.user_id = eu.user_id and pv.is_active and p.status = 'active'
      ),
      'items', (
        select coalesce(jsonb_agg(
          jsonb_build_object(
            'variant_id', pv.id::text,
            'product_id', p.id::text,
            'slug', p.slug,
            'title_en', coalesce(en.title, p.slug),
            'title_ar', coalesce(ar.title, en.title, p.slug),
            'colour_en', (
              select pov.label_en
              from public.product_variant_values pvv
              join public.product_option_values pov on pov.id = pvv.option_value_id
              join public.product_options po on po.id = pov.option_id
              where pvv.variant_id = pv.id and po.code = 'color'
              limit 1
            ),
            'colour_ar', (
              select pov.label_ar
              from public.product_variant_values pvv
              join public.product_option_values pov on pov.id = pvv.option_value_id
              join public.product_options po on po.id = pov.option_id
              where pvv.variant_id = pv.id and po.code = 'color'
              limit 1
            ),
            'size', (
              select pov.label_en
              from public.product_variant_values pvv
              join public.product_option_values pov on pov.id = pvv.option_value_id
              join public.product_options po on po.id = pov.option_id
              where pvv.variant_id = pv.id and po.code = 'size'
              limit 1
            ),
            'sleeve', (
              select pov.code
              from public.product_variant_values pvv
              join public.product_option_values pov on pov.id = pvv.option_value_id
              join public.product_options po on po.id = pov.option_id
              where pvv.variant_id = pv.id and po.code = 'sleeve'
              limit 1
            ),
            'image_url', (
              select pi.storage_path
              from public.product_images pi
              where pi.product_id = p.id
              order by pi.position, pi.id
              limit 1
            ),
            'quantity', ci.quantity,
            'price_minor', coalesce(pv.price_override_minor, p.base_price_minor),
            'line_total_minor', ci.quantity * coalesce(pv.price_override_minor, p.base_price_minor)
          )
          order by ci.created_at asc
        ), '[]'::jsonb)
        from public.cart_items ci
        join public.product_variants pv on pv.id = ci.variant_id
        join public.products p on p.id = pv.product_id
        left join public.product_translations en on en.product_id = p.id and en.locale = 'en'
        left join public.product_translations ar on ar.product_id = p.id and ar.locale = 'ar'
        where ci.user_id = eu.user_id and pv.is_active and p.status = 'active'
      )
    )
  ), '[]'::jsonb)
  into v_result
  from eligible_users eu;

  return v_result;
end;
$$;

-- The scrub sets on sale are offered in both lengths. Other products choose in the admin.
select private.sync_sleeves(p.id, array['short', 'long'])
from public.products p
where p.status <> 'archived' and exists (
  select 1 from public.product_translations t where t.product_id = p.id
    and ((t.locale = 'en' and t.title ~* '\yset\y') or (t.locale = 'ar' and t.title ~ '(^| )طقم( |$)'))
);
