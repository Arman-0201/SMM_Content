# Architecture

## Repository audit

The GitHub repository and the local folder were both empty when work started. Nothing was reused, migrated or removed.

## Shape

One Next.js application, one PostgreSQL database.

| Part | Where | Notes |
| --- | --- | --- |
| Public site | `src/app/[locale]` | Server rendered. `/` redirects to the default language |
| Student area | `src/app/[locale]/portal` | Every query is filtered by the signed-in user |
| Admin | `src/app/admin` | Armenian or English interface |
| Server actions | `src/app/actions.ts`, `src/app/admin/actions.ts` | All writes. Every admin action checks a permission on the server |
| Rules | `src/lib` | Booking states, slots, payments, storage, email, certificates |
| Data | `src/db/schema.ts`, `drizzle/` | Schema and migrations |

## Decisions

- **One registry drives most of the admin.** `src/lib/resources.ts` lists the fields of each content type. Lists, forms, validation, permissions, translations and publishing follow from it. To add a field: add the column, generate a migration, add one line to the registry.
- **Translations** are one row per item and language, each with its own draft / review / published state. An item with no published translation is absent in that language. Languages are never mixed on a page.
- **Pages** hold a `draft` and a `live` list of sections. The site reads only `live`, so an edit appears on publishing. Sections are data for fixed components; they cannot contain scripts.
- **Requests keep a copy** of the form and the item name as they were, so later edits do not change history.
- **Double booking is prevented by the database** with an exclusion constraint (`drizzle/0001_booking_overlap.sql`), not only by a check in code. Group seats are counted under a row lock.
- **Files** are always served by `/media/[id]`, which decides access. Learning materials become private when attached.
- **Reads are cached** and cleared on every admin change.

## Booking states

```
pending → under review → approved → awaiting payment → partially paid → paid → confirmed → completed
              ↕ info requested        (payment steps are skipped when there is no price)
rejected, cancelled, rescheduled and expired branch off where allowed
```

`paid` and `partially paid` are reached only through recorded money. Course materials open at `paid`, `confirmed` and `completed`.

## Main tables

Identity: `users`, `roles`, `sessions`, `auth_tokens`, `rate_limits`. Content: `pages`, `translations`, `media`, `services`, `packages`, `projects`, `articles`, `faqs`, `testimonials` and related. Education: `courses` (four kinds), `cohorts`, `course_modules`, `lessons`, `class_sessions`, `materials`, `announcements`, `enrollments`, `attendance`, `progress_notes`, `certificates`. Business: `customers`, `leads`, `bookings`, `activity`, `payments`, `availability_rules`, `availability_exceptions`, `notifications`, `events`, `audit_logs`.