// Read-only verification of a Stripe test Checkout and its downstream Saga state.
const [bookingId, paymentId] = process.argv.slice(2);
const password = process.env.AERO_TEST_SEED_PASSWORD;
const base = process.env.AERO_TEST_BASE_URL || 'http://localhost';
if (!password || !bookingId || !paymentId) {
  throw new Error('Usage: AERO_TEST_SEED_PASSWORD=... node verify-stripe-e2e.js <bookingId> <paymentId>');
}

async function json(response, label) {
  const body = await response.json();
  if (!response.ok || body.success === false) {
    throw new Error(`${label}: HTTP ${response.status}, ${body.error?.code || 'UNKNOWN'}`);
  }
  return body.data;
}

async function main() {
  const login = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'passenger1@aero.test', password }),
  });
  await json(login, 'Login');
  const cookie = login.headers.getSetCookie().map(line => line.split(';', 1)[0]).join('; ');
  if (!cookie.includes('aero_access_token=')) throw new Error('Missing access cookie');
  const get = async (path, label) => json(await fetch(base + path, { headers: { Cookie: cookie } }), label);
  const payment = await get(`/api/v1/payments/${paymentId}`, 'Payment');
  const booking = await get(`/api/v1/bookings/${bookingId}/status`, 'Booking Saga');
  const tickets = await get(`/api/v1/tickets?page=1&pageSize=100&flightId=f1b2c3d4-0000-0000-0000-000000000123`, 'Tickets');
  const issued = (tickets.items || []).filter(ticket => ticket.bookingId === bookingId && ticket.status === 'ISSUED');
  const mailpit = await fetch(process.env.AERO_TEST_MAILPIT_URL || 'http://127.0.0.1:8025/api/v1/messages?limit=100');
  if (!mailpit.ok) throw new Error(`Mailpit: HTTP ${mailpit.status}`);
  const mail = await mailpit.json();
  const emailFound = (mail.messages || []).some(message => message.Subject?.includes(`Your AERO e-ticket - ${bookingId}`));
  const adminLogin = await fetch(`${base}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@aero.test', password }),
  });
  await json(adminLogin, 'Admin login');
  const adminCookie = adminLogin.headers.getSetCookie().map(line => line.split(';', 1)[0]).join('; ');
  const from = process.env.AERO_TEST_REPORT_FROM || new Date(Date.now() - 86400000).toISOString();
  const to = process.env.AERO_TEST_REPORT_TO || new Date(Date.now() + 86400000).toISOString();
  const revenue = await json(await fetch(`${base}/api/v1/reports/revenue?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&groupBy=day`,
    { headers: { Cookie: adminCookie } }), 'Analytics revenue');
  const revenueItems = revenue.items || [];
  const result = { bookingId, paymentId, paymentStatus: payment.status,
    bookingStatus: booking.bookingStatus, issuedTickets: issued.length,
    emailFound, revenueDays: revenueItems.length };
  console.log(JSON.stringify(result));
  if (payment.status !== 'COMPLETED' || booking.bookingStatus !== 'CONFIRMED'
    || issued.length !== 1 || !emailFound || revenueItems.length === 0) process.exitCode = 2;
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
