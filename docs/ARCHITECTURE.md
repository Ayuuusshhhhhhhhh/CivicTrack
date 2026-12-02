# CivicTrack architecture

## Overview

```
Browser (React SPA)  --HTTPS + JWT-->  Express REST API  -->  MongoDB (Mongoose)
                                              |
                                              +-->  Cloudinary (complaint photos)
```

One npm-workspaces repository holds two apps, `server/` and `client/`, that are
deployed separately (for example API on Render, SPA on Vercel or Netlify).

## Folder structure

```
CivicTrack/
├── package.json            workspaces + root scripts (dev, build, lint, typecheck)
├── eslint.config.mjs       one lint config for both apps
├── docs/
├── server/
│   └── src/
│       ├── server.ts       process entry: connect DB, listen, graceful shutdown
│       ├── app.ts          builds the Express app (importable by tests)
│       ├── config/         env validation (zod), db, cloudinary
│       ├── models/         Mongoose schemas: User, Complaint
│       ├── validators/     zod request schemas
│       ├── middleware/     auth, roles, validate, upload, error handling
│       ├── controllers/    HTTP layer: read req, call service, send response
│       ├── services/       business rules (ownership, status transitions)
│       ├── routes/         one router per feature, mounted in routes/index.ts
│       ├── constants/      categories, statuses, departments
│       └── utils/          ApiError, response helpers
└── client/
    └── src/
        ├── main.tsx        providers (Toast → Auth) + RouterProvider
        ├── styles/         design tokens (Tailwind v4 @theme) + marketing utilities
        ├── lib/            axios instance + interceptors, token storage, cn()
        ├── context/        AuthProvider / auth-context, ToastProvider / toast-context
        ├── hooks/          useInView, useScrolled, useCountUp, usePrefersReducedMotion, useDocumentMeta
        ├── routes/         router.tsx (route table), guards.tsx (RequireAuth, GuestOnly)
        ├── components/
        │   ├── ui/         Button, FormField, FormAlert, Logo, StatusBadge, Spinner, Container
        │   ├── layout/     AuthLayout, SkipLink
        │   └── landing/    Navbar, hero/*, ProblemSection, HowItWorks, Features,
        │                   ProductPreview, About, FinalCta, Footer, Reveal, SpotlightCard
        ├── features/auth/  authApi.ts (API calls), validation.ts (mirrors server rules)
        ├── pages/          Landing, Login, Register, Workspace (temporary), NotFound
        └── types/          auth + complaint vocabularies (mirror the server constants)
```

## Key decisions

| Decision                                  | Why                                                                                                                                                                          |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Express 5                                 | Async handler rejections reach the error middleware automatically, so no `asyncHandler` wrappers.                                                                            |
| `app.ts` separate from `server.ts`        | Tests can import the app without opening a port.                                                                                                                             |
| zod for env and request validation        | One library gives runtime validation and the TypeScript types.                                                                                                               |
| Routes → controllers → services → models  | Controllers stay thin. Permission and status rules live in services, where they are easy to test.                                                                            |
| JWT in the `Authorization: Bearer` header | The API and SPA live on different domains in production. Cross-site cookies are increasingly blocked by browsers and need CSRF protection. Mitigation: short expiry, helmet. |
| Server is the authority on permissions    | Every complaint query is scoped by user ID or admin role on the backend. Frontend role checks only decide what to show.                                                      |
| Multer memory storage → Cloudinary stream | No temp files on disk (host filesystems are ephemeral). Type and size are checked before upload.                                                                             |
| Vite dev proxy for `/api`                 | Same relative base URL locally, no CORS in development.                                                                                                                      |
| Tailwind v4 CSS-first tokens              | Design tokens live in one CSS file and become utilities automatically.                                                                                                       |
| TypeScript pinned to 6.0.x                | typescript-eslint does not support TypeScript 7 yet.                                                                                                                         |

## API response contract

```jsonc
// success
{ "success": true, "data": {}, "message": "optional", "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
// failure
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "Validation failed", "details": [] } }
```

## Authentication (Phase 2)

```
register/login ─▶ validate(zod) ─▶ auth.service ─▶ User model (bcrypt pre-save)
                                         └─▶ signAccessToken() ─▶ { user, token }

protected request ─▶ authenticate ─▶ verify JWT (HS256, iss, aud, exp)
                                 └─▶ load user from DB ─▶ req.user ─▶ authorize('admin')?
```

