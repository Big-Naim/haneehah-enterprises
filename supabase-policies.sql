-- Run this in the Supabase SQL Editor to set up tables, storage buckets, and RLS policies.

create table if not exists public.homepage_images (
    image_key text primary key,
    image_url text not null,
    updated_at timestamptz default now()
);

alter table public.products enable row level security;
alter table public.homepage_images enable row level security;

-- Public read policies for tables
drop policy if exists "Anyone can view products" on public.products;
drop policy if exists "Public can read products" on public.products;
create policy "Public can read products"
on public.products for select to anon, authenticated
using (true);

drop policy if exists "Anyone can view homepage images" on public.homepage_images;
drop policy if exists "Public can read homepage images" on public.homepage_images;
create policy "Public can read homepage images"
on public.homepage_images for select to anon, authenticated
using (true);

-- Add product columns if not present
alter table public.products
add column if not exists sizes text[] not null default '{}';

alter table public.products
add column if not exists images text[] not null default '{}';

alter table public.products
add column if not exists variants text[] not null default '{}';

alter table public.products
add column if not exists stock integer;

alter table public.products
add column if not exists variant_inventory jsonb not null default '[]'::jsonb;

do $$
begin
	if not exists (
		select 1 from pg_constraint
		where conname = 'products_variant_inventory_is_array'
			and conrelid = 'public.products'::regclass
	) then
		alter table public.products
		add constraint products_variant_inventory_is_array
		check (jsonb_typeof(variant_inventory) = 'array');
	end if;
end $$;

-- Products table indexes
create index if not exists idx_products_created_at
on public.products (created_at);

-- Owner policies for products table
-- Owner authorization is tied to the dedicated Supabase Auth user UUID.
drop policy if exists "Owner can insert products" on public.products;
create policy "Owner can insert products"
on public.products for insert to authenticated
with check ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

drop policy if exists "Owner can update products" on public.products;
create policy "Owner can update products"
on public.products for update to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid)
with check ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

drop policy if exists "Owner can delete products" on public.products;
create policy "Owner can delete products"
on public.products for delete to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

-- Owner policies for homepage_images table
-- Owner authorization is tied to the dedicated Supabase Auth user UUID.
drop policy if exists "Owner can insert homepage images" on public.homepage_images;
create policy "Owner can insert homepage images"
on public.homepage_images for insert to authenticated
with check ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

drop policy if exists "Owner can update homepage images" on public.homepage_images;
create policy "Owner can update homepage images"
on public.homepage_images for update to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid)
with check ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

drop policy if exists "Owner can delete homepage images" on public.homepage_images;
create policy "Owner can delete homepage images"
on public.homepage_images for delete to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

-- Ensure public storage buckets exist
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('homepage-images', 'homepage-images', true)
on conflict (id) do update set public = true;

-- Storage policies for product-images bucket
drop policy if exists "Customers can read product images" on storage.objects;
create policy "Customers can read product images"
on storage.objects for select
using (bucket_id = 'product-images');

drop policy if exists "Owner can upload product images" on storage.objects;
create policy "Owner can upload product images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'product-images'
  and (select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid
);

drop policy if exists "Owner can replace product images" on storage.objects;
create policy "Owner can replace product images"
on storage.objects for update to authenticated
using (
  bucket_id = 'product-images'
  and owner = (select auth.uid())
  and (select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid
)
with check (
  bucket_id = 'product-images'
  and owner = (select auth.uid())
  and (select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid
);

drop policy if exists "Owner can delete product images" on storage.objects;
create policy "Owner can delete product images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'product-images'
  and owner = (select auth.uid())
  and (select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid
);

-- Storage policies for homepage-images bucket
drop policy if exists "Customers can read homepage images" on storage.objects;
create policy "Customers can read homepage images"
on storage.objects for select
using (bucket_id = 'homepage-images');

drop policy if exists "Owner can upload homepage images" on storage.objects;
create policy "Owner can upload homepage images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'homepage-images'
  and (select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid
);

drop policy if exists "Owner can replace homepage images" on storage.objects;
create policy "Owner can replace homepage images"
on storage.objects for update to authenticated
using (
  bucket_id = 'homepage-images'
  and owner = (select auth.uid())
  and (select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid
)
with check (
  bucket_id = 'homepage-images'
  and owner = (select auth.uid())
  and (select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid
);

drop policy if exists "Owner can delete homepage images" on storage.objects;
create policy "Owner can delete homepage images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'homepage-images'
  and owner = (select auth.uid())
  and (select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid
);
