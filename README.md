# UptimeOS

**Find Parts. Restart Production.**

UptimeOS is an emergency industrial spare-parts discovery and procurement platform that connects factories facing production downtime with nearby suppliers, dealers, distributors, and repair shops — without requiring suppliers to upload or expose their complete inventory.

---

## Core Workflow

1. **ParchiScan & Human Approval** — Upload or capture handwritten/printed maintenance slips (*parchis*), crop or rotate images, extract structured part specs with server-side Gemini Vision OCR, review uncertain fields flagged instead of guessed, and explicitly approve specs before dispatch (manual entry fallback included).
2. **Progressive Supplier Matching** — Suppliers register business details, service radius, categories, and general parts they deal in. Requests dispatch in targeted Wave 1 / Wave 2 alerts ranked by category, keyword/part number overlap, distance, and measurable reliability.
3. **Original Parchi Verification** — Matched suppliers can inspect the authorized request-specific maintenance slip, confirm specifications, or flag mismatches (e.g., `6205` vs `6206`) for buyer resolution.
4. **Offer Comparison & Atomic Reservation** — Offers are blocked unless stock availability is confirmed. Buyers compare offers side-by-side (never auto-selected). Selecting an offer triggers an atomic supplier stock-confirmation lock to prevent double-booking, with automatic fallback if a reservation fails.
5. **Private Request Chat & Auto-Purge** — Request-specific buyer–supplier channels keep phone numbers private and support text plus voice notes (capped at 60 seconds). Conversations lock upon completion and permanently purge messages/voice attachments while preserving official transaction records separately.
6. **QR Digital Gate Pass** — Dual-party collection agreement activates a server-verified QR gate pass. Redeeming the pass records the completed transaction and closes associated chat threads.
7. **Supporting Capabilities** — Measurable Supplier Trust Score (never fabricated when history is empty), labelled Downtime Cost Estimator (`hourly loss × hours`), IndiaMART external search fallback with unverified disclaimer, and role-based Admin moderation console.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons, `qrcode`
- **Backend:** Express (`server.ts`), TypeScript (`tsx`)
- **Database:** PostgreSQL (Cloud SQL) with Drizzle ORM (`src/db/schema.ts`, 19 normalized tables)
- **Authentication:** Firebase Authentication (Google Sign-In) with server-side `firebase-admin` token verification and role-based access control
- **AI / OCR:** `@google/genai` (server-side `/api/parchi/extract`)

---

## Project Structure

```text
├── server.ts                  # Express API server, RBAC guards, Gemini OCR route, Vite middleware
├── src/
│   ├── App.tsx                # Auth shell, live Cloud SQL workspace, labelled Demo Sandbox
│   ├── components/
│   │   ├── LandingPage.tsx
│   │   ├── OnboardingView.tsx
│   │   ├── ParchiScanner.tsx
│   │   ├── BuyerDashboard.tsx
│   │   ├── SupplierDashboard.tsx
│   │   ├── AdminDashboard.tsx
│   │   ├── ChatPanel.tsx
│   │   └── QrCodeDisplay.tsx
│   ├── db/
│   │   ├── schema.ts          # Normalized Drizzle PostgreSQL schema (19 tables)
│   │   ├── index.ts           # PostgreSQL connection pool
│   │   ├── queries.ts         # Transactional queries, matching, QR verification, chat purge
│   │   └── drizzle.config.ts
│   ├── lib/
│   │   ├── uptimeLogic.ts     # Isomorphic matching, trust score, validation, SHA-256 helpers
│   │   ├── uptimeLogic.test.ts# Pure-logic unit tests (node:test)
│   │   ├── demoStore.ts       # Clearly labelled local sample data for Demo Sandbox
│   │   ├── firebase.ts        # Client Firebase Auth initialization
│   │   └── firebase-admin.ts  # Server Firebase Admin SDK initialization
│   ├── middleware/
│   │   └── auth.ts            # Bearer token verification & DB user attachment
│   └── types/
│       └── uptime.ts
└── .env.example               # Placeholder environment variable template
```

---

## Environment Variables

Configure secrets via environment variables (never commit real credentials):

| Variable | Required For | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Live ParchiScan OCR | Server-side Gemini API key for `/api/parchi/extract` |
| `SQL_HOST` | Live Database | PostgreSQL host |
| `SQL_USER` | Live Database | PostgreSQL username |
| `SQL_PASSWORD` | Live Database | PostgreSQL password |
| `SQL_DB_NAME` | Live Database | PostgreSQL database name |
| `GATE_PASS_SECRET` | Production QR Pass | Stable server secret for deterministic QR token HMAC derivation |
| `APP_URL` | Hosted URL | Public application base URL |

---

## Scripts

```bash
# Install dependencies
npm install

# Run full-stack development server (port 3000)
npm run dev

# Run pure-logic unit tests
npx tsx --test src/lib/uptimeLogic.test.ts

# Type check
npm run lint

# Build frontend production bundle
npm run build

# Start server
npm start
```

---

## Demo Sandbox vs. Live Mode

- **Demo Sandbox (Sample Data):** Accessible from the landing page (or via `?autostart=1`) to preview Buyer, Supplier, and Admin flows locally without external credentials. All sample data is clearly labelled and runs in-memory in the browser.
- **Live Mode:** Sign in with Google to persist accounts, requests, offers, reservations, transactions, and audit logs to PostgreSQL and run server-side Gemini Vision OCR on uploaded maintenance slips.
