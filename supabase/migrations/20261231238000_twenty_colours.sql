-- Products brought over from the old store have up to 14 colours; the limit was 12.
-- The product functions are long, so only the limit is rewritten in their current definitions.
do $$
declare
  v_function regprocedure;
  v_changed integer := 0;
begin
  for v_function in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('admin_create_product_with_colours', 'admin_update_product')
      and p.prosrc like '%jsonb_array_length(p_colours) not between 1 and 12%'
  loop
    execute replace(
      pg_get_functiondef(v_function),
      'jsonb_array_length(p_colours) not between 1 and 12',
      'jsonb_array_length(p_colours) not between 1 and 20'
    );
    v_changed := v_changed + 1;
  end loop;
  raise notice 'Colour limit raised in % function(s).', v_changed;
end
$$;
