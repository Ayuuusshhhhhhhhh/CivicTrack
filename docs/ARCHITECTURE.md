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

## Extensibility for later versions

`statusHistory` entries and a services layer give clear hook points for email or
real-time notifications (emit on status change), duplicate detection (run in the
create-complaint service) and geolocation (add a GeoJSON field with a `2dsphere` index)
without changing the routes.