- **Registration always creates a citizen.** zod strips unknown body keys (including `role`),
  and the service also sets `role: 'citizen'` explicitly.
- **Admins come only from `npm run seed:admin`.** It refuses to promote an existing citizen,
  which blocks an attack where someone pre-registers the admin email.
- **Role comes from the database on each request,** not from the token. Deleting a user or
  changing a role takes effect immediately. The cost is one indexed query per request.
- **Login doesn't reveal which emails exist.** Unknown emails still run a bcrypt compare
  against a dummy hash, and both failure cases return the same message.
- **Error codes:** `MISSING_TOKEN`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `USER_NOT_FOUND`
  (401); `FORBIDDEN` (403); `INVALID_CREDENTIALS` (401); `CONFLICT` (409);
  `VALIDATION_ERROR` (422); `TOO_MANY_REQUESTS` (429).
- **Rate limits:** login allows 10 failed attempts per 15 min per IP + email; registration
  allows 10 per hour per IP. Both sit on top of the global 500 per 15 min. The counters are
  in memory, so they need a shared store (e.g. Redis) when running more than one instance.
- **Client:** `lib/authToken.ts` stores the token, and the Axios interceptor attaches it.
  A 401 on a request that carried a token clears it and fires `civictrack:unauthorized`.

## Complaints (Phase 3)

### Model

| Field                                                             | Notes                                                                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `complaintId`                                                     | `CIV-2026-000001`, unique, immutable                                                                                     |
| `citizen`                                                         | ref User, immutable, always taken from the token                                                                         |
| `title`, `description`, `category`, `address`, `locationDetails?` | validated by zod and the schema                                                                                          |
| `imageUrl?`, `imagePublicId?`                                     | Cloudinary `secure_url` and public ID                                                                                    |
| `status`                                                          | `pending` / `in_progress` / `resolved` / `rejected`                                                                      |
| `assignedDepartment`, `assignedBy`, `assignedAt`                  | department code or `null`                                                                                                |
| `adminRemarks`, `remarksUpdatedBy`, `remarksUpdatedAt`            | current note shown to the citizen                                                                                        |
| `statusHistory[]`                                                 | `{ fromStatus, toStatus, changedBy, changedByRole, remarks?, changedAt }`; first entry is `null → pending` at submission |

Stored values are lowercase codes (`water_leakage`, `roads_infrastructure`). Labels live in
`constants/complaints.ts` and the frontend, so renaming a label needs no migration.

Indexes: `complaintId` (unique), `{citizen, createdAt}`, `{status, createdAt}`, `category`,
`assignedDepartment`, `createdAt`.

### Complaint ID generation

A `counters` collection holds one document per year (`{ _id: 'complaint-2026', seq }`).
`findOneAndUpdate({ _id }, { $inc: { seq: 1 } }, { upsert: true })` is atomic on one
document, so concurrent requests each receive a different number. "Count + 1" would hand
two requests the same number. Numbers may have gaps (a failed create skips one); they
need to be unique, not contiguous. The unique index on `complaintId` is a second safety net.

### Endpoints (`/api/complaints`, all require a token)

| Method | Path                    | Role    | Input                                                                                          |
| ------ | ----------------------- | ------- | ---------------------------------------------------------------------------------------------- |
| POST   | `/`                     | citizen | JSON or multipart: `title`, `description`, `category`, `address`, `locationDetails?`, `image?` |
| GET    | `/my`                   | citizen | `page`, `limit≤50`, `status`, `category`, `search`, `sortBy`, `order`                          |
| GET    | `/my/:complaintId`      | citizen | own complaints only                                                                            |
| GET    | `/`                     | admin   | the above plus `department` (or `unassigned`), `from`, `to` (date-only `to` includes that day) |
| GET    | `/:complaintId`         | admin   | –                                                                                              |
| PATCH  | `/:complaintId/status`  | admin   | `{ status, remarks? }`; remarks are required for `rejected`                                    |
| PATCH  | `/:complaintId/assign`  | admin   | `{ department }`; only while open                                                              |
| PATCH  | `/:complaintId/remarks` | admin   | `{ remarks }`                                                                                  |

`/my` routes are registered before `/:complaintId`. Lists return `data.complaints` plus
pagination `meta`. Single items return `data.complaint`.

v1 has no edit or delete endpoints. Complaint records and their status history are kept permanently.

### Ownership

