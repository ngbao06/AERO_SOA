// Read-only Stripe test Checkout lookup. Never prints the secret key or customer details.
const fs = require('node:fs');
const sessionId = process.argv[2];
const listWebhooks = sessionId === '--webhooks';
if (!listWebhooks && !/^cs_test_[A-Za-z0-9]+$/.test(sessionId || '')) throw new Error('Expected a Stripe test Checkout Session ID or --webhooks');
const config = fs.readFileSync('.env', 'utf8');
const match = config.match(/^STRIPE_SECRET_KEY=(.+)$/m);
const secret = match?.[1]?.trim().replace(/^['"]|['"]$/g, '');
if (!secret?.startsWith('sk_test_')) throw new Error('Stripe test secret is missing from .env');

async function main() {
  const response = await fetch(listWebhooks ? 'https://api.stripe.com/v1/webhook_endpoints?limit=100'
    : `https://api.stripe.com/v1/checkout/sessions/${sessionId}`, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`Stripe HTTP ${response.status}: ${body.error?.code || 'UNKNOWN'}`);
  if (listWebhooks) {
    console.log(JSON.stringify((body.data || []).map(item => ({ id: item.id, url: item.url,
      status: item.status, enabledEvents: item.enabled_events })), null, 2));
    return;
  }
  console.log(JSON.stringify({ id: body.id, status: body.status, paymentStatus: body.payment_status,
    clientReferenceId: body.client_reference_id, paymentIntent: body.payment_intent,
    amountTotal: body.amount_total, currency: body.currency }, null, 2));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
