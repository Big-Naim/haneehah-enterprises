# Haneehah Enterprises Store

A static storefront for Haneehah Enterprises with Supabase authentication, product management, inventory, cart, and WhatsApp checkout.

## Pages

- `index.html` - Customer homepage
- `shop.html` - Product catalogue and filters
- `product.html` - Product details, variants, and stock
- `cart.html` - Cart and WhatsApp order confirmation
- `admin.html` - Compatibility redirect to the separate owner portal
- `admin-home.html` - Compatibility redirect to the separate owner portal

## Run locally

Open `index.html` directly or use VS Code Live Server.

The app requires network access to Supabase. It also uses browser `localStorage` as a fallback and for cart data.

## Supabase setup

1. Create a Supabase project.
2. Create a `products` table if it does not already exist.
3. Open the Supabase SQL Editor and run `supabase-policies.sql`.
4. Replace the owner email in `supabase-config.js` and in the SQL owner policies if it differs.
5. Create or confirm the Supabase owner account in Authentication, then deploy `owner-portal/` as a separate project and sign in there. Do not publish owner links in the storefront.
6. Reload the storefront after schema changes so Supabase refreshes its schema cache.

`supabase-config.js` contains public browser configuration only. Do not add a Supabase `service_role`, database password, or private token to this repository.

## Storage

The setup script creates public read buckets for `product-images` and `homepage-images`. Upload, replacement, and deletion are restricted to the configured owner email.

Product uploads are resized to 1200px wide, converted to WebP when supported, and stored under `products/{product-id}/{unique-file-name}`.

## Security

- Public product and homepage reads use Row Level Security policies.
- Supabase write policies must remain restricted to the owner email.
- The password form uses Supabase Auth; it is not a client-only password check.
- Never expose a Supabase `service_role` key or other private credential in a browser file.
- Restrict allowed domains in Supabase Authentication Site URL and Redirect URLs after deploying the storefront.

## Commerce features

- Checkout records a pending WhatsApp order in Supabase before opening WhatsApp.
- Customer reviews are public only after owner approval.
- Privacy, returns/refunds, and terms content are editable from the separate owner portal.
- Supabase RLS must be applied from `supabase-policies.sql` before enabling live orders or reviews.

## Roadmap

**Completed**
- Separate storefront and owner portal
- Supabase products, inventory, homepage images, and owner-only RLS
- Cart and WhatsApp checkout
- Supabase order recording
- Moderated customer reviews
- Owner-editable privacy, returns, and terms pages
- MIT license, security policy, sitemap, and issue templates

**Next**
- Payment integration when selected
- Owner order fulfilment dashboard and automated low-stock alerts
- Delivery zones and fulfilment fees
- Customer accounts and order history
- Email confirmations and abandoned-cart recovery
- Server-side inventory reservation and checkout transactions
- Custom domain, social preview image, and analytics

Full details: [`ROADMAP.md`](ROADMAP.md)

Feature requests can be submitted through the GitHub issue template.

## Deployment

The storefront is a static site and can be hosted with GitHub Pages, Netlify, Cloudflare Pages, or another static host. Deploy `owner-portal/` as a separate private project or subdomain, and keep its URL known only to the owner.

Before deployment:

1. Confirm that the live Supabase URL and publishable key are correct.
2. Run `supabase-policies.sql` against the live project.
3. Set the deployed domain in Supabase Authentication allowed URLs.
4. Test owner sign-in, product updates, image uploads, public reads, and WhatsApp checkout.

## License

This project is licensed under the MIT License. See `LICENSE`.
