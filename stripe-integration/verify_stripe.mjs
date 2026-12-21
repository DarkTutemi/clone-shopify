import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import Stripe from 'stripe';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

const account = await stripe.accounts.retrieve();
const session = await stripe.checkout.sessions.create({
  mode: 'payment',
  line_items: [
    {
      price_data: {
        currency: 'usd',
        product_data: { name: 'Zavelyn Stripe Sandbox Verification Item' },
        unit_amount: 4999
      },
      quantity: 1
    }
  ],
  success_url: 'http://localhost:4242/success.html?session_id={CHECKOUT_SESSION_ID}',
  cancel_url: 'http://localhost:4242/cancel.html'
});

console.log(JSON.stringify({
  account_id: account.id,
  country: account.country,
  default_currency: account.default_currency,
  charges_enabled: account.charges_enabled,
  details_submitted: account.details_submitted,
  test_checkout_session_id: session.id,
  test_checkout_url: session.url,
  payment_status: session.payment_status
}, null, 2));
