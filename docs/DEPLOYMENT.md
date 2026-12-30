# Deployment

## Environment variables

Set them in Vercel → Project → Settings → Environment Variables. Never commit them.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL. With Neon use the pooled address |
| `APP_SECRET` | Yes | 32+ random characters |
| `SITE_URL` | Yes | `https://your-domain`, no slash at the end. Used in emails, certificates and SEO |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First deploy | Creates the first Super Admin. Remove the password afterwards |
| `BLOB_READ_WRITE_TOKEN` | Yes on Vercel | Files. Create a **private** Blob store. Uploads are refused without it |
| `RESEND_API_KEY`, `EMAIL_FROM` | For email | Without them messages are stored as "not configured" and never shown as sent |
| `ADMIN_NOTIFY_EMAIL` | Recommended | Receives alerts about new requests |
| `CRON_SECRET` | Recommended | Daily job: reminders, expiry, clean-up |
| `IDRAM_REC_ACCOUNT`, `IDRAM_SECRET_KEY` | For Idram | See [PAYMENTS.md](PAYMENTS.md) |

## First deployment

1. Create a PostgreSQL database (for example Neon). No extensions are needed.
2. In Vercel import the GitHub repository. `vercel.json` already sets the build command and the daily job.
3. Create a private Blob store and connect it to the project.
4. Add the variables above and deploy. The build creates or updates the tables, adds the starting content once, and creates the Super Admin.
5. Open `/admin`, log in, change the password, and follow the set-up list on the dashboard.
6. Connect the domain, update `SITE_URL`, redeploy.
7. In Resend verify the sending domain (SPF and DKIM).

Give preview deployments their own database: a preview build runs migrations too.

## Backup and recovery

- **Database**: turn on the provider's point-in-time recovery. Also keep a weekly copy: `pg_dump "$DATABASE_URL" -Fc -f backup.dump`. Restore into an empty database: `pg_restore -d "$NEW_DATABASE_URL" --no-owner backup.dump`.
- **Files**: Blob has no automatic backup. Keep the original photos and videos.
- **Test a restore** into a separate database every few months.
- **Bad release**: in Vercel choose the previous deployment → Promote. Migrations only add, so older code keeps working.

## Maintenance

- Monthly: `npm outdated`, update, run all tests, deploy.
- Look at Admin → Notifications for failed emails and at Audit log for unusual activity.
- `/api/health` answers `{"status":"ok"}` while the database is reachable. Point an uptime monitor at it.
- On a server other than Vercel, put the app behind a proxy that sets `x-real-ip` itself; rate limits rely on it.