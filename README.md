# CivicTrack

**Report a civic problem, follow it until it's fixed.** CivicTrack is a full-stack platform
where citizens report potholes, broken streetlights, overflowing bins and leaks with a photo,
and municipal staff triage, assign, resolve and analyse them.

**Live demo:** _<Vercel URL — added after deployment>_ · **API:** _<Render URL>_ ·
**Repository:** https://github.com/Ayuuusshhhhhhhhh/CivicTrack

> The API runs on Render's free tier and sleeps after 15 idle minutes. The first request after
> that takes up to a minute; the app shows "Waking up the server" meanwhile.

![Landing page](docs/screenshots/landing.png)

## Try it

| Account                | Email                              | Password                    | What you can do                                          |
| ---------------------- | ---------------------------------- | --------------------------- | -------------------------------------------------------- |
| Demo citizen (shared)  | `citizen@demo.civictrack.example`  | _<published after seeding>_ | Browse its complaints, file text-only ones               |
| Demo admin (read-only) | `reviewer@demo.civictrack.example` | _<published after seeding>_ | Every admin screen on synthetic data; saving is disabled |

Or register your own citizen account (photo uploads included). All demo data is synthetic: a
fictional city ("Navapur"), fictional residents on a reserved `.example` domain and generated
illustrations instead of photos. The demo admin can't see real users' complaints at all; the
server enforces this, not the UI.

## The problem

Civic issues are reported by phone calls, social media posts and paper forms. Citizens never
learn what happened, and departments can't see where complaints pile up. CivicTrack gives
every report a tracking ID and a public status history, and gives staff a single queue with
departments, remarks and analytics.

## Features

**Citizens**

- Report an issue with category, address and an optional photo (metadata such as GPS is stripped).
- Track each complaint: status timeline, assigned department, remarks from the municipal team.
- My complaints: search, filters, sort, pagination, all kept in the URL.
- Safe retries: a lost response never creates a duplicate complaint (idempotency keys).

**Administrators**

- Overview: totals, status counts, resolution rate, a 14-day trend and the oldest pending work.
- Complaint management: filters by status, category, department and date; assign departments;
  move complaints through `pending → in progress → resolved / rejected` with remarks; terminal
  changes need confirmation; concurrent edits are detected.
- Analytics: status mix, category and department breakdowns, submission trend, average and
  median time to resolve, in the admin's own time zone.

**Platform**

- Role-based access (citizen / admin), JWT sessions, rate limiting, strict input validation.
- Accessible (WCAG 2.2 AA checks with axe-core), responsive from 390 px up, keyboard-friendly.

## Screenshots

|                                                                                                  |                                                                                                   |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| ![Citizen dashboard](docs/screenshots/citizen-dashboard.png) Citizen dashboard                   | ![Report form](docs/screenshots/report-form.png) Report form                                      |
| ![Complaint detail](docs/screenshots/citizen-complaint-detail.png) Complaint status and timeline | ![Photo](docs/screenshots/citizen-complaint-photo.png) Photo and resolution history               |
| ![Admin overview](docs/screenshots/admin-overview.png) Admin overview                            | ![Admin complaints](docs/screenshots/admin-complaints.png) Complaint management                   |
| ![Admin complaint detail](docs/screenshots/admin-complaint-detail.png) Managing a complaint      | ![Read-only demo](docs/screenshots/demo-admin-read-only.png) The read-only demo admin             |
| ![Analytics](docs/screenshots/admin-analytics.png) Analytics                                     | ![Breakdowns](docs/screenshots/admin-analytics-breakdowns.png) Category and department breakdowns |
| ![Mobile dashboard](docs/screenshots/mobile-citizen-dashboard.png) Mobile, citizen               | ![Mobile admin](docs/screenshots/mobile-admin-complaints.png) Mobile, admin                       |

## Tech stack

