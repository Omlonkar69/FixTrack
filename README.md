# FixTrack — Electronic Repair Shop Management & Customer Tracking System

FixTrack is a full-stack repair workshop management system built for small-to-medium electronic repair shops. It replaces fragile paper registers and untracked counter drop-offs with physical sticker IDs, photo intake, a strict 4-stage workflow, automated pickup policy reminders, dual allowlist-restricted authentication, and a zero-login public tracking page for customers.

---

## Problem Statement

Electronic repair shops routinely deal with operational headaches that cost time, parts, and customer trust:

- **Unreadable or lost tickets:** Writing database IDs or messy names on tape leads to mixed-up devices. FixTrack auto-generates short sequential sticker IDs (`FIX-101`, `FIX-102`, ...) via an atomic MongoDB `Counter` collection and pairs every drop-off with a device photo.
- **Unaccountable helper drop-offs:** Devices accepted by shop helpers can sit unnoticed in a corner. Every intake logs `registeredBy`, pins unreviewed staff entries (`isAcknowledgedByAdmin: false`) at the top of the Admin Dashboard, and alerts admins after 24 hours untouched.
- **Pricing privacy leaks:** Customers should see their single lump-sum repair quote, never internal part costs or labor markups. Public tracking strictly omits `partCost`, `laborCost`, `registeredBy`, and internal IDs.
- **Forgotten market parts:** Repairs stall when technicians lose track of which exact part is needed. FixTrack tracks `waitingForParts` and `partNeeded` directly inside `REPAIRING` and aggregates them into a **Market Parts List**.
- **Uncollected shelf clutter:** Fixed or declined devices pile up indefinitely. Entering `PICKUP` automatically sets a **30-day pickup deadline** with daily reminders that stop after 30 days (marking `isPolicyExpired: true`) or upon delivery.
- **Zero-login customer transparency:** Customers check real-time repair progress using only their Ticket ID and Phone Number—no account signup required.

---

## Architecture Overview & Tech Stack

### Tech Stack
- **Database:** MongoDB + Mongoose
- **Backend (`/server`):** Node.js, Express 5, JWT (`jsonwebtoken`), `bcryptjs`, `google-auth-library`, `zod`, `multer`, `node-cron`, `nodemailer`
- **Frontend (`/client`):** React 19 (Vite), Tailwind CSS v4, React Router 7, Axios, `@react-oauth/google`
- **Testing:** Jest + Supertest

### Repair Workflow (4 Active Stages + Closed State)

```mermaid
flowchart LR
  COLLECTION["COLLECTION (Intake + Photo)"] --> CHECKUP["CHECKUP (Diagnosis & Quote)"]
  CHECKUP -->|"Customer accepts"| REPAIRING["REPAIRING (Optional: waitingForParts)"]
  CHECKUP -->|"Customer declines (DECLINED)"| PICKUP["PICKUP (30-Day Window Starts)"]
  REPAIRING -->|"Repair complete (REPAIRED)"| PICKUP
  PICKUP -->|"Handover + Paid"| DELIVERED["DELIVERED (Closed)"]
```

- Repair jobs are **never hard-deleted**; every transition is enforced server-side and recorded in `statusHistory`.
- Dual authentication supports both seeded email/password login (`bcryptjs`) and allowlist-restricted Google Sign-In (`google-auth-library`). Both issue the same unified FixTrack JWT (`Authorization: Bearer <token>`).
- **Closed signup:** There is no public `/api/auth/register` endpoint.

### Repository Layout

