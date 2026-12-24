# LittleGroww Admin Dashboard Setup

The admin dashboard will be added to this existing project.

## Planned components
- Admin interface at `/admin`
- Cloudflare Worker API for authentication and product management
- Cloudflare D1 database for products and admin records
- Password hashing and secure session cookies

## Security
- Never commit passwords, API tokens, session secrets, or database credentials.
- Configure secrets in the Cloudflare dashboard.
- Create the first admin password privately during deployment; do not send it in chat.

## Current status
- Existing storefront remains in `index.html`.
- Admin backend, D1 database, secrets, and deployment still need to be configured.
