# Storefront (React) for the Commerce API

React 18 + TypeScript + Vite + Tailwind + React Router + TanStack Query. It talks only to the Laravel API (no other backend).
It includes your **"Shop the look" shoppable runway**, the supplied Roundneckng branding and model photography, light/dark themes, and a small **admin screen to build looks** (upload photo, click to place pins).

## Run it

```bash
npm install
copy .env.example .env        # Windows (use cp on Mac/Linux)
# edit .env: VITE_API_BASE_URL=http://localhost:8000/api/v1  (your Laragon/artisan serve URL + /api/v1)
npm run dev                   # http://localhost:3000
```

In the API's `.env` make sure the storefront URL is allowed (this is why the first request sometimes fails with a CORS error):

```
FRONTEND_URL=http://localhost:3000
CORS_ALLOWED_ORIGINS=http://localhost:3000
```
Then `php artisan config:clear`. Run the API with `php artisan serve` (and `php artisan queue:work`).

Other scripts: `npm run build` (production bundle in `dist/`), `npm test` (27 tests), `npm run typecheck`.

## Environment variables
| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API base URL including `/api/v1` |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth *Web client ID* (same as `GOOGLE_CLIENT_ID` on the API). Empty = the Google button is hidden |
| `VITE_ACCENT` | Accent colour |

## What is built
**Storefront:** home with the runway, featured products, journal teasers · shop with search, URL-driven filters, facets (size/colour swatches, categories, price), sorting, pagination · product page (variant picker with sold-out/unavailable states, gallery per variant, reviews, related, SEO + JSON-LD, handles renamed-slug redirects) · cart drawer + page with coupons and stock warnings · **checkout** (guest or signed-in, saved addresses, live shipping options for the address, payment methods, Paystack redirect, bank-transfer flow) · order page (polls until the Paystack webhook marks it paid, bank details with copy buttons and countdown, proof-of-payment upload and re-upload after rejection, timeline, shipments with tracking links, cancel, invoice, "create an account" for guests) · track-order page · sign up / sign in / Google / forgot + reset password / verify-email notice · account (orders, addresses, profile, password, devices, delete account) · blog + static pages · support chat widget · cookie-consent + privacy-friendly analytics events · currency switcher.

**Admin (`/admin`):** staff sign-in (with 2FA code step) and the **Looks editor**. Everything else in the dashboard (orders, products, analytics...) is **not** built in this project yet; use the API/Postman collection or ask for the next phase.

## The runway ("Shop the look")
A full-height line-up of model cut-outs. Each look has numbered pins on the garments, a product panel ("In this look" on desktop, a rounded sheet on phones: *The City Edit, 3 pieces*), an Instagram credit, arrows, a progress bar, swipe and keyboard support.

The supplied model sheets are split into individual, transparent poses and used as a looping 27-pose runway when no looks have been configured yet. The theme toggle is available in the header and remembers the shopper's choice.

Display styles can be switched at any time using the runway controls:
- **Gallery Arc:** full-height side poses turn gently around the selected look; farther poses recede with a soft blur.
- **Catwalk Cinema:** a front-facing runway with a receding line-up and a peek at the next pose.
- **Editorial Trio:** three full-height, evenly spaced front-facing looks with no overlapping or shrinking.
- Panel corner radius (0-40 px)

### Create your looks
1. Sign in at `/admin/login` with your staff account (needs `looks.manage`; the Owner has it).
2. **Looks > New**, add a title (e.g. *The City Edit*) and the Instagram handle.
3. Upload the model photo. Best results: a **tall transparent PNG/WebP cut-out**, one person per photo, feet at the very bottom of the image, roughly the same framing for every look (e.g. 1000 x 2400 px).
4. **Click on a garment** to drop a numbered pin, then search and pick the product it links to. Drag pins to fine-tune; optionally edit the pill text. Pins are stored as percentages of the photo, so they stay put on every screen size.
5. Save. The look appears on the home page. Reorder with the arrows. Edit the heading/subtitle/styles in the *Runway section* card.

Products must be **active** to appear. A product with one variant gets a one-tap **+** button; a product with options sends the shopper to its page to choose.

## Project layout
```
src/lib/        api client (headers, tokens, errors), types, money, analytics, storage
src/context/    Store (currency), Auth, Cart, Toast providers
src/components/ Header, CartDrawer, ProductCard, ChatWidget, runway/Runway.tsx ...
src/pages/      Home, Shop, Product, Cart, Checkout, Order, Track, Auth, Account, Content
src/admin/      AdminShell (login + guard), LooksEditor
src/test/       vitest + Testing Library (api client, runway, checkout)
```

## Rules the code follows (from the API)
- Money is an **integer in minor units**; `formatMoney` uses each currency's decimals. The client never sends a price.
- Guest cart token (`X-Cart-Token`) and guest order tokens are kept in `localStorage` and sent automatically. `X-Currency` and `X-Session-Id` are sent on every call.
- An order is only shown as paid once the **API says so** (the Paystack redirect alone proves nothing); the order page polls for up to two minutes.
- 401 clears the session and sends the user to sign in; field errors are shown under inputs; business errors (`code`) show as a message.

## Deploy
`npm run build`, then serve `dist/` from any static host (Netlify, Vercel, Cloudflare Pages, nginx). It is a single-page app: configure the host to fall back to `index.html` for unknown paths. Set the three `VITE_*` variables at build time and add the final domain to `CORS_ALLOWED_ORIGINS` / `FRONTEND_URL` on the API.

## Known limits
- **I could not open it in a real browser** while building. The code compiles, builds, and its logic is covered by 25 automated tests (jsdom), but expect some visual polish tweaks (spacing, runway scale on your actual photos) once you see it.
- Client-side rendered (SPA): page titles/meta are set in the browser. For best SEO on the storefront, add prerendering/SSR later.
- No i18n (English UI), no wishlist, and Paystack uses the redirect checkout (not the inline popup).
