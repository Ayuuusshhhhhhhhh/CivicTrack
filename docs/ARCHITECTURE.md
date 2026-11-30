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

## Extensibility for later versions

`statusHistory` entries and a services layer give clear hook points for email or
real-time notifications (emit on status change), duplicate detection (run in the
create-complaint service) and geolocation (add a GeoJSON field with a `2dsphere` index)
without changing the routes.
