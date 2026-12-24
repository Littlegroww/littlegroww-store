# LittleGroww Admin Deployment

The storefront is copied to `public/index.html` and served by the Worker asset binding. The admin interface is at `public/admin/index.html`. The API is implemented in `src/index.js`.

## Before deployment
1. Replace `REPLACE_WITH_CLOUDFLARE_D1_DATABASE_ID` in `wrangler.toml` with the ID shown on the Cloudflare D1 database Settings page for `littlegroww-db`.
2. Apply the D1 migration: `npx wrangler d1 migrations apply littlegroww-db --remote`.
3. Set a long random secret privately: `npx wrangler secret put ADMIN_SETUP_TOKEN`. Do not commit or send this token in chat.
4. Deploy with `npx wrangler deploy`.

## First admin setup
Open `/admin`, enter the admin email, create a password of at least 12 characters, and enter the private setup token. The setup endpoint is one-time and becomes unavailable after the first admin is created. Sign in after setup.

## Security notes
- Passwords are PBKDF2-SHA-256 hashes with per-user random salts.
- Session tokens are random, stored only as SHA-256 hashes, and sent in Secure, HttpOnly, SameSite=Strict cookies.
- Never store secrets in Git.
- This starter admin manages product records. It does not implement payments, order processing, product image uploads, or storefront product synchronization yet.
