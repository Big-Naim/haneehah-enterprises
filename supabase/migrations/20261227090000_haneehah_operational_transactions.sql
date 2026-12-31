-- Haneehah operational transactions: atomic PO receiving, notifications and audit events.
-- Additive migration. Apply to a staging database first; do not run on production until verified.
begin;

alter table public.products
  add column if not exists low_stock_threshold integer not null default 3
  check (low_stock_threshold >= 0);

alter table public.orders
  add column if not exists discount_id uuid references public.discounts(id) on delete set null,
  add column if not exists discount_code text,
  add column if not exists discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  add column if not exists subtotal_before_discount numeric(14,2),
  add column if not exists estimated_cogs numeric(14,2);

alter table public.purchase_order_items
  add column if not exists received_cost_total numeric(14,2) not null default 0;

create or replace function public.receive_purchase_order(
  p_purchase_order_id uuid,
  p_receipts jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_po public.purchase_orders%rowtype;
  v_line public.purchase_order_items%rowtype;
  v_receipt jsonb;
  v_qty integer;
  v_old_stock integer;
  v_new_stock integer;
  v_old_cost numeric(12,2);
  v_new_cost numeric(12,2);
  v_received integer := 0;
  v_remaining integer;
begin
  if not private.has_permission('purchasing.manage') then
    raise exception 'You do not have permission to receive purchase orders.';
  end if;
  if p_receipts is null or jsonb_typeof(p_receipts) <> 'array'
     or jsonb_array_length(p_receipts) = 0 then
    raise exception 'Provide at least one purchase order line to receive.';
  end if;

  select * into v_po from public.purchase_orders
  where id = p_purchase_order_id for update;
  if not found then raise exception 'Purchase order not found.'; end if;
  if v_po.status in ('draft','cancelled','received') then
    raise exception 'This purchase order cannot be received in its current status.';
  end if;

  for v_receipt in select value from jsonb_array_elements(p_receipts)
  loop
    if coalesce(v_receipt->>'item_id','') = ''
       or coalesce(v_receipt->>'quantity','') !~ '^[1-9][0-9]*$' then
      raise exception 'Each receipt needs a valid item and positive quantity.';
    end if;
    v_qty := (v_receipt->>'quantity')::integer;

    select * into v_line from public.purchase_order_items
    where id = (v_receipt->>'item_id')::uuid
      and purchase_order_id = p_purchase_order_id
    for update;
    if not found then raise exception 'A purchase order line was not found.'; end if;
    if v_line.quantity_received + v_qty > v_line.quantity_ordered then
      raise exception 'Received quantity exceeds the quantity ordered for %.', v_line.product_name;
    end if;

    update public.products p
    set stock = coalesce(p.stock,0) + v_qty,
        cost_price = case
          when coalesce(p.stock,0) + v_qty = 0 then v_line.unit_cost
          when coalesce(p.cost_price,0) <= 0 then v_line.unit_cost
          else round(((coalesce(p.stock,0) * p.cost_price) + (v_qty * v_line.unit_cost))
                     / (coalesce(p.stock,0) + v_qty), 2)
        end,
        available = true
    where p.id = v_line.product_id
      and (p.variant_inventory is null or jsonb_array_length(p.variant_inventory) = 0);
    if not found then
      raise exception 'Product % uses variant-level stock or no longer exists. Receive it through the variant-specific workflow.', v_line.product_name;
    end if;

    update public.purchase_order_items
    set quantity_received = quantity_received + v_qty,
        received_cost_total = received_cost_total + (v_qty * v_line.unit_cost)
    where id = v_line.id;

    insert into public.inventory_movements(
      product_id,movement_type,quantity_change,reason,actor_id
    ) values (
      v_line.product_id,'restock',v_qty,
      'Received against ' || v_po.po_number,auth.uid()
    );
    v_received := v_received + v_qty;
  end loop;

  select coalesce(sum(quantity_ordered - quantity_received),0)
  into v_remaining from public.purchase_order_items
  where purchase_order_id = p_purchase_order_id;

  update public.purchase_orders
  set status = case when v_remaining = 0 then 'received' else 'partially_received' end,
      received_at = case when v_remaining = 0 then now() else received_at end,
      updated_at = now()
  where id = p_purchase_order_id;

  insert into public.activity_logs(actor_id,action,entity_type,entity_id,details)
  values(auth.uid(),'purchase_order.received','purchase_order',p_purchase_order_id::text,
    jsonb_build_object('po_number',v_po.po_number,'units_received',v_received,'remaining_units',v_remaining));

  return jsonb_build_object('purchase_order_id',p_purchase_order_id,
    'units_received',v_received,'remaining_units',v_remaining,
    'status',case when v_remaining=0 then 'received' else 'partially_received' end);
end;
$$;

revoke all on function public.receive_purchase_order(uuid,jsonb) from public, anon;
grant execute on function public.receive_purchase_order(uuid,jsonb) to authenticated;

create or replace function private.notify_store_staff(
  p_event text, p_title text, p_message text, p_entity text, p_entity_id text
) returns void
language plpgsql security definer set search_path=''
as $$
begin
  insert into public.admin_notifications(recipient_id,event_type,title,message,entity_type,entity_id)
  select sp.user_id,p_event,p_title,p_message,p_entity,p_entity_id
  from public.staff_profiles sp
  where sp.is_active = true;
end;
$$;

create or replace function private.notify_new_order()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  perform private.notify_store_staff('order.created','New order received',
    'Order ' || new.order_number || ' has been placed.',
    'order',new.id::text);
  return new;
end;
$$;
drop trigger if exists haneehah_notify_new_order on public.orders;
create trigger haneehah_notify_new_order after insert on public.orders
for each row execute function private.notify_new_order();

create or replace function private.notify_verified_payment()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if new.status='verified' and (tg_op='INSERT' or old.status is distinct from new.status) then
    perform private.notify_store_staff('payment.verified','Payment verified',
      'A payment of NGN ' || new.amount::text || ' has been verified.',
      'payment',new.id::text);
  end if;
  return new;
end;
$$;
drop trigger if exists haneehah_notify_verified_payment on public.payments;
create trigger haneehah_notify_verified_payment
after insert or update of status on public.payments
for each row execute function private.notify_verified_payment();

create or replace function private.notify_low_stock()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if new.stock is not null and new.stock <= new.low_stock_threshold
     and (tg_op='INSERT' or old.stock is distinct from new.stock)
     and (tg_op='INSERT' or old.stock > old.low_stock_threshold) then
    perform private.notify_store_staff('inventory.low_stock','Low stock alert',
      new.name || ' is down to ' || new.stock::text || ' unit(s).',
      'product',new.id);
  end if;
  return new;
end;
$$;
drop trigger if exists haneehah_notify_low_stock on public.products;
create trigger haneehah_notify_low_stock
after insert or update of stock on public.products
for each row execute function private.notify_low_stock();

commit;