Every citizen query has `citizen: req.user.id` in its filter, so a citizen can only match
their own complaints. A complaint owned by someone else returns the same **404** as a
missing one, so IDs can't be probed. Responses use two allowlist serializers:

- **Citizen view:** no `imagePublicId`, internal ids, or admin names. History shows `changedByRole` only.
- **Admin view:** adds the citizen's name and email, plus who changed status, assigned, or updated remarks.

### Status lifecycle

```
pending ──▶ in_progress ──▶ resolved
   │             │
   └──────┬──────┘
          ▼
       rejected          (resolved and rejected are final)
```

The rules live in one table (`STATUS_TRANSITIONS`), checked in the service. A
disallowed move returns `409 INVALID_STATUS_TRANSITION` with the allowed next statuses.

**Atomic status + history:** the write is one conditional update,
`findOneAndUpdate({ complaintId, status: <current> }, { $set: { status }, $push: { statusHistory } })`.

- A single-document update is atomic, so the status and its history entry can't diverge.
- Including the current status in the filter is a compare-and-swap. If another admin changed
  the status first, nothing matches and the caller gets `409 STATUS_CONFLICT`, not a
  history entry from a stale state.

No multi-document transaction is needed.

### Images (Cloudinary)

`POST /complaints` with an image:

1. Multer reads the file into memory: 1 file, max 5 MB, `image/jpeg|png|webp`.
2. The file's first bytes are checked for a JPEG/PNG/WebP signature. Client MIME types aren't trusted.
3. zod validates the text fields.
4. The complaint ID is reserved.
5. The image is uploaded with `upload_stream` to `<CLOUDINARY_FOLDER>/complaints/<complaintId>`,
   capped at 2000px, https only.
6. The complaint is saved. If saving fails, the image is deleted (best effort; a failed delete is logged).

| Case                                             | Response                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------ |
| Cloudinary not configured (all three vars empty) | server starts; uploads return `503 IMAGE_UPLOAD_UNAVAILABLE`                   |
| Only some vars set                               | startup fails with a clear message                                             |
| Cloudinary rejects or times out                  | `502 IMAGE_UPLOAD_FAILED`, generic message; details logged without credentials |
| Wrong type / fake image / too large              | `400 INVALID_FILE_TYPE` / `400` / `413 PAYLOAD_TOO_LARGE`                      |

`/api/health` reports `imageUploads: enabled|disabled`.

### Tests

- `npm run test:smoke:cloudinary -w server`: real upload, URL and public ID checks, download, delete.
- `npm run test:smoke:complaints -w server`: starts its own API servers on the separate
  `civictrack_smoke` database and `civictrack-smoke` Cloudinary folder. One server is normal,
  one has Cloudinary disabled, one has a wrong secret. Both are wiped before and after, so
  the real database and its ID counter are never touched.

## Frontend (Phase 4)

### Two themes

The landing, auth and 404 pages use a dark theme: `ink-*` surfaces with teal, cyan and
indigo `glow-*` accents. The product app uses the light Phase 1 tokens, and the
temporary workspace page already does. `useDocumentMeta(title, theme)` sets
`data-theme` on `<html>`, so the browser's background and form controls match each page.

### Routes

| Path                                               | Guard                      | Page                            |
| -------------------------------------------------- | -------------------------- | ------------------------------- |
| `/`                                                | –                          | Landing (eagerly bundled)       |
| `/login`, `/register`                              | `GuestOnly`                | Auth forms (lazy)               |
| `/dashboard`, `/dashboard/complaints/:complaintId` | `RequireAuth role=citizen` | Workspace (Phase 5 replaces it) |
| `/admin`                                           | `RequireAuth role=admin`   | Workspace (Phase 6 replaces it) |
| `*`                                                | –                          | 404                             |

### Auth state on the client

- **Startup:** `AuthProvider` starts in `loading` if a token is stored and calls
  `GET /auth/me`. The role comes from that response; the token itself is never decoded
  in the browser. Without a token it starts as `anonymous`.
- **`RequireAuth`:**
  - shows a spinner while `loading`, so the login page never flashes
  - sends anonymous users to `/login` with `state.from`
  - sends a user with the wrong role to their own home
- **`GuestOnly`** is the only place that redirects after login or registration. It sends the
  user back to `state.from` if their role may open it, otherwise to `HOME_BY_ROLE`. The
  forms only update auth state, so there's no race between two redirects.