```text
/
├── AGENTS.md
├── README.md
├── server/
│   ├── .env.example
│   ├── package.json
│   ├── uploads/                    # Local device photo storage (served at /uploads)
│   ├── tests/
│   │   └── fixtrack.test.js        # Jest + Supertest integration suite
│   └── src/
│       ├── app.js                  # Express app, CORS, COOP, routes, error handler
│       ├── server.js               # DB bootstrap, HTTP listener, cron startup
│       ├── seed.js                 # Idempotent demo seed script
│       ├── config/                 # db.js, googleAuth.js
│       ├── models/                 # Counter, User, RepairJob, Notification
│       ├── controllers/            # auth, job, notification
│       ├── routes/                 # auth, job, track, notification, admin
│       ├── middleware/             # auth, upload (multer), errorHandler
│       ├── validators/             # Zod schemas
│       ├── services/               # notificationService.js
│       ├── jobs/                   # reminderCron.js (daily at 09:00)
│       └── utils/                  # apiError.js, auth.js
└── client/
    ├── .env.example
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── main.jsx                # Conditional GoogleOAuthProvider wrapper
        ├── App.jsx                 # React Router routes + role guards
        ├── api/axios.js            # Axios client + Bearer + 401 handler
        ├── context/AuthContext.jsx # Auth state, email/Google login, hydration
        ├── components/             # Navbar, ProtectedRoute, StickerModal, NotificationBell, etc.
        ├── pages/                  # TrackPage, LoginPage, IntakePage, DashboardPage, JobDetailPage
        └── utils/formatters.js     # Currency, date, countdown, status helpers
```

---

## Setup Instructions

### Prerequisites
- Node.js 20+ (developed with Node 24)
- MongoDB (local instance or MongoDB Atlas URI)

### 1. Backend Setup (`/server`)

```bash
cd server
npm install
cp .env.example .env
```

Edit `server/.env`:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `PORT` | No | Express port (defaults to `5000`). |
| `MONGO_URI` | Yes | MongoDB connection string (e.g., `mongodb://127.0.0.1:27017/fixtrack`). |
| `CLIENT_URL` | Yes | Allowed CORS origin(s), comma-separated (e.g., `http://localhost:5173`). |
| `JWT_SECRET` | Yes | Long random string used to sign FixTrack JWTs. |
| `JWT_EXPIRES_IN` | No | JWT expiry (defaults to `7d`). |
| `GOOGLE_CLIENT_ID` | No | Optional Google OAuth 2.0 Web Client ID. Leave blank to disable Google Sign-In. |
| `ALLOWED_ADMIN_EMAILS` | No | Comma-separated lowercase emails auto-provisioned as `admin` on Google Sign-In. |
| `ALLOWED_STAFF_EMAILS` | No | Comma-separated lowercase emails auto-provisioned as `staff` on Google Sign-In. |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` | No | Optional SMTP credentials for email alerts via `nodemailer`. |

Seed the database (idempotent — safe to re-run without overwriting linked `googleId` values or modified jobs):

```bash
npm run seed
```

#### Seeded Demo Credentials

| Role | Email | Password | Access |
| :--- | :--- | :--- | :--- |
| Admin | `admin@fixtrack.com` | `Admin@123` | Full access (`/dashboard`, `/intake`, `/jobs/:id`) |
| Staff | `staff@fixtrack.com` | `Staff@123` | Quick Intake only (`/intake`) |

Seeded jobs `FIX-101` through `FIX-104` cover:
- `FIX-101`: `COLLECTION` (backdated 2 days ago to test untouched >24h alerts, unacknowledged staff drop-off)
- `FIX-102`: `CHECKUP` (diagnosis and quote ready)
- `FIX-103`: `REPAIRING` (`waitingForParts: true`, appears in Market Parts List)
- `FIX-104`: `PICKUP` (ready 5 days ago, 30-day countdown active)

Start the API server:

```bash
npm run dev   # watches with node --watch
# or
npm start
```

### 2. Frontend Setup (`/client`)

```bash
cd client
npm install
cp .env.example .env
```

Edit `client/.env`:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_API_URL` | Yes | Backend API base URL (e.g., `http://localhost:5000/api`). |
| `VITE_GOOGLE_CLIENT_ID` | No | Optional Google OAuth Web Client ID. Leave blank to run email/password only; the UI hides `<GoogleLogin />` gracefully and skips `<GoogleOAuthProvider>`. |

Start the Vite dev server or build for production:

```bash
npm run dev
# Production build
npm run build
```

### 3. Running Backend Integration Tests

```bash
cd server
npm test
```

---

## API Reference