| Layer    | Technology                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------------- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 8, Axios, Recharts, Lucide                           |
| Backend  | Node.js 24, Express 5, TypeScript, Mongoose 9, zod, JSON Web Tokens, bcrypt, Multer, Helmet, express-rate-limit |
| Data     | MongoDB Atlas, Cloudinary                                                                                       |
| Testing  | Vitest, Supertest, React Testing Library, axe-core, headless Chrome (DevTools Protocol)                         |
| Hosting  | Vercel (frontend), Render (API)                                                                                 |

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React SPA] -- HTML, JS, CSS --> V[Vercel CDN]
  B -- "HTTPS JSON + JWT<br/>(CORS allowlist)" --> R[Render<br/>Express API]
  R -- Mongoose --> M[(MongoDB Atlas<br/>civictrack_prod)]
  R -- "signed upload<br/>(metadata stripped)" --> C[Cloudinary<br/>civictrack-prod/]
  B -- photo URLs --> C
```

Monorepo with npm workspaces: `client/` (SPA), `server/` (API), `docs/`, `scripts/`
(test runner, verification). Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

### Submitting a complaint

```mermaid
sequenceDiagram
  participant U as Citizen (browser)
  participant A as API
  participant DB as MongoDB
  participant CL as Cloudinary
  U->>A: POST /api/complaints + Idempotency-Key (+ photo)
  A->>A: authenticate, rate limit, check magic bytes, strip EXIF/GPS, validate
  A->>DB: earlier complaint with this key?
  alt already stored
    A-->>U: 200 same complaint (no new upload)
  else new
    A->>DB: reserve CIV-2026-000123 (atomic counter)
    A->>CL: upload as CIV-2026-000123-<random>
    A->>DB: insert (unique citizen + key)
    A-->>U: 201 complaint with tracking ID
  end
