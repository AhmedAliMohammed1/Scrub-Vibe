-- Reviews that staff post on the home page: any mix of words, one photo and one video.
create table public.store_reviews (
  id bigint generated always as identity primary key,
  reviewer_name text not null default '' check (char_length(reviewer_name) <= 80),
  body text check (body is null or char_length(body) between 1 and 1000),
  rating smallint check (rating is null or rating between 1 and 5),
  image_path text check (image_path is null or image_path ~ '^[0-9a-f-]{36}\.(jpg|png|webp|avif)$'),
  video_path text check (video_path is null or video_path ~ '^[0-9a-f-]{36}\.(mp4|webm|mov)$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (body is not null or image_path is not null or video_path is not null)
);
create index store_reviews_active_idx on public.store_reviews (created_at desc) where is_active;

alter table public.store_reviews enable row level security;
revoke all on public.store_reviews from public, anon, authenticated;
grant select on public.store_reviews to anon, authenticated;
grant insert, update, delete on public.store_reviews to authenticated;

create policy store_reviews_public_select on public.store_reviews for select to anon
using (is_active);
create policy store_reviews_authenticated_select on public.store_reviews for select to authenticated
using (is_active or (select private.has_any_role(array['content_editor','product_manager','admin','super_admin']::public.app_role[])));
create policy store_reviews_staff_insert on public.store_reviews for insert to authenticated
with check ((select private.has_any_role(array['content_editor','product_manager','admin','super_admin']::public.app_role[])));
create policy store_reviews_staff_update on public.store_reviews for update to authenticated
using ((select private.has_any_role(array['content_editor','product_manager','admin','super_admin']::public.app_role[])))
with check ((select private.has_any_role(array['content_editor','product_manager','admin','super_admin']::public.app_role[])));
create policy store_reviews_staff_delete on public.store_reviews for delete to authenticated
using ((select private.has_any_role(array['content_editor','product_manager','admin','super_admin']::public.app_role[])));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'review-media', 'review-media', true, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Anyone can open a file by its address; only staff can list, add or remove files.
create policy review_media_staff_select on storage.objects for select to authenticated
using (bucket_id = 'review-media' and (select private.has_any_role(array['content_editor','product_manager','admin','super_admin']::public.app_role[])));
create policy review_media_staff_insert on storage.objects for insert to authenticated
with check (bucket_id = 'review-media' and (select private.has_any_role(array['content_editor','product_manager','admin','super_admin']::public.app_role[])));
create policy review_media_staff_delete on storage.objects for delete to authenticated
using (bucket_id = 'review-media' and (select private.has_any_role(array['content_editor','product_manager','admin','super_admin']::public.app_role[])));
