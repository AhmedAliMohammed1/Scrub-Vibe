-- A banner can carry a second photo for phones. Empty means phones show a crop of image_path.
alter table public.cms_banners add column if not exists mobile_image_path text;