```

### Status changes

Admins change status with a compare-and-swap on the current status: if someone else changed it
first, the API answers `409` and the page reloads the latest version. The status and its history
entry are written in one atomic update. Citizens see roles ("Municipal team"), never admin names.

## Running it locally

Requirements: Node.js 24, a MongoDB Atlas cluster (the free M0 tier is enough), and optionally
a Cloudinary account for photos.

```bash
git clone https://github.com/Ayuuusshhhhhhhhh/CivicTrack.git
cd CivicTrack
npm install
cp server/.env.example server/.env      # then fill in MONGODB_URI, JWT_SECRET, Cloudinary
npm run seed:admin                      # creates the admin from ADMIN_* in server/.env
npm run seed:demo                       # optional: demo accounts + synthetic complaints
npm run dev                             # API on :5000, app on http://localhost:5173
```

Every variable is documented in [`server/.env.example`](server/.env.example) and
[`client/.env.example`](client/.env.example). In development the client needs no
configuration: Vite proxies `/api` to the API.

## API overview

All endpoints are under `/api` and return `{ success, data, meta? }` or
`{ success: false, error: { code, message, details? } }`.

| Method | Path                      | Who       | Purpose                                                             |
| ------ | ------------------------- | --------- | ------------------------------------------------------------------- |
| GET    | `/health`                 | anyone    | status, database and image storage                                  |
| POST   | `/auth/register`          | anyone    | create a citizen account                                            |
| POST   | `/auth/login`             | anyone    | get a JWT                                                           |
| GET    | `/auth/me`                | signed in | current user                                                        |
| POST   | `/complaints`             | citizen   | submit (JSON or multipart with `image`; optional `Idempotency-Key`) |
| GET    | `/complaints/my`          | citizen   | own complaints (page, filters, search, sort)                        |
| GET    | `/complaints/my/stats`    | citizen   | own counts by status                                                |
| GET    | `/complaints/my/:id`      | citizen   | one own complaint (404 for others)                                  |
| GET    | `/complaints`             | admin     | all complaints with filters and date range                          |
| GET    | `/complaints/:id`         | admin     | full detail with people involved                                    |
| PATCH  | `/complaints/:id/status`  | admin     | change status (remarks required to reject)                          |
| PATCH  | `/complaints/:id/assign`  | admin     | assign or reassign a department                                     |
| PATCH  | `/complaints/:id/remarks` | admin     | update the note shown to the citizen                                |
| GET    | `/admin/stats`            | admin     | overview counts and resolution rate                                 |
| GET    | `/admin/analytics`        | admin     | breakdowns and trend for `from`, `to`, `tz`                         |

## Testing

| Command                      | What runs                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `npm test`                   | server (Vitest + Supertest, 107 tests) and client (Vitest + React Testing Library, 38 tests)                             |
| `npm run test:smoke`         | Cloudinary, complaint and admin API smoke suites (198 checks)                                                            |
| `npm run test:e2e`           | five headless-Chrome suites: auth and guards, citizen, admin lifecycle, accessibility (axe-core), demo mode (311 checks) |
| `npm run test:e2e -- --prod` | the same against production builds served like Vercel, calling the API cross-origin                                      |
| `npm run test:all`           | everything above                                                                                                         |

Every automated test runs on an isolated database (`civictrack_smoke`) and Cloudinary folder
(`civictrack-smoke`). A guard re-checks both, and the live connection, before anything is
deleted, so tests can't touch real data.

## Performance

Measured in Phase 7 on 20,000 seeded complaints (MongoDB 8 on Atlas), before and after the
index and query changes. "Documents read" comes from MongoDB's query plans; times include the
network round trip to Atlas and varied between runs.

| Query                                 | Before                                              | After                   |
| ------------------------------------- | --------------------------------------------------- | ----------------------- |
| Admin list, newest first (15)         | 20,000 read and sorted in memory, 1,591 ms, 21.5 KB | 15 read, 126 ms, 8.7 KB |
| Recently updated (5)                  | 20,000 read, 1,743 ms                               | 5 read, 125 ms          |
| Filter by category or department (15) | ~2,800 read, 1.2–2.0 s                              | 15 read, ~125 ms        |
| Search by full complaint ID           | 20,000 read                                         | 1 read                  |
| Citizen list (10)                     | 50 read, 9.2 KB                                     | 10 read, 4.5 KB         |
| Citizen overview counts               | 4 requests                                          | 1 request               |

First-load JavaScript (gzip): landing 150 KB; admin overview 291 KB → 165 KB after replacing
its chart with an inline SVG sparkline. Recharts (~127 KB gzip) loads only on the analytics page.
Reproduce with `npm run perf:queries` and `npm run perf:bundle`.

## Security

- **Authentication:** bcrypt (cost 12), HS256 JWTs with issuer, audience and expiry pinned; the
  role is read from the database on every request, not trusted from the token.
- **Authorization:** citizen queries always filter by the caller; another citizen's complaint is
  a 404. Admin routes require the admin role. The demo admin is read-only and scoped to
  synthetic data on the server.
- **Input:** zod allowlists strip unknown fields (no mass assignment); strict date parsing;
  search text is regex-escaped.
- **Uploads:** 5 MB limit, file type checked by magic bytes, EXIF/GPS/XMP/IPTC stripped before
  upload, unguessable public IDs.
- **Abuse:** per-IP and per-account rate limits on login, registration and submissions.
- **Transport and headers:** Helmet on the API; on the site a strict Content-Security-Policy
  (scripts only from the site itself, API origin pinned), `frame-ancestors 'none'`, nosniff,
  referrer and permissions policies; CORS allowlist.
- **Errors:** consistent JSON errors, no stack traces in production, `503` when the database is
  unreachable.
- **Secrets:** only in hosting dashboards; nothing secret in the repository.

## Known limitations

- Photo URLs are unguessable but not private: anyone with the link can open the image.
- Rate-limit counters are in memory (one API instance; reset on restart).
- The free Render tier sleeps after 15 idle minutes (about a minute to wake).
- Remarks and department assignment are last-write-wins between two admins.
- Logout doesn't revoke a token on the server; tokens expire after one day.
- Free-text search scans complaints (fine at this scale; a search index would change matching).
- Median time to resolve uses MongoDB's approximate `$median`.

## Future improvements

- Email or push notifications on status changes.
- Map view and duplicate detection by location.
- Private photos via signed, expiring URLs.
- A shared rate-limit store and refresh-token sessions for multi-instance hosting.

## Deployment

Step-by-step guide and final checklist: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
