# Gohar Abroyan

Website and business platform: SMM and Reel services, business partnerships, portfolio, education with a student area, bookings, CRM and a full admin panel. Armenian, Russian and English.

Next.js 16 · React 19 · TypeScript · PostgreSQL (Drizzle) · Vercel Blob · Resend · Idram

## Run it locally

Needs Node.js 22 or newer. No database server, account or key is required: without `DATABASE_URL` an embedded PostgreSQL (PGlite) is used in `.data/`.

```bash
npm install
cp .env.example .env        # set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters)
npm run db:setup            # tables, starting content, first Super Admin
npm run dev                 # http://localhost:3000, admin at /admin
```

Stop the dev server before running `db:setup`: the embedded database accepts one process at a time.

| Command | Purpose |
| --- | --- |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm test` | Unit and integration tests, in-memory database |
| `npm run build` then `npm run test:e2e` | Browser tests in Chrome, separate `.data/e2e` database |
| `npm run db:generate` | New migration after editing `src/db/schema.ts` |

## Documents

- [Architecture and repository audit](docs/ARCHITECTURE.md)
- [Deployment, environment variables, backup](docs/DEPLOYMENT.md)
- [Payments](docs/PAYMENTS.md)
- [Security](docs/SECURITY.md)
- [Test and responsive QA results](docs/TESTING.md)
- [What the owner still has to provide (Armenian)](docs/OWNER_TODO.md)
- [Instagram research](docs/INSTAGRAM_RESEARCH.md)