-- Size guide: store measurements of the garment itself, as the shop publishes them,
-- instead of made-up body ranges. The old range columns stay, but are no longer filled.
alter table public.size_chart_entries
  add column if not exists shoulder_cm numeric check (shoulder_cm > 0),
  add column if not exists chest_cm numeric check (chest_cm > 0),
  add column if not exists waist_cm numeric check (waist_cm > 0),
  add column if not exists hip_cm numeric check (hip_cm > 0),
  add column if not exists thigh_cm numeric check (thigh_cm > 0),
  add column if not exists sleeve_cm numeric check (sleeve_cm > 0),
  add column if not exists pants_length_cm numeric check (pants_length_cm > 0),
  add column if not exists weight_min_kg numeric check (weight_min_kg > 0),
  add column if not exists weight_max_kg numeric check (weight_max_kg > 0),
  add column if not exists is_estimated boolean not null default false,
  add column if not exists weight_estimated boolean not null default false;

alter table public.size_chart_entries
  alter column chest_min_cm drop not null,
  alter column chest_max_cm drop not null,
  alter column waist_min_cm drop not null,
  alter column waist_max_cm drop not null,
  alter column hip_min_cm drop not null,
  alter column hip_max_cm drop not null;

-- Women's and men's charts. S to 2XL are published; XS and 3XL are calculated from them.
-- Women's weights come from the product descriptions; men's weights are estimates.
create temporary table size_seed (
  category text, size text, sort_order integer, shoulder_cm numeric, chest_cm numeric,
  waist_cm numeric, thigh_cm numeric, garment_length_cm numeric, pants_length_cm numeric,
  weight_min_kg numeric, weight_max_kg numeric, is_estimated boolean, weight_estimated boolean
) on commit drop;

insert into size_seed values
  ('women', 'XS',  1, 38, 95, 72, 49, 73, 103, null, 44, true, true),
  ('women', 'S',   2, 40, 100, 78, 54, 73, 103, 45, 53, false, false),
  ('women', 'M',   3, 42, 104, 82, 56, 73, 103, 54, 61, false, false),
  ('women', 'L',   4, 44, 112, 86, 62, 73, 103, 62, 70, false, false),
  ('women', 'XL',  5, 46, 118, 90, 70, 74, 103, 71, 80, false, false),
  ('women', '2XL', 6, 48, 122, 101, 74, 74, 103, 81, 90, false, false),
  ('women', '3XL', 7, 50, 128, 107, 79, 74, 103, 91, 100, true, false),
  ('men', 'XS',  1, 40, 102, 72, 48, 73, 103, null, 54, true, true),
  ('men', 'S',   2, 42, 106, 78, 53, 73, 103, 55, 65, false, true),
  ('men', 'M',   3, 44, 110, 82, 56, 73, 103, 66, 75, false, true),
  ('men', 'L',   4, 46, 114, 86, 60, 73, 103, 76, 85, false, true),
  ('men', 'XL',  5, 48, 118, 90, 68, 74, 103, 86, 95, false, true),
  ('men', '2XL', 6, 50, 122, 101, 72, 74, 103, 96, 107, false, true),
  ('men', '3XL', 7, 52, 126, 107, 77, 74, 103, 108, 120, true, true);

update public.size_chart_entries as entry set
  sort_order = seed.sort_order, shoulder_cm = seed.shoulder_cm, chest_cm = seed.chest_cm,
  waist_cm = seed.waist_cm, thigh_cm = seed.thigh_cm, garment_length_cm = seed.garment_length_cm,
  pants_length_cm = seed.pants_length_cm, weight_min_kg = seed.weight_min_kg,
  weight_max_kg = seed.weight_max_kg, is_estimated = seed.is_estimated,
  weight_estimated = seed.weight_estimated, note_en = null, note_ar = null, updated_at = now()
from size_seed as seed
where entry.product_id is null and entry.category = seed.category and entry.size = seed.size;

insert into public.size_chart_entries (
  category, size, sort_order, shoulder_cm, chest_cm, waist_cm, thigh_cm, garment_length_cm,
  pants_length_cm, weight_min_kg, weight_max_kg, is_estimated, weight_estimated
)
select seed.* from size_seed as seed
where not exists (
  select 1 from public.size_chart_entries as entry
  where entry.product_id is null and entry.category = seed.category and entry.size = seed.size
);

-- The lab coat has its own published chart.
insert into public.size_chart_entries (
  product_id, category, size, sort_order, chest_cm, waist_cm, hip_cm, sleeve_cm
)
select product.id, 'unisex', coat.size, coat.sort_order, coat.chest, coat.waist, coat.hip, coat.sleeve
from public.products as product
cross join (values
  ('S',   1, 100, 66, 100, 59),
  ('M',   2, 104, 76, 104, 60),
  ('L',   3, 112, 82, 112, 60),
  ('XL',  4, 118, 90, 118, 62),
  ('2XL', 5, 122, 98, 122, 63)
) as coat (size, sort_order, chest, waist, hip, sleeve)
where product.slug = 'labcoat-scrubvibe-egy'
  and not exists (
    select 1 from public.size_chart_entries as entry
    where entry.product_id = product.id and entry.size = coat.size
  );
