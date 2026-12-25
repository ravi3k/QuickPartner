# Home Sathi — System Architecture & Production Roadmap

## Brand Identity
- **Name**: Home Sathi
- **Tagline**: Your Home. Our Responsibility.
- **Palette**: Primary `#176B45`, Secondary `#DDF3E6`, Background `#FAFAF7`, Ink `#202923`, Accent `#F4A261`

## Interactive Workspace Overview
This repository delivers a runnable full-stack **Home Sathi** ecosystem uniting three role-specific interfaces backed by one validated Express API (`server.ts`):
1. **Customer Application** (`src/components/customer/*`): Browse-before-login service catalogue, multi-service cart, real-time availability check, instant/scheduled/recurring booking engine, OTP tracking, SOS safety trigger, photo evidence consent, coupons, referrals, memberships, and phone OTP login.
2. **Professional Partner Application** (`src/components/professional/*`): Partner registration/KYC onboarding, admin-approval lock on live jobs, online/offline availability switch, OTP-verified visit execution (`Start OTP` & `Completion OTP`), transparent payout ledger, and welfare reporting.
3. **Admin Operations Dashboard** (`src/components/admin/*`): Executive KPIs, revenue chart, live dispatch queue, configurable weighted Smart Professional Matching Engine, manual assignment override with immutable audit trail, KYC approval desk, live service pricing/toggle management, refunds, complaints, coupons, and CSV export.

## Production Monorepo Blueprint
For multi-app deployment with Expo EAS, Vercel, and Supabase:
- `apps/customer-app` — React Native + Expo Router + NativeWind
- `apps/professional-app` — React Native + Expo Router + NativeWind
- `apps/admin-dashboard` — React + Vite + Tailwind CSS
- `packages/shared-types` — Domain interfaces (`src/types/homesathi.ts`)
- `supabase/migrations/001_initial_schema.sql` — 28 normalized PostgreSQL tables with RLS
- `supabase/seed.sql` — Initial launch categories, zones, and offers

## Security & Operational Guarantees
- Never expose `RAZORPAY_KEY_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, or admin passcodes to frontend code.
- Server computes all pricing, coupons, GST, and partner payouts authoritatively.
- Strict 13-status booking state machine with immutable history and audit logs.
- Constant-time OTP verification (`crypto.timingSafeEqual`) protects visit start/completion and login codes.
- Unapproved professionals cannot go online or accept live customer jobs.
- Location visibility is gated to active assigned bookings only.
