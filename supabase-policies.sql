-- LEGACY INITIAL BOOTSTRAP ONLY.
-- Do not rerun this file against the current production project after the Haneehah
-- admin RBAC migrations. The live role-aware policies and functions are documented
-- in supabase/README.md; use reviewed versioned migrations for future changes.
-- This file retains the original single-owner bootstrap for historical reference.

create table if not exists public.homepage_images (
    image_key text primary key,
    image_url text not null,
    updated_at timestamptz default now()
);

create table if not exists public.orders (
    id uuid primary key default gen_random_uuid(),
    order_number text unique not null,
    customer_name text not null,
    customer_phone text not null,
    delivery_address text not null,
    items jsonb not null default '[]'::jsonb,
    total numeric(12,2) not null default 0,
    status text not null default 'pending_whatsapp' check (status in ('pending_whatsapp', 'confirmed', 'processing', 'completed', 'cancelled')),
    stock_deducted boolean not null default false,
    stock_restocked_at timestamptz,
    created_at timestamptz not null default now()
);

alter table public.orders
add column if not exists stock_deducted boolean not null default false;

alter table public.orders
add column if not exists stock_restocked_at timestamptz;

create table if not exists public.reviews (
    id uuid primary key default gen_random_uuid(),
    product_id text,
    customer_name text not null,
    rating integer not null check (rating between 1 and 5),
    comment text not null,
    approved boolean not null default false,
    created_at timestamptz not null default now()
);

create table if not exists public.commerce_pages (
    slug text primary key,
    title text not null,
    content text not null,
    updated_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.homepage_images enable row level security;
alter table public.orders enable row level security;
alter table public.reviews enable row level security;
alter table public.commerce_pages enable row level security;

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

drop policy if exists "Public can read approved reviews" on public.reviews;
create policy "Public can read approved reviews"
on public.reviews for select to anon, authenticated
using (approved = true);

drop policy if exists "Customers can submit reviews" on public.reviews;
create policy "Customers can submit reviews"
on public.reviews for insert to anon, authenticated
with check (approved = false);

drop policy if exists "Public can read commerce pages" on public.commerce_pages;
create policy "Public can read commerce pages"
on public.commerce_pages for select to anon, authenticated
using (true);

-- Customers must submit through create_order_and_deduct_inventory().
-- Direct inserts are revoked so every new order also updates stock atomically.
drop policy if exists "Customers can submit orders" on public.orders;
revoke insert on table public.orders from anon, authenticated;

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

create index if not exists idx_orders_created_at
on public.orders (created_at desc);

create index if not exists idx_reviews_product_approved
on public.reviews (product_id, approved, created_at desc);

insert into public.commerce_pages (slug, title, content)
values
    ('privacy', 'Privacy Policy', 'Add your privacy policy, including how customer details and WhatsApp enquiries are handled.'),
    ('returns', 'Returns & Refunds', 'Add your return, exchange, and refund terms.'),
    ('terms', 'Terms & Conditions', 'Add your store terms, ordering process, delivery terms, and business rules.')
on conflict (slug) do nothing;

-- Owner policies for orders, reviews, and commerce pages
drop policy if exists "Owner can read orders" on public.orders;
create policy "Owner can read orders"
on public.orders for select to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

drop policy if exists "Owner can update orders" on public.orders;
create policy "Owner can update orders"
on public.orders for update to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid)
with check ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

drop policy if exists "Owner can read reviews" on public.reviews;
create policy "Owner can read reviews"
on public.reviews for select to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

drop policy if exists "Owner can manage reviews" on public.reviews;
create policy "Owner can manage reviews"
on public.reviews for update to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid)
with check ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

drop policy if exists "Owner can delete reviews" on public.reviews;
create policy "Owner can delete reviews"
on public.reviews for delete to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

drop policy if exists "Owner can manage commerce pages" on public.commerce_pages;
create policy "Owner can manage commerce pages"
on public.commerce_pages for all to authenticated
using ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid)
with check ((select auth.uid()) = '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid);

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
