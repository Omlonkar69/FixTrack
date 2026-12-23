# Project: FixTrack — Electronic Repair Shop Management & Customer Tracking System

## Tech Stack (Strict)
- **Database:** MongoDB + Mongoose
- **Backend:** Node.js, Express.js, JWT (`jsonwebtoken`), `bcryptjs`, `google-auth-library`, `zod` (validation), `multer` (photo uploads), `node-cron` (daily reminders), `nodemailer` (optional email)
- **Frontend:** React.js (Vite), Tailwind CSS, React Router, Axios, `@react-oauth/google`
- **Testing:** Jest + Supertest (backend integration tests)

## Architecture Rules
- Root structure: `/server` (Express API) and `/client` (React Vite app).
- Backend structure: `src/config/`, `src/models/`, `src/controllers/`, `src/routes/`, `src/middleware/`, `src/validators/`, `src/services/`, `src/jobs/`, `src/utils/`, `uploads/`.
- All API responses must follow a consistent JSON format: `{ success: true, data: ... }` or `{ success: false, message: "...", errors?: [...] }`.
- Never expose `password` or `googleId` in any API response.
- Never expose `partCost`, `laborCost`, `registeredBy`, or internal admin notes on any public customer endpoint.
- Always use a centralized Express error handler that cleanly formats Zod errors, Mongoose validation errors, duplicate key errors (11000), Multer file errors, JWT errors (`JsonWebTokenError`, `TokenExpiredError`), and invalid ObjectIds (`CastError`).
- Do not hard-delete repair jobs; use status transitions and audit history (`statusHistory`).

## Authentication & Access Rules
- **Dual Auth:** Support seeded email/password login (`bcryptjs`) AND Google Sign-In ID-token verification (`google-auth-library`). Both flows issue the same unified FixTrack JWT (`Authorization: Bearer <token>`).
- **Closed Signup (Allowlist Only):** Do NOT add a public `/api/auth/register` endpoint. Google Sign-In is restricted to existing users or emails listed in `ALLOWED_ADMIN_EMAILS` / `ALLOWED_STAFF_EMAILS`; reject unrecognized or unverified Google accounts with `403`.
- **Optional Google Config:** Keep `GOOGLE_CLIENT_ID` (server) and `VITE_GOOGLE_CLIENT_ID` (client) optional so reviewers can run and test the entire app using only the seeded demo credentials without configuring Google Cloud Console.

## Domain Rules (Never Violate)
1. **Roles:** `admin` (shop owners — full access) and `staff` (shop helper — Quick Intake only). Customers use a public `/track` page with no login.
2. **4-Stage Workflow + Closed State:** `COLLECTION` -> `CHECKUP` -> `REPAIRING` -> `PICKUP` -> `DELIVERED`.
   - From `CHECKUP`, a job can move to `REPAIRING` (customer agrees) OR directly to `PICKUP` with `repairOutcome: "DECLINED"` (customer rejects quote).
   - From `REPAIRING`, a job moves to `PICKUP` with `repairOutcome: "REPAIRED"`.
   - Market parts needed are tracked via `waitingForParts` and `partNeeded` inside `REPAIRING` (no separate 5th active stage).
   - From `PICKUP`, a job moves to `DELIVERED` once handed over and paid.
3. **Physical Sticker ID & Photo Intake:** Capture a device photo via `multer` and auto-generate short sequential IDs (`FIX-101`, `FIX-102`, etc.) using an atomic MongoDB `Counter` collection—never ask staff to write MongoDB `_id` on a sticker. Track `registeredBy` automatically from the logged-in JWT.
4. **30-Day Pickup Policy & Daily Reminders:** Entering `PICKUP` sets `readyAt = now` and `pickupDeadline = now + 30 days`. Run daily `node-cron` reminders for customers with uncollected `PICKUP` devices (stopping after 30 days or delivery) and for admins with untouched `COLLECTION` devices older than 24 hours, plus a manual admin trigger endpoint for testing.
