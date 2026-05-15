# SortedNow — Project Handover

## Overview

SortedNow is a home services platform connecting homeowners with verified field service professionals (engineers/workers). It consists of:

- **Backend** — Hono.js REST API (Node.js), MongoDB, Better Auth, Paystack
- **Frontend (Platform)** — Next.js 15 app for homeowners and professionals (`sortednow/apps/platform`)
- **Frontend (Admin)** — Next.js 15 admin dashboard (`sortednow/apps/admin`)
- **Shared packages** — `@sortednow/ui` (component library), `@sortednow/api` (axios client + endpoints)

---

## Repositories

| Repo | URL |
|------|-----|
| Backend | https://github.com/IncalaCode/Electrical-and-Plumbing-Services-backend- |
| Frontend (monorepo) | https://github.com/DikshantJangra/sortednow |

---

## Tech Stack

### Backend
- **Runtime**: Node.js with Hono.js
- **Database**: MongoDB (via native driver, no Mongoose)
- **Auth**: Better Auth with admin plugin, session stored in `session` collection
- **Payments**: Paystack (subscription + wallet top-up)
- **Email**: Brevo (transactional emails)
- **File uploads**: Uppy/Transloadit
- **Logging**: Pino logger
- **Deployment**: Render (`render.yaml` in root)

### Frontend
- **Framework**: Next.js 15 (App Router, Turbopack)
- **Monorepo**: Turborepo
- **Styling**: Tailwind CSS
- **State/Data**: TanStack Query (React Query)
- **Auth client**: Better Auth client
- **UI**: Custom `@sortednow/ui` package (Skeleton, Button, Input, cn, etc.)
- **Icons**: react-icons (HiOutline*)
- **Toast**: Sonner
- **Deployment**: Vercel (`sortednow.vercel.app`)

---

## Project Structure

```
/ (backend root)
├── src/
│   ├── controllers/         # All route handlers
│   │   ├── user.controller.ts
│   │   ├── booking.controller.ts
│   │   ├── subscription.controller.ts
│   │   ├── wallet.controller.ts
│   │   ├── complaint.controller.ts
│   │   ├── engineer/
│   │   │   ├── admin.controller.ts
│   │   │   └── booking.controller.ts
│   │   └── auth/
│   │       └── better-auth.ts
│   ├── middleware/
│   │   ├── auth.ts           # Checks c.get('user') is set
│   │   └── session.ts        # Resolves user from cookie OR Bearer token
│   ├── lib/
│   │   ├── paystack.ts       # Paystack service (initializePayment, verify, etc.)
│   │   ├── email/brevo.ts    # Email sending
│   │   └── cron.ts           # Subscription auto-renewal cron
│   ├── db/
│   │   ├── index.ts          # MongoDB connection
│   │   └── seed.ts           # Admin + test user + categories seeder
│   └── routes/
│       ├── api.ts            # All /api/* routes
│       └── admin.ts          # All /api/admin/* routes

sortednow/ (frontend monorepo)
├── apps/
│   ├── platform/             # Homeowner + professional app
│   │   └── src/
│   │       ├── app/          # Next.js App Router pages
│   │       ├── features/     # Feature-based components
│   │       ├── hooks/api-hooks.ts   # All React Query hooks
│   │       ├── components/layout/sidebar.tsx
│   │       └── lib/auth-client.ts
│   └── admin/                # Admin dashboard
│       └── src/
│           ├── app/(dashboard)/
│           │   ├── professionals/page.tsx
│           │   ├── subscriptions/page.tsx
│           │   ├── bookings/
│           │   ├── complaints/
│           │   ├── verification/
│           │   └── wallet/
│           └── hooks/api-hooks.ts
└── packages/
    ├── ui/                   # Shared component library
    └── api/
        ├── client.ts         # Axios instance with Bearer token interceptor
        └── endpoints.ts      # All API endpoint constants
```

---

## Authentication

- Better Auth handles sessions via cookies (browser) and Bearer tokens (API clients)
- Token stored in `localStorage` as `auth_token` and cookie as `auth_token`
- Session middleware (`src/middleware/session.ts`) tries cookie first, then Bearer token
- Bearer token lookup: finds session in `session` collection by `token` field, then finds user by `id` (NOT `_id`)
- Admin routes check `user.role === 'admin'`

---

## User Roles

| Role | Description |
|------|-------------|
| `user` / `Hire a professional` | Homeowner — can book, subscribe, use wallet |
| `worker` / `Work as a Professional` | Professional/Engineer — can receive bookings, no subscription |
| `admin` | Admin dashboard access |

---

## Key Collections (MongoDB)

| Collection | Description |
|------------|-------------|
| `user` | Better Auth users (id is string UUID) |
| `session` | Better Auth sessions (token field used for Bearer auth) |
| `engineers` | Engineer profiles (linked by `userId`) |
| `bookings` | Service bookings |
| `subscriptions` | User subscription records |
| `categories` | Service categories (id, name, description) |
| `services` | Sub-services under categories (categoryId FK) |
| `wallets` | User wallets |
| `transactions` | Wallet transactions |
| `complaints` | User complaints |
| `chats` / `messages` | Chat system |

---

## Subscription System

- Plans: `basic` (₦7,500), `standard` (₦15,000), `premium` (₦50,000) — 30 days each
- Flow:
  1. User clicks plan on landing page → redirected to `/subscriptions?plan=basic`
  2. Subscriptions page calls `POST /api/subscriptions/subscribe` with `{ planId }`
  3. Backend initializes Paystack payment, returns `authorizationUrl`
  4. User redirected to Paystack checkout
  5. After payment, Paystack redirects to `FRONTEND_URL/subscriptions?reference=xxx`
  6. Frontend calls `GET /api/subscriptions/verify/:reference`
  7. Backend verifies with Paystack, activates subscription
- Auto-renewal cron runs hourly (`src/lib/cron.ts`)
- Subscriptions are hidden from engineer/worker role in sidebar

---

## Professionals (Admin)

- Listed from `/api/admin/users` filtered by `role === 'worker' || 'engineer'`
- Engineer profile enriched server-side with `categoryName` (resolved from categories collection)
- Status derived from `engineerProfile.verificationStatus` + `isBanned`
- Pagination: 10 per page, filters: search, category, status (active/pending/rejected/suspended)

---

## Environment Variables (Backend)

```
MONGODB_URI=
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=
PAYSTACK_SECRET_KEY=
FRONTEND_URL=http://localhost:3001
BREVO_API_KEY=
ADMIN_EMAIL=
ADMIN_PASSWORD=
NODE_ENV=production
```

---

## Known Issues / Recent Fixes

- `booking.engineerIds` can be `undefined` on old bookings — guarded with `?.length`
- Session middleware was querying `{ _id: userId }` instead of `{ id: userId }` — fixed
- `useMySubscription` hook was returning `{ subscription: null }` object as truthy — fixed with `??`
- Hydration mismatch on subscriptions page caused by `typeof window !== 'undefined'` — replaced with `useSearchParams()`
- Category field in engineer profile stores ID not name — backend now resolves `categoryName` in `getAllUsers` and `getUserById`

---

## Deployment

- **Backend**: Render (auto-deploy from main branch) — `render.yaml` in root
- **Frontend**: Vercel (auto-deploy from main branch of sortednow repo)
- **Admin**: Vercel (`vercel.json` in `apps/admin`)