All API responses use `{ "success": true, "data": ... }` or `{ "success": false, "message": "...", "errors"?: [...] }`.

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check (`{ status: 'ok' }`). |
| `POST` | `/api/auth/login` | Public | Email/password login (`bcryptjs`). Returns FixTrack JWT + safe user profile. |
| `POST` | `/api/auth/google` | Public (Allowlist) | Verifies Google ID token server-side; rejects with `503` if unconfigured, `401` if invalid, `403` if unverified/deactivated/mismatched/unlisted. |
| `GET` | `/api/auth/me` | Authenticated | Returns the signed-in user's safe profile. |
| `POST` | `/api/jobs` | `admin`, `staff` | Creates a repair job via `multipart/form-data` (`devicePhoto` JPEG/PNG/WebP, max 5MB). Auto-assigns `FIX-xxx` ID and logs `COLLECTION` in `statusHistory`. |
| `GET` | `/api/jobs` | `admin` | Lists jobs. Query filters: `status`, `unacknowledged=true`, `overdue=true`, `stale=true`, `search`. |
| `GET` | `/api/jobs/parts-list` | `admin` | Market Shopping List: jobs with `status === 'REPAIRING'` and `waitingForParts === true`. |
| `GET` | `/api/jobs/:id` | `admin` | Full job details (populated `registeredBy` and `statusHistory.updatedBy`) + notifications. |
| `PATCH` | `/api/jobs/:id/acknowledge` | `admin` | Marks a staff drop-off as acknowledged (`isAcknowledgedByAdmin: true`). |
| `PATCH` | `/api/jobs/:id/quote` | `admin` | Updates `diagnosedIssue`, `partCost`, `laborCost` (auto-calculates `totalQuote`), `estimatedCompletionDate`, `waitingForParts`, and `partNeeded`. |
| `PATCH` | `/api/jobs/:id/status` | `admin` | Strictly transitions `COLLECTION → CHECKUP → REPAIRING \| PICKUP → DELIVERED`; moving to `PICKUP` sets `readyAt`, `pickupDeadline` (+30d), and `repairOutcome` (`DECLINED` / `REPAIRED`). |
| `GET` | `/api/track/:ticketId?phone=...` | Public | Customer status lookup. Returns **only** safe public fields (`totalQuote` lump sum, no `partCost`, `laborCost`, or `registeredBy`). Returns `404` on mismatch. |
| `GET` | `/api/notifications` | `admin` | Latest `ADMIN` notifications and `unreadCount`. |
| `PATCH` | `/api/notifications/:id/read` | `admin` | Marks an `ADMIN` notification as read (`404` for non-admin notifications). |
| `POST` | `/api/admin/run-reminders` | `admin` | Manually triggers `runDailyReminders({ force: true })` and returns delivery counts. |

---

## Known Limitations

- **Local file storage for photos:** Uploaded device images are saved to `server/uploads/` via `multer` diskStorage and served statically from `/uploads`. Production deployments on ephemeral filesystems should swap this for object storage (e.g., S3 or Cloudinary).
- **Simulated SMS / WhatsApp delivery:** Customer pickup reminders and admin untouched-device alerts are persisted as in-app `Notification` records and optionally emailed via `nodemailer` when SMTP variables are configured. No live SMS/WhatsApp provider is integrated.
- **Single-shop timezone:** The `node-cron` schedule (`0 9 * * *`) and daily reminder calendar-day deduplication run in the server's local timezone.
- **Manual payment confirmation:** Marking a job `DELIVERED` with `paymentStatus: 'PAID'` records offline handover payment; no online payment gateway is included.
- **Self-contained integration test store:** `server/tests/fixtrack.test.js` runs against the real Express app, middleware, validators, JWT/bcrypt logic, and Mongoose models backed by an in-memory persistence adapter so `npm test` passes consistently even without a running MongoDB daemon.
- **Windows Application Control note:** On Windows machines enforcing strict Application Control policies, Vite's native Rollup addon (`rollup.win32-x64-msvc.node`) may be blocked during `client` `npm run build` unless permitted by system policy.
