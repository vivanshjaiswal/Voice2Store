# Voice2Store

**Your Business. Your Voice. Your Website.**

Voice2Store is an AI-powered website builder for small Indian retail shops. An owner describes the shop by voice or text (English, Hindi or Hinglish). An AI interviewer extracts structured business data, asks only for what is missing, and fills one of four predefined storefront templates. The owner then edits, adds products and publishes to a public URL (`/s/<slug>`) with a WhatsApp button and a printable QR code.

> Core rule: the AI never produces HTML or code. It returns **JSON**, which is validated and sanitised on the server, stored in MongoDB and rendered by fixed React components.

---

## What is implemented (and what is not)

| Area | Status |
|---|---|
| Landing page (hero, interactive sample demo, how it works, categories, template showcase, features, informational pricing, FAQ, footer) | ✅ |
| Email + password auth: bcrypt hashing, JWT in an httpOnly cookie (Bearer header also accepted), protected routes, profile | ✅ |
| Dashboard: list, status, last updated, preview, edit, publish/unpublish, delete with confirmation, empty state | ✅ |
| Voice builder: Web Speech API (en-IN / hi-IN), recording indicator, editable transcript, text fallback, unsupported-browser notice | ✅ |
| AI interview: extraction, follow-up questions in the user's language, memory of collected info, skip optional questions, progress checklist | ✅ live LLM |
| Generation: content, SEO, colours, template auto-selection, products with descriptions | ✅ live LLM |
| Anti-hallucination: phone and price kept only if those digits appear in the user's own words | ✅ |
| Four distinct templates (Electronics, Grocery, Clothing, Bakery), each with its own layout and typography | ✅ |
| Editor: live preview using the real renderer, mobile/desktop toggle, saved vs unsaved state, reset, Ctrl+S, template/colours/sections (show, hide, reorder), hours, SEO | ✅ |
| Section regeneration (hero, about, contact, SEO, colours, product descriptions) | ✅ |
| AI improvement assistant (whitelisted config changes only) | ✅ |
| Product CRUD, INR price, availability, order, image upload (JPG/PNG/WebP ≤ 5 MB, magic-byte check) | ✅ |
| Publishing: slug validation and uniqueness, public route, draft privacy, unpublish, QR code (PNG download), WhatsApp share | ✅ |
| Local SEO: `<title>`, meta description, Open Graph, canonical, JSON-LD `Store`, `/api/public/sitemap.xml` | ✅ (client-rendered, see limitations) |
| Completeness score (based on provided info, never presented as a ranking) | ✅ |
| **Mock AI mode** (`AI_MODE=mock`, or automatic fallback when the live AI fails); always labelled "Demo mode" in the UI | ✅ |
| Server-side speech-to-text fallback (e.g. Whisper) | ❌ Not built. Unsupported browsers fall back to typing |
| Checkout / payments, custom domains, subdomains | ❌ Out of MVP scope |

## Architecture

```
Browser (React 19 + TS + Vite + Tailwind)
  ├─ Landing · Auth · Dashboard · Builder · Editor · /s/:slug (public)
  └─ components/storefront/*  ← one renderer for preview, public site and landing examples
        │  fetch /api/* (same-origin, httpOnly JWT cookie)
FastAPI backend
  ├─ middleware: body-size limit, CORS, central 422/500 handlers, rate limits (auth, AI, uploads)
  ├─ routers/     auth · builder · websites · products(+uploads/files) · public
  ├─ services/
  │    ai_provider.py   AIProvider abstraction → LiveProvider (LLM, JSON only) | MockProvider (rule-based)
  │    mock_ai.py       deterministic extraction / content / assistant rules
  │    website_service  field rules, merge+validation, template choice, completeness, whitelist
  │    validation.py    phone/time/slug/colour/URL checks, HTML/script stripping, grounding checks
  │    storage.py       object storage client (images)
  └─ MongoDB: users · customers · websites · products · generation_sessions · orders · payment_events · files
```

**Data flow:** mic → Web Speech API → editable transcript → `POST /builder/sessions/:id/messages` → AI returns JSON `extracted` + `reply` → server validates and grounds it → merges into `collected` → computes missing fields → next question → … → `POST /generate` → AI content JSON → validation → `Website` (draft) + `Product`s → editor → `PATCH` → `POST /publish` → `GET /public/sites/:slug`.

