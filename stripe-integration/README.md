# Zavelyn — Standalone Stripe Payments Integration

Standalone Stripe Payments service (Hosted **Checkout Sessions** + **Webhooks**) kept completely separate from the LIVE Shopify storefront (`tryzavelyn.com`).

## Architecture
- `server.mjs`: Express API exposing:
  - `GET /api/config` — Account status & publishable key.
  - `POST /api/create-checkout-session` — Creates a Stripe Hosted Checkout Session (supports USD/AUD, quantity, shipping address collection).
  - `GET /api/session-status?session_id=...` — Verifies completed checkout session.
  - `POST /api/webhook` — Verifies `stripe-signature` via raw body and handles `checkout.session.completed`, `payment_intent.succeeded`, `payment_intent.payment_failed`.
- `public/`: Standalone test checkout UI (`index.html`, `success.html`, `cancel.html`).
- `verify_stripe.mjs`: End-to-end API smoke test against your Stripe account.

## Local Quickstart
```powershell
cd stripe-integration
npm install
npm start
# Open http://localhost:4242
```

## Webhook Testing (Stripe CLI)
```powershell
stripe listen --forward-to localhost:4242/api/webhook
# Copy the returned whsec_... into STRIPE_WEBHOOK_SECRET in ../.env
```

## Going Live Checklist
1. Complete business verification on Stripe Dashboard (`acct_1UnWu9LlRmgVXJxz`, currently `AU` / `details_submitted: false`).
2. Replace `STRIPE_PUBLISHABLE_KEY` (`pk_live_...`), `STRIPE_SECRET_KEY` (`sk_live_...`), and `STRIPE_WEBHOOK_SECRET` (`whsec_...`) in `.env` (never commit `.env`).
3. When ready to connect to `tryzavelyn.com`, either connect Stripe via **Shopify Admin → Settings → Payments** or add a Shopify Admin Draft Order / Order creation call inside the `checkout.session.completed` webhook handler.