- **Session expiry:** the Axios interceptor clears the token on a 401 for any request that
  carried one, then fires `civictrack:unauthorized`. The provider resets to `anonymous`
  and shows a toast, and the guards redirect to `/login`.

### Motion (CSS only, no animation library)

- **Entrances:** `animate-rise-in` with inline `animationDelay` staggers.
- **Ambient loops:** `float`, `drift`, `pulse-ring` and `dash`, each 2.6–18 s and limited
  to transform and opacity.
- **Scroll reveals:** `<Reveal>` uses `useInView` (an IntersectionObserver that fires once)
  to toggle `data-revealed`, and the `reveal` utility does the transition.
- **Reduced motion:** the `prefers-reduced-motion` media query stops all loops and shows
  revealed content immediately. `useCountUp` jumps straight to its final value.

### Dev verification scripts (`client/scripts/`)

These need the dev servers running and use a local Chrome, with no dependencies:

- `browser-check.mjs`: screenshots at 1440, 1024, 768 and 390px, plus a log of console errors.
- `e2e-check.mjs`: real register, login and logout, the route guards, token persistence,
  the mobile menu and keyboard behaviour. It creates one `e2e-*@example.test` citizen and
  deletes it afterwards.

## Citizen app (Phase 5)

### Routes

`/dashboard` is a layout route: `RequireAuth role=citizen` and then `AppShell` (sidebar, mobile
drawer and content container). The pages are code-split and render into the shell's `<Outlet>`:

| Path                                 | Page                 | API                                                                             |
| ------------------------------------ | -------------------- | ------------------------------------------------------------------------------- |
| `/dashboard`                         | Overview             | 4× `GET /complaints/my?limit=1[&status]` for counts, plus `?limit=5` for recent |
| `/dashboard/report`                  | Report form          | `POST /complaints` (JSON, or multipart with `image`)                            |
| `/dashboard/complaints`              | List                 | `GET /complaints/my` with page, filter, search and sort params                  |
| `/dashboard/complaints/:complaintId` | Details and timeline | `GET /complaints/my/:id` (404 if missing or not owned)                          |

### Data fetching

- `hooks/useQuery.ts` is a small fetch hook. Each request gets an `AbortController`, which is
  aborted when its inputs change or the page unmounts, and a result is kept only if its own
  signal wasn't aborted. Loading is derived from whether the stored result belongs to the
  current request, so `setState` is never called synchronously in an effect.
- `features/complaints/complaintApi.ts` holds every complaint request. Pages never call Axios directly.
- **Statistics:** four parallel `limit=1` requests read `meta.total`. Promise.allSettled means a
  failed count shows as "—" (unavailable), never as 0. The total has no status filter, so it
  includes rejected complaints.

### URL state (My Complaints)

`?q=&status=&category=&sort=&page=` is the single source of truth.

- `parseListView` sanitises the URL (invalid values fall back to defaults); `toSearchParams` leaves defaults out.
- Filter changes push a history entry, so Back and Forward step through filters. Search
  keystrokes replace the current entry after a 300 ms debounce, so typing doesn't add one entry per pause.
- A page number past the end jumps to the last page.
- Detail links pass `state.from`, so "Back" returns to the same filtered page.

### Submission

1. Client validation mirrors the server's zod rules.
2. A ref lock blocks double submits. This works only within the tab; there is no server-side idempotency key.
3. The request goes as JSON without a photo, or multipart with one; the browser sets the boundary.
4. Upload progress (0–100%) is shown separately from "Saving your report…", which lasts until the 201 response arrives.
5. Errors map to fields (422), the photo field (400/413) or form-level messages (502/503/429).
6. A request with no response at all is not retried; the user is told to check My complaints first.
7. On success the page shows the server's `complaintId`. Navigating away is guarded with
   `useBlocker` (in-app) and `beforeunload` (reload or close) while the form has unsaved input.

### Test data isolation

`client/scripts/citizen-e2e.mjs` runs against dev servers started with
`MONGODB_DB_NAME=civictrack_smoke` and `CLOUDINARY_FOLDER=civictrack-smoke`.
`server/tests/smoke/citizenFixtures.ts` refuses to run against any other database, and it wipes only
that database and the `civictrack-smoke/` folder.

## Extensibility for later versions

`statusHistory` entries and a services layer give clear hook points for email or
real-time notifications (emit on status change), duplicate detection (run in the
create-complaint service) and geolocation (add a GeoJSON field with a `2dsphere` index)
without changing the routes.
