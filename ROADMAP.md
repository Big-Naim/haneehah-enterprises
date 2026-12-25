# Haneehah Enterprises Roadmap

## Completed

- Separate customer storefront and owner portal
- Supabase products, homepage images, inventory, and owner-only RLS
- Variant and size stock management
- Cart and WhatsApp checkout
- Checkout and stock validation
- Supabase order recording
- Moderated customer reviews
- Owner-editable privacy, returns, and terms pages
- MIT license, security policy, contributing guide, and issue template
- Basic canonical metadata, sitemap, favicon, Organization structured data, and 404 page

## Next

- Add payment integration when the owner chooses a provider
- Add an owner orders and review moderation dashboard
- Add server-side inventory reservation and checkout transactions
- Add delivery zones, delivery fees, and pickup options
- Add customer account and order history
- Add transactional order confirmation emails
- Add automated low-stock alerts
- Add abandoned-cart recovery
- Add product search indexing and category-specific structured data
- Add a production custom domain and social preview image
- Add integration tests for RLS, checkout, stock, reviews, and policy pages
- Add real analytics with privacy consent

## Deployment and operations

- Apply `supabase-policies.sql` to the live Supabase project
- Configure Supabase allowed redirect URLs for both storefront and owner portal domains
- Verify owner UUID matches the live Supabase Auth account
- Add live policy content, delivery terms, and business details
- Replace test or seed products with verified inventory
- Monitor Supabase logs and Storage usage
