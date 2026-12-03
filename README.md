<img src="assets/icon.svg" width="64" height="64" alt="">

# SortedNow

Electrical and plumbing services platform. pnpm + Turborepo monorepo.

| Path | What | Port |
|---|---|---|
| `apps/platform` | Customer and engineer web app (Next.js) | 3001 |
| `apps/admin` | Admin panel (Next.js) | 3002 |
| `apps/api` | Hono API, MongoDB, Better Auth, Socket.IO | 3000 |
| `packages/api` | API client, endpoints, types | |
| `packages/ui` | Shared components | |

## Setup

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/platform/.env.example apps/platform/.env.local
cp apps/admin/.env.example apps/admin/.env.local
pnpm dev
```

The API needs MongoDB (a local server or Atlas). Without `NEXT_PUBLIC_API_URL`, the web apps use `http://localhost:3000`.

## Commands

`pnpm build`, `pnpm typecheck`, `pnpm test`, `pnpm start`, `pnpm --filter platform dev`

## Deploy

- Web: one Vercel project each, root directory `apps/platform` or `apps/admin`.
- API: `Dockerfile` and `render.yaml` at the repo root.

API reference: [API.md](API.md), live docs at `/docs`.