**Why not Node/Express?** This build runs on the stack this hosting platform provides: FastAPI (Python) + React/TypeScript + MongoDB. The layering is the same as the brief: routers ≈ routes/controllers, services, models (Pydantic ≈ Zod), middleware.

## Database schema (MongoDB)

- `users` — seller identity (`id`, unique `email`, bcrypt hash, `created_at`)
- `customers` — separate customer identity (`id`, unique `email`, bcrypt hash, session version, optional profile fields)
- `websites` — `id`, `owner_id` (indexed with `updated_at`), `schema_version: 1`, `slug` (unique when set), `status` (`draft|published`), `template`, `business {name, category, description, phone, whatsapp, email, address{line,city,state,pincode}, language}`, `hours {open, close, holidays[]}`, `content {hero_heading, tagline, about, contact_text, cta_label, offer_text}`, `theme {primary_color, accent_color}`, `sections [{type, visible}]` (array order = page order), `seo {title, description}`, `ai_mode`, timestamps
- `products` — `id`, `website_id` + `display_order` (indexed), `owner_id`, `name`, `description`, `price` (INR, nullable for drafts), `unit`, `category`, `image_url`, `available`
- `generation_sessions` — `id`, `owner_id`, `messages[]`, `collected` (merged facts), `skipped[]`, `answered[]`, `current_field`, `status`, `website_id`, `ai_mode`, `transcript`
- `files` — upload records (`owner_id`, `storage_path`, `content_type`, `size`, `is_deleted`)
- `orders` — authenticated `customer_id`, store ID, immutable item name/unit/price snapshots, delivery data, totals in paise, payment and fulfillment states, response deadline
- `payment_events` — unique Razorpay webhook event IDs for duplicate prevention

**Tenant isolation:** every private query filters on `{"id": …, "owner_id": <from JWT>}` inside the database query. Another owner's record returns 404, so its existence is not leaked. The public endpoint returns only `published` sites and strips `owner_id`.

## API (all under `/api`)

| Method & path | Auth | Purpose |
|---|---|---|
| `POST /auth/register`, `POST /auth/login`, `POST /auth/logout` | – | Account and session cookie |
| `GET /auth/me`, `PATCH /auth/me`, `GET /auth/session` | ✓ / ✓ / – | Profile; `session` returns `{user: null}` instead of 401 |
| `POST /builder/sessions`, `GET /builder/sessions/:id` | ✓ | Interview session |
| `POST /builder/sessions/:id/messages` `{text, source}` | ✓ | One interview turn (AI) |
| `POST /builder/sessions/:id/skip` | ✓ | Skip the current optional question |
| `POST /builder/sessions/:id/generate` | ✓ | Create the draft website + products (AI) |
| `GET /websites`, `GET/PATCH/DELETE /websites/:id` | ✓ | Manage websites |
| `POST /websites/:id/regenerate` `{section}` | ✓ | Section suggestion → returned as dotted-path `changes` |
| `POST /websites/:id/assistant` `{command}` | ✓ | Whitelisted config changes |
| `GET /websites/:id/completeness` | ✓ | Readiness checklist |
| `GET /slugs/check?slug=&website_id=` | ✓ | Slug availability |
| `POST /websites/:id/publish` `{slug}`, `POST /websites/:id/unpublish` | ✓ | Publishing |
| `GET/POST /websites/:id/products`, `PATCH/DELETE /products/:id` | ✓ | Products |
| `GET /seller/orders`, `GET /seller/orders/summary` | ✓ | Seller-scoped order queue, fulfillment counts, and received sales totals |
| `PATCH /seller/orders/:id/status` `{status}` | ✓ | Validated fulfillment status transition for an order in the owner's stores |
| `POST /seller/orders/:id/collect-cod` | ✓ | Record cash received once a delivered COD order is paid |
| `POST /customers/register`, `POST /customers/login`, `POST /customers/logout` | – | Separate customer accounts and customer session cookie |
| `GET /customers/session`, `GET/PATCH /customers/me` | customer cookie | Customer session and profile |
| `POST /customers/forgot-password`, `POST /customers/reset-password` | – | Generic response and single-use emailed reset link |
| `GET /customers/me/orders`, `GET /customers/me/orders/:id` | customer cookie | Customer-owned order history and details |
| `POST /orders` | customer cookie | Server-priced order creation; rejects closed stores and unauthenticated requests |
| `POST /orders/:id/access` | customer cookie + order token | Customer-owned order retrieval |
| `POST /payments/razorpay/create-order`, `POST /payments/razorpay/verify` | customer cookie + order token | Backend-created Razorpay payment and verified capture |
| `POST /payments/razorpay/webhook` | webhook signature | Razorpay event verification and idempotent processing |
| `POST /uploads/image` (multipart `file`) | ✓ | Product image upload → `{url}` |
| `GET /files/:path` | – | Serves product images (public by design, UUID paths) |
| `GET /public/sites/:slug`, `GET /public/sitemap.xml`, `GET /health` | – | Public storefront data, sitemap, health + AI mode |

