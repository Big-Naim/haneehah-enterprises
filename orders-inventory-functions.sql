-- Haneehah Enterprises: atomic order stock deduction and owner restocking.
-- Reference SQL for the live Supabase implementation.

alter table public.orders
  add column if not exists stock_deducted boolean not null default false,
  add column if not exists stock_restocked_at timestamptz;

drop policy if exists "Customers can submit orders" on public.orders;
revoke insert on table public.orders from anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_order_and_deduct_inventory(p_order jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_size text;
  v_variant text;
  v_inventory jsonb;
  v_new_inventory jsonb;
  v_new_stock integer;
  v_line_total numeric;
  v_total numeric := 0;
  v_items jsonb := '[]'::jsonb;
  v_order_id uuid;
  v_order_number text;
  v_customer_name text;
  v_customer_phone text;
  v_delivery_address text;
begin
  if p_order is null or jsonb_typeof(p_order) <> 'object' then
    raise exception 'Invalid order details.';
  end if;

  v_order_number := nullif(btrim(p_order->>'order_number'), '');
  v_customer_name := nullif(btrim(p_order->>'customer_name'), '');
  v_customer_phone := nullif(btrim(p_order->>'customer_phone'), '');
  v_delivery_address := nullif(btrim(p_order->>'delivery_address'), '');

  if v_order_number is null or length(v_order_number) > 80
     or v_customer_name is null or length(v_customer_name) > 120
     or v_customer_phone is null or length(v_customer_phone) > 30
     or v_delivery_address is null or length(v_delivery_address) > 1000 then
    raise exception 'Please provide valid customer and delivery details.';
  end if;

  if jsonb_typeof(p_order->'items') <> 'array'
     or jsonb_array_length(p_order->'items') < 1
     or jsonb_array_length(p_order->'items') > 50 then
    raise exception 'Your cart is empty or contains too many items.';
  end if;

  for v_item in select value from jsonb_array_elements(p_order->'items')
  loop
    if nullif(v_item->>'id', '') is null
       or coalesce(v_item->>'qty', '') !~ '^[1-9][0-9]*$' then
      raise exception 'An item in your cart has an invalid quantity.';
    end if;

    v_qty := (v_item->>'qty')::integer;
    if v_qty > 1000 then raise exception 'An item quantity is too large.'; end if;

    v_size := coalesce(v_item->>'size', '');
    v_variant := coalesce(v_item->>'variant', '');

    select * into v_product
    from public.products
    where id = v_item->>'id'
    for update;

    if not found then
      raise exception 'A product in your cart is no longer available.';
    end if;
    if not coalesce(v_product.available, false) then
      raise exception '% is currently unavailable.', v_product.name;
    end if;

    if jsonb_typeof(v_product.variant_inventory) = 'array'
       and jsonb_array_length(v_product.variant_inventory) > 0 then
      if not exists (
        select 1
        from jsonb_array_elements(v_product.variant_inventory) as vi(entry)
        where coalesce(vi.entry->'attributes'->>'size', '') = v_size
          and coalesce(vi.entry->'attributes'->>'variant', '') = v_variant
      ) then
        raise exception 'The selected size or variant for % is no longer available.', v_product.name;
      end if;

      if not exists (
        select 1
        from jsonb_array_elements(v_product.variant_inventory) as vi(entry)
        where coalesce(vi.entry->'attributes'->>'size', '') = v_size
          and coalesce(vi.entry->'attributes'->>'variant', '') = v_variant
          and coalesce((vi.entry->>'stock')::integer, 0) >= v_qty
          and coalesce((vi.entry->>'available')::boolean, true)
      ) then
        raise exception 'Insufficient stock for % (%).', v_product.name,
          concat_ws(' / ', nullif(v_variant, ''), nullif(v_size, ''));
      end if;

      select jsonb_agg(
        case
          when coalesce(entry->'attributes'->>'size', '') = v_size
           and coalesce(entry->'attributes'->>'variant', '') = v_variant
          then jsonb_set(
                 jsonb_set(entry, '{stock}',
                   to_jsonb((entry->>'stock')::integer - v_qty), true),
                 '{available}',
                   to_jsonb(((entry->>'stock')::integer - v_qty) > 0), true)
          else entry
        end order by ordinality
      )
      into v_new_inventory
      from jsonb_array_elements(v_product.variant_inventory) with ordinality as x(entry, ordinality);

      select coalesce(sum((entry->>'stock')::integer), 0)
      into v_new_stock
      from jsonb_array_elements(v_new_inventory) as x(entry);

      update public.products
      set variant_inventory = v_new_inventory,
          stock = v_new_stock,
          available = exists (
            select 1 from jsonb_array_elements(v_new_inventory) as x(entry)
            where coalesce((entry->>'stock')::integer, 0) > 0
              and coalesce((entry->>'available')::boolean, true)
          )
      where id = v_product.id;
    else
      if v_product.stock is null then
        raise exception 'Inventory has not been configured for % yet. Please contact the store.', v_product.name;
      end if;
      if v_product.stock < v_qty then
        raise exception 'Only % unit(s) of % remain in stock.', v_product.stock, v_product.name;
      end if;

      update public.products
      set stock = v_product.stock - v_qty,
          available = (v_product.stock - v_qty) > 0
      where id = v_product.id;
    end if;

    v_line_total := coalesce(v_product.price, 0) * v_qty;
    v_total := v_total + v_line_total;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'id', v_product.id,
      'name', v_product.name,
      'qty', v_qty,
      'size', nullif(v_size, ''),
      'variant', nullif(v_variant, ''),
      'unit_price', coalesce(v_product.price, 0),
      'line_total', v_line_total
    ));
  end loop;

  insert into public.orders (
    order_number, customer_name, customer_phone, delivery_address,
    items, total, status, stock_deducted
  )
  values (
    v_order_number, v_customer_name, v_customer_phone, v_delivery_address,
    v_items, v_total, 'pending_whatsapp', true
  )
  returning id into v_order_id;

  return jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'total', v_total,
    'stock_deducted', true
  );
