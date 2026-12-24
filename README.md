# Haneehah Enterprises — Shop Website

## Run locally
Open `index.html` in a browser, or use VS Code Live Server.

## Pages
- `index.html` — Home
- `shop.html` — Product catalogue with category filters and Available/Sold Out status
- `cart.html` — Cart review and WhatsApp order confirmation
- `admin.html` — Owner dashboard for adding/editing/deleting goods and toggling stock
- `admin-home.html` — Separate owner page for editing homepage images and resetting homepage defaults

## How it works
- Products and cart are stored in the browser's `localStorage` — no backend/database needed.
- The owner logs in at either admin page through Supabase Auth using the configured owner email. Use `admin.html` for goods and `admin-home.html` for homepage content.
- Customers browse `shop.html`, add available items to their cart, then on `cart.html` enter their name/address and tap "Confirm Order via WhatsApp" — this opens a pre-filled WhatsApp chat to the business number to finalize the order.
- Because data is per-browser, use the **Export Full Backup** button on `admin.html` to back up products and homepage images or move them to another device/browser.

## Supabase product sizes
- Run the `ALTER TABLE` statement at the top of `supabase-policies.sql` in the Supabase SQL Editor. It adds the `products.sizes` text-array column used by the owner dashboard.
- After running it, reload the admin page so Supabase refreshes its schema cache.

## Product detail data
- Phase 5 adds `products.images text[]`, `products.variants text[]`, and `products.stock integer` through the idempotent statements in `supabase-policies.sql`.
- The primary `products.image` field remains supported. New gallery uploads save optimized Storage paths in `images`, with the first path also saved in `image` for existing storefront compatibility.
- Run the new `alter table` statements in Supabase SQL Editor before using gallery, variant, or stock fields in the admin dashboard. The storefront temporarily falls back to the legacy product query until those columns exist.
- Stock is optional for backward compatibility; when present, detail-page quantity cannot exceed it. Variants are simple text options and are included in cart and WhatsApp order messages.
- Phase 8 uses optional `products.variant_inventory` JSONB for per-size/colour stock. Products without combinations continue using the existing product-level `stock` field.

## Product image storage
- Phase 1 prepares product uploads for the `product-images` Supabase Storage bucket.
- Run the Storage bucket and policy statements in `supabase-policies.sql` in the Supabase SQL Editor while signed in as the project owner. The script creates the bucket only if it is missing, permits public reads, and restricts upload, replacement, and deletion to the configured owner email.
- Product uploads are resized in the browser to a maximum width of 1200px, compressed, converted to WebP when supported, and stored at `products/{product-id}/{unique-file-name}`. The `products.image` column stores only that path for new uploads.
- Existing asset paths and legacy Base64 values remain readable during the transition; homepage image uploads still use the existing Base64 system and are outside Phase 1.

## Supabase query performance
- Product reads request explicit columns and order by `created_at`.
- Product and homepage-image reads share in-flight/page-lifetime caches and retain localStorage fallback behavior.
- The `idx_products_created_at` statement in `supabase-policies.sql` is idempotent and should be run in the Supabase SQL Editor after confirming the live index list.
- The owner and Storage policies use `(select auth.jwt() ->> 'email')` so the JWT expression can be evaluated once per statement while preserving the same owner restriction.

## Next build steps
1. Replace seed product photos with real product photography.
2. Consider a small backend (e.g. Firebase) if the catalogue needs to sync across multiple devices automatically.
3. Add social media links.
4. Add Google Maps/location link.
5. Add deployment and domain.
