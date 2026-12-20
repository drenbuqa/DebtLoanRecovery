# DLR

Debt-collection dashboard: `api/` (NestJS + Prisma + PostgreSQL on Neon), `web/` (Next.js). **Live production system used by the company** — pushing to `main` may deploy; never run destructive DB commands or migrations against production without the owner's explicit OK; test on a scratch copy.

Business rules (promises, activities, payments, agreements, roles) are in `docs/BUSINESS_LOGIC.md` — read it first and keep it updated when logic changes. Promise logic lives in one place: `api/src/promises/promise-logic.ts`.
