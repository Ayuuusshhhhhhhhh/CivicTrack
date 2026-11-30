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
        ├── main.tsx, App.tsx
        ├── styles/         design tokens (Tailwind v4 @theme)
        ├── lib/            axios instance, cn(), formatters
        ├── components/
        │   ├── ui/         Button, Input, Badge, Card, Dialog, Toast, Skeleton…
        │   └── layout/     MarketingLayout, DashboardLayout, Sidebar
        ├── features/       auth, complaints, admin (API calls, hooks, components)
        ├── pages/          route-level screens
        ├── routes/         router config, ProtectedRoute, RoleRoute
        └── types/          shared TypeScript types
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

## Extensibility for later versions

`statusHistory` entries and a services layer give clear hook points for email or
real-time notifications (emit on status change), duplicate detection (run in the
create-complaint service) and geolocation (add a GeoJSON field with a `2dsphere` index)
without changing the routes.
