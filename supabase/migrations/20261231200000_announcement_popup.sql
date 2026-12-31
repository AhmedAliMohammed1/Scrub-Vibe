-- An announcement can also open as a pop-up in the shop.
alter table public.cms_banners add column if not exists show_popup boolean not null default false;
