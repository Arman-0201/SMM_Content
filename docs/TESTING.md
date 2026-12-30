# Test and responsive QA results

Last run: 30 December 2026, Windows 10, Node 24, desktop Chrome, production build.

| Check | Command | Result |
| --- | --- | --- |
| Types | `npm run typecheck` | No errors |
| Lint | `npm run lint` | No errors |
| Unit and integration | `npm test` | 66 of 66 passed |
| Production build | `npm run build` | Succeeded |
| Browser | `npm run test:e2e` | 47 of 47 passed (6 of them log in the test accounts) |

## What the tests cover

- **Bookings**: two simultaneous confirmations of one time, buffers, days off, last seat in a group, expiry.
- **Payments**: only recorded or signed money marks a request as paid; wrong amount, wrong signature, repeated and refunded payments.
- **Access**: each staff role, students, visitors; one student cannot open another's lessons, files, requests or certificates.
- **Input**: scripts in content, unsafe links, disguised files, bots, repeated requests, login guessing.
- **Whole journeys in the browser**: Reel order, consultation time, contact message, page draft → preview → publish, article, project with a picture, and enrolment from request through payment, student account and lesson to certificate.
- **Site**: every page in three languages, titles, internal links, search files, security headers, no tracking before consent.
- **Accessibility**: automatic axe checks for WCAG A and AA, on all public page types in both themes and on all admin screens.

## Responsive QA

| Area | Phone 375 | Tablet 820 | Desktop 1440 |
| --- | --- | --- | --- |
| Public pages, HY / RU / EN | Passed | Passed | Passed |
| Admin screens | Passed | Passed | Passed |
| Student area | Passed | Passed | Passed |

Passed means: the page opens, has one main heading, is not wider than the screen, and writes no errors to the console. The student area was checked for opening and width only. "Add new" admin forms were checked on phone and desktop only.

The home page was also measured at 320, 768, 1024, 1240, 1241, 1280, 1366 and 1920 px. Home, services, portfolio, booking, student area, dashboard, calendar, booking list and an Armenian certificate were looked at by eye.

## Not tested

- Real services: email delivery (Resend), Vercel Blob, a live Idram payment. The code was tested against simulated answers.
- A PostgreSQL server. Tests use PGlite, which is PostgreSQL in one process with one connection, so the "simultaneous" tests prove the rules in the database but not real parallel connections.
- Deployment on Vercel.
- Safari, Firefox and physical phones.
- Screen readers. Automatic checks find only part of accessibility problems.
- Load and speed measurements.

## Running the browser tests

Run `npm run build` first. The tests create their own database in `.data/e2e` and refuse to touch any other. On a very busy computer a test may time out; rerun it alone with `npx playwright test -g "part of its name"`.
