-- Haneehah commerce admin expansion
-- Review and apply only after validating the backup and preview environment.
begin;

alter table public.products add column if not exists cost_price numeric(12,2) not null default 0 check (cost_price >= 0);

create table if not exists public.customers (
 id uuid primary key default gen_random_uuid(),
 full_name text not null,
 phone text not null,
 email text,
 notes text,
 first_order_at timestamptz,
 last_order_at timestamptz,
 total_orders integer not null default 0 check (total_orders >= 0),
 lifetime_value numeric(14,2) not null default 0 check (lifetime_value >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique (phone)
);
alter table public.orders add column if not exists customer_id uuid references public.customers(id) on delete set null;
create index if not exists orders_customer_id_idx on public.orders(customer_id);
create index if not exists customers_phone_idx on public.customers(phone);
create index if not exists customers_last_order_idx on public.customers(last_order_at desc);

-- Backfill customers from existing orders without altering historical order snapshots.
insert into public.customers(full_name,phone,email,first_order_at,last_order_at,total_orders,lifetime_value)
select distinct on (regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g'))
       coalesce(nullif(trim(customer_name),''),'Customer'),
       regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g'),
       null,
       min(created_at) over (partition by regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g')),
       max(created_at) over (partition by regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g')),
       count(*) over (partition by regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g')),
       sum(total) over (partition by regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g'))
from public.orders
where length(regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g')) >= 7
order by regexp_replace(coalesce(customer_phone,''),'[^0-9]','','g'), created_at desc
on conflict(phone) do nothing;
update public.orders o set customer_id=c.id
from public.customers c
where o.customer_id is null
and regexp_replace(coalesce(o.customer_phone,''),'[^0-9]','','g')=c.phone;

create table if not exists public.discounts (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 description text,
 discount_type text not null check(discount_type in ('percentage','fixed')),
 value numeric(12,2) not null check(value > 0),
 code text unique,
 minimum_order numeric(12,2) not null default 0 check(minimum_order >= 0),
 usage_limit integer check(usage_limit is null or usage_limit > 0),
 usage_count integer not null default 0 check(usage_count >= 0),
 starts_at timestamptz,
 ends_at timestamptz,
 applies_to text not null default 'all' check(applies_to in ('all','category','product')),
 applies_to_ids text[] not null default '{}',
 is_active boolean not null default true,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 check(discount_type <> 'percentage' or value <= 100),
 check(ends_at is null or starts_at is null or ends_at > starts_at)
);
create table if not exists public.discount_redemptions (
 id uuid primary key default gen_random_uuid(),
 discount_id uuid not null references public.discounts(id),
 order_id uuid not null unique references public.orders(id) on delete cascade,
 customer_id uuid references public.customers(id) on delete set null,
 code text,
 discount_amount numeric(12,2) not null check(discount_amount >= 0),
 redeemed_at timestamptz not null default now()
);
create index if not exists discount_redemptions_discount_idx on public.discount_redemptions(discount_id);

create table if not exists public.suppliers (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 contact_name text,
 phone text,
 email text,
 address text,
 notes text,
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.purchase_orders (
 id uuid primary key default gen_random_uuid(),
 po_number text not null unique,
 supplier_id uuid not null references public.suppliers(id),
 status text not null default 'draft' check(status in ('draft','sent','partially_received','received','cancelled')),
 subtotal numeric(14,2) not null default 0 check(subtotal >= 0),
 notes text,
 ordered_at timestamptz,
 expected_at date,
 received_at timestamptz,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.purchase_order_items (
 id uuid primary key default gen_random_uuid(),
 purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
 product_id text not null references public.products(id),
 product_name text not null,
 quantity_ordered integer not null check(quantity_ordered > 0),
 quantity_received integer not null default 0 check(quantity_received >= 0 and quantity_received <= quantity_ordered),
 unit_cost numeric(12,2) not null check(unit_cost >= 0),
 line_total numeric(14,2) generated always as (quantity_ordered * unit_cost) stored
);
create index if not exists purchase_orders_supplier_idx on public.purchase_orders(supplier_id,created_at desc);
create index if not exists purchase_order_items_po_idx on public.purchase_order_items(purchase_order_id);

create table if not exists public.admin_notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid references auth.users(id) on delete cascade,
 event_type text not null,
 title text not null,
 message text not null,
 entity_type text,
 entity_id text,
 read_at timestamptz,
 created_at timestamptz not null default now()
);
create index if not exists admin_notifications_recipient_idx on public.admin_notifications(recipient_id,created_at desc);

create or replace function private.has_permission(required_permission text)
returns boolean language sql stable security definer set search_path=''
as $function$
 select exists (
  select 1 from public.staff_profiles sp
  where sp.user_id=(select auth.uid()) and sp.is_active=true
  and (sp.role='owner' or case sp.role
   when 'manager' then required_permission in ('dashboard.read','orders.read','orders.update','payments.read','payments.record','payments.verify','delivery.update','products.read','products.manage','inventory.read','inventory.manage','customers.read','customers.manage','marketing.manage','suppliers.read','suppliers.manage','purchasing.read','purchasing.manage','storefront.manage','reviews.manage','reports.read','activity.read','notifications.read')
   when 'orders_staff' then required_permission in ('dashboard.read','orders.read','orders.update','payments.read','payments.record','delivery.update','products.read','customers.read','notifications.read')
   when 'inventory_staff' then required_permission in ('dashboard.read','products.read','inventory.read','inventory.manage','suppliers.read','suppliers.manage','purchasing.read','purchasing.manage','notifications.read')
   when 'content_staff' then required_permission in ('dashboard.read','products.read','storefront.manage','reviews.manage')
   when 'finance_staff' then required_permission in ('dashboard.read','orders.read','payments.read','payments.verify','reports.read','purchasing.read','notifications.read')
   else false end)
 );
$function$;

alter table public.customers enable row level security;
alter table public.discounts enable row level security;
alter table public.discount_redemptions enable row level security;
alter table public.suppliers enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.admin_notifications enable row level security;

drop policy if exists customers_read on public.customers;
create policy customers_read on public.customers for select to authenticated using(private.has_permission('customers.read'));
drop policy if exists customers_manage on public.customers;
create policy customers_manage on public.customers for all to authenticated using(private.has_permission('customers.manage')) with check(private.has_permission('customers.manage'));

drop policy if exists discounts_read on public.discounts;
create policy discounts_read on public.discounts for select to authenticated using(private.has_permission('marketing.manage'));
drop policy if exists discounts_manage on public.discounts;
create policy discounts_manage on public.discounts for all to authenticated using(private.has_permission('marketing.manage')) with check(private.has_permission('marketing.manage'));
drop policy if exists redemptions_read on public.discount_redemptions;
create policy redemptions_read on public.discount_redemptions for select to authenticated using(private.has_permission('marketing.manage') or private.has_permission('reports.read'));

drop policy if exists suppliers_read on public.suppliers;
create policy suppliers_read on public.suppliers for select to authenticated using(private.has_permission('suppliers.read'));
drop policy if exists suppliers_manage on public.suppliers;
create policy suppliers_manage on public.suppliers for all to authenticated using(private.has_permission('suppliers.manage')) with check(private.has_permission('suppliers.manage'));

drop policy if exists purchase_orders_read on public.purchase_orders;
create policy purchase_orders_read on public.purchase_orders for select to authenticated using(private.has_permission('purchasing.read'));
drop policy if exists purchase_orders_manage on public.purchase_orders;
create policy purchase_orders_manage on public.purchase_orders for all to authenticated using(private.has_permission('purchasing.manage')) with check(private.has_permission('purchasing.manage'));
drop policy if exists purchase_order_items_read on public.purchase_order_items;
create policy purchase_order_items_read on public.purchase_order_items for select to authenticated using(private.has_permission('purchasing.read'));
drop policy if exists purchase_order_items_manage on public.purchase_order_items;
create policy purchase_order_items_manage on public.purchase_order_items for all to authenticated using(private.has_permission('purchasing.manage')) with check(private.has_permission('purchasing.manage'));

drop policy if exists notifications_read on public.admin_notifications;
create policy notifications_read on public.admin_notifications for select to authenticated using(recipient_id=auth.uid() or (recipient_id is null and private.has_permission('notifications.read')));
drop policy if exists notifications_update on public.admin_notifications;
create policy notifications_update on public.admin_notifications for update to authenticated using(recipient_id=auth.uid()) with check(recipient_id=auth.uid());

commit;
