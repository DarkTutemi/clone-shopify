import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import Stripe from 'stripe';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load workspace root .env first, then local .env if present
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '.env'), override: true });

const SECRET_KEY = process.env.STRIPE_SECRET_KEY;
const PUBLISHABLE_KEY = process.env.STRIPE_PUBLISHABLE_KEY;
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || '';
const PORT = Number(process.env.STRIPE_PORT || 4242);
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;

if (!SECRET_KEY) {
  console.error('Missing STRIPE_SECRET_KEY in .env');
  process.exit(1);
}

const stripe = new Stripe(SECRET_KEY);
const app = express();

// 1. Webhook endpoint MUST receive raw body BEFORE express.json()
app.post('/api/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    if (WEBHOOK_SECRET) {
      event = stripe.webhooks.constructEvent(req.body, sig, WEBHOOK_SECRET);
    } else {
      event = JSON.parse(req.body.toString('utf8'));
      console.warn('[Stripe Webhook] Running without STRIPE_WEBHOOK_SECRET verification (dev only).');
    }
  } catch (err) {
    console.error('[Stripe Webhook] Signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      console.log('[Stripe] Payment succeeded:', {
        session_id: session.id,
        amount_total: session.amount_total,
        currency: session.currency,
        customer_email: session.customer_details?.email,
        payment_status: session.payment_status
      });
      // Future hook: create order in Shopify / fulfillment system when ready
      break;
    }
    case 'payment_intent.succeeded': {
      const pi = event.data.object;
      console.log('[Stripe] PaymentIntent succeeded:', pi.id, pi.amount, pi.currency);
      break;
    }
    case 'payment_intent.payment_failed': {
      const pi = event.data.object;
      console.log('[Stripe] PaymentIntent failed:', pi.id, pi.last_payment_error?.message);
      break;
    }
    default:
      console.log('[Stripe] Event received:', event.type);
  }

  res.json({ received: true });
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 2. Public config for frontend
app.get('/api/config', async (_req, res) => {
  try {
    const account = await stripe.accounts.retrieve();
    res.json({
      publishableKey: PUBLISHABLE_KEY,
      mode: SECRET_KEY.startsWith('sk_live_') ? 'live' : 'test',
      accountId: account.id,
      country: account.country,
      defaultCurrency: account.default_currency,
      chargesEnabled: account.charges_enabled,
      detailsSubmitted: account.details_submitted
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Create Hosted Stripe Checkout Session (recommended best-practice flow)
app.post('/api/create-checkout-session', async (req, res) => {
  try {
    const {
      productName = 'Zavelyn Test Order',
      unitAmountCents = 4999,
      quantity = 1,
      currency = 'usd',
      customerEmail
    } = req.body || {};

    const qty = Math.max(1, Math.min(20, Number(quantity) || 1));
    const amount = Math.max(50, Number(unitAmountCents) || 4999);

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      automatic_payment_methods: undefined,
      line_items: [
        {
          price_data: {
            currency: String(currency).toLowerCase(),
            product_data: {
              name: String(productName)
            },
            unit_amount: amount
          },
          quantity: qty
        }
      ],
      shipping_address_collection: {
        allowed_countries: ['US', 'CA', 'AU', 'GB']
      },
      ...(customerEmail ? { customer_email: customerEmail } : {}),
      success_url: `${BASE_URL}/success.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${BASE_URL}/cancel.html`
    });

    res.json({ id: session.id, url: session.url });
  } catch (err) {
    console.error('[Stripe Checkout] Error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// 4. Inspect Checkout Session status after redirect
app.get('/api/session-status', async (req, res) => {
  try {
    const sessionId = req.query.session_id;
    if (!sessionId) return res.status(400).json({ error: 'Missing session_id' });
    const session = await stripe.checkout.sessions.retrieve(String(sessionId));
    res.json({
      id: session.id,
      status: session.status,
      payment_status: session.payment_status,
      amount_total: session.amount_total,
      currency: session.currency,
      customer_email: session.customer_details?.email || null
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`[Zavelyn Stripe Standalone] Running at ${BASE_URL} (mode=${SECRET_KEY.startsWith('sk_live_') ? 'LIVE' : 'TEST'})`);
});
