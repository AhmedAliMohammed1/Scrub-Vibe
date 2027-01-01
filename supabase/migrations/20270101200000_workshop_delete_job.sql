-- A kind of work that was never used can be deleted. One with recorded work (even
-- cancelled) can only be switched off, so past work keeps its name and pay.

-- The price screen needs to know which is which.
create or replace function public.workshop_prices()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.money_guard();
  return jsonb_build_object(
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'nameAr', j.name_ar, 'nameEn', j.name_en,
        'rate', j.rate_minor, 'active', j.is_active,
        'used', exists (select 1 from public.workshop_work x where x.job_id = j.id)) order by j.id), '[]'::jsonb)
      from public.workshop_jobs j),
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

create function public.workshop_delete_job(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.money_guard();
  -- The same lock as recording work, so none can be added while we look.
  perform pg_catalog.pg_advisory_xact_lock(746463003);
  if exists (select 1 from public.workshop_work where job_id = p_id) then
    raise exception 'JOB_IN_USE' using errcode = 'P0001';
  end if;
  -- Its special prices go with it.
  delete from public.workshop_jobs where id = p_id;
  if not found then raise exception 'JOB_NOT_FOUND' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.workshop_delete_job(bigint) from public, anon;
grant execute on function public.workshop_delete_job(bigint) to authenticated;