## Environment variables

See `backend/.env.example`, `frontend/.env.example` and the table in **SETUP_WINDOWS.md**. Set `PUBLIC_APP_URL` to the deployed frontend origin for reset links and `VITE_API_URL` to the backend `/api` base URL for the frontend build.
- AI: `AI_MODE=live|mock`, `AI_PROVIDER=openai|gemini|anthropic`.
- Storage: `STORAGE_PROVIDER=local|cloudinary`.

**Guides:** [SETUP_WINDOWS.md](SETUP_WINDOWS.md) for local VS Code setup, [DEPLOYMENT.md](DEPLOYMENT.md) for Vercel + Render + Atlas + Cloudinary.

## Local setup (Windows PowerShell) — full guide in SETUP_WINDOWS.md

```powershell
# backend
cd backend
python -m venv .venv; .\.venv\Scripts\Activate.ps1
pip install -r requirements-local.txt
copy .env.example .env   # then edit values
uvicorn server:app --reload --port 8001

# frontend (new terminal)
cd frontend
yarn install
yarn dev                 # http://localhost:3000, proxies /api → :8001
```

Use `AI_MODE="mock"` to demo the whole flow with no AI key.

## Tests

```powershell
cd backend; .\.venv\Scripts\python.exe -m pytest
cd frontend; yarn vitest run; yarn typecheck; yarn build
```

Backend test modules cover:
- registration, login and logout
- validation and duplicate emails
- protected routes
- tenant isolation across websites, products and publishing
- edit validation and sanitisation
- product CRUD and the image URL allow-list
- upload type rejection
- publish and unpublish, slug uniqueness and reserved slugs
- public access and draft privacy
- owner edits being reflected publicly, and the sitemap
- completeness scoring
- builder generate and skip rules
- anti-hallucination grounding
- the assistant whitelist
- Hinglish mock extraction
- falling back to mock when the AI fails or the key is missing
- rejection of malformed AI JSON
- AI provider selection, missing keys and provider HTTP errors
- local storage round-trip and path-traversal blocking
- Cloudinary request signing
- Customer login/session separation, authenticated checkout, reset-link secrecy and order isolation
- Order snapshots, status transitions, expiration, paid-order review, and COD collection
- Razorpay signature and payment-confirmation behavior

## Known limitations

- SEO tags are set client-side (React 19 hoisting). Google renders JS, but some social-preview bots don't, so Open Graph previews may be generic. A server-rendered `/s/:slug` would fix this.
- The Web Speech API works best in Chrome and Edge. Hindi accuracy varies, which is why the transcript is editable. There is no server STT fallback yet.
- The rate limiter is in-memory (per process). It should move to Redis for multiple instances.
- Opening-hours supports a single daily window plus weekly closed days, not per-day schedules.
- Razorpay Checkout remains disabled in the storefront pending a deployed sandbox checkout/webhook verification. Set test credentials and verify the full flow before enabling online checkout.
- Password recovery email uses the provider selected by `EMAIL_PROVIDER` (Apps Script by default). Order notifications remain on Resend through `RESEND_API_KEY` and `EMAIL_FROM`. Customer reset links also need `PUBLIC_APP_URL`. Resend's onboarding sender only reaches its permitted verified test recipient. Order email delivery is best-effort and does not alter persisted order/payment records.
- WhatsApp remains a customer handoff. The app cannot verify that the customer sent the message or that the seller accepted the order.
- Seller response deadlines are enforced by the backend worker and atomic Mongo updates; displayed countdowns and notifications use browser polling.

## Roadmap

Server STT fallback · server-side rendered storefront for OG previews · per-day hours · subdomain/custom-domain routing (the slug model already isolates sites) · analytics · multiple staff per shop · product variants and units.