end;
$function$


revoke all on function public.create_order_and_deduct_inventory(jsonb) from public;
revoke all on function public.create_order_and_deduct_inventory(jsonb) from anon, authenticated;
grant execute on function public.create_order_and_deduct_inventory(jsonb) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.restock_orders(p_order_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order public.orders%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_size text;
  v_variant text;
  v_new_inventory jsonb;
  v_new_stock integer;
  v_count integer := 0;
begin
  if (select auth.uid()) is distinct from '5f20ebe5-3441-4a5d-98d2-40490303221c'::uuid then
    raise exception 'Only the store owner can restock orders.';
  end if;

  if p_order_ids is null or cardinality(p_order_ids) = 0 or cardinality(p_order_ids) > 100 then
    raise exception 'Select between 1 and 100 orders to restock.';
  end if;

  for v_order in
    select * from public.orders
    where id = any(p_order_ids)
    order by created_at, id
    for update
  loop
    if not v_order.stock_deducted or v_order.stock_restocked_at is not null then
      continue;
    end if;

    for v_item in select value from jsonb_array_elements(v_order.items)
    loop
      v_qty := (v_item->>'qty')::integer;
      v_size := coalesce(v_item->>'size', '');
      v_variant := coalesce(v_item->>'variant', '');

      select * into v_product
      from public.products
      where id = v_item->>'id'
      for update;

      if not found then
        raise exception 'Cannot restock order % because product % no longer exists.',
          v_order.order_number, coalesce(v_item->>'name', v_item->>'id');
      end if;

      if jsonb_typeof(v_product.variant_inventory) = 'array'
         and jsonb_array_length(v_product.variant_inventory) > 0 then
        if not exists (
          select 1 from jsonb_array_elements(v_product.variant_inventory) as vi(entry)
          where coalesce(vi.entry->'attributes'->>'size', '') = v_size
            and coalesce(vi.entry->'attributes'->>'variant', '') = v_variant
        ) then
          raise exception 'Cannot restock %: its original size/variant is no longer configured.', v_product.name;
        end if;

        select jsonb_agg(
          case
            when coalesce(entry->'attributes'->>'size', '') = v_size
             and coalesce(entry->'attributes'->>'variant', '') = v_variant
            then jsonb_set(
                   jsonb_set(entry, '{stock}',
                     to_jsonb((entry->>'stock')::integer + v_qty), true),
                   '{available}', to_jsonb(true), true)
            else entry
          end order by ordinality
        )
        into v_new_inventory
        from jsonb_array_elements(v_product.variant_inventory) with ordinality as x(entry, ordinality);

        select coalesce(sum((entry->>'stock')::integer), 0)
        into v_new_stock
        from jsonb_array_elements(v_new_inventory) as x(entry);

        update public.products
        set variant_inventory = v_new_inventory,
            stock = v_new_stock,
            available = true
        where id = v_product.id;
      else
        update public.products
        set stock = coalesce(stock, 0) + v_qty,
            available = true
        where id = v_product.id;
      end if;
    end loop;

    update public.orders
    set stock_restocked_at = now()
    where id = v_order.id;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$


revoke all on function public.restock_orders(uuid[]) from public;
revoke all on function public.restock_orders(uuid[]) from anon, authenticated;
grant execute on function public.restock_orders(uuid[]) to authenticated;
