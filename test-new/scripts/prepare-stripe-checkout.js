// Creates a fresh local test booking and a real Stripe test-mode Checkout Session.
// Requires AERO_TEST_SEED_PASSWORD in the process environment; never prints cookies or credentials.
const crypto = require('node:crypto');

const base = process.env.AERO_TEST_BASE_URL || 'http://localhost';
const password = process.env.AERO_TEST_SEED_PASSWORD;
const flightId = process.env.AERO_TEST_FLIGHT_ID || 'f1b2c3d4-0000-0000-0000-000000000123';
if (!password) throw new Error('AERO_TEST_SEED_PASSWORD is required');

let cookie = '';
let csrf = '';

async function request(method, url, body, headers = {}) {
  const response = await fetch(base + url, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(csrf && !['GET', 'HEAD'].includes(method) ? { 'X-CSRF-Token': csrf } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  const payload = await response.json();
  if (!response.ok || payload.success === false) {
    throw new Error(`${method} ${url}: HTTP ${response.status}, ${payload.error?.code || 'UNKNOWN'}: ${payload.message || ''}`);
  }
  return { payload, response };
}

async function main() {
  const login = await request('POST', '/api/v1/auth/login', {
    email: 'passenger1@aero.test', password,
  });
  const cookies = login.response.headers.getSetCookie().map(line => line.split(';', 1)[0]);
  const values = Object.fromEntries(cookies.map(line => {
    const index = line.indexOf('=');
    return [line.slice(0, index), line.slice(index + 1)];
  }));
  if (!values.aero_access_token || !values.aero_csrf_token) throw new Error('Login did not issue auth/CSRF cookies');
  cookie = cookies.join('; ');
  csrf = values.aero_csrf_token;

  const seats = (await request('GET', `/api/v1/flights/${flightId}/seats?includeTemporaryLocks=true`)).payload.data.items;
  const seat = seats.find(item => item.status === 'AVAILABLE' && !item.temporarilyLocked);
  if (!seat) throw new Error(`No available seat on flight ${flightId}`);
  const lock = (await request('POST', '/api/v1/seats/locks', {
    flightId, seatNumbers: [seat.seatNumber], sessionId: crypto.randomUUID(),
  })).payload.data;
  const booking = (await request('POST', '/api/v1/bookings', {
    flightId, seatLockId: lock.lockId,
    passengers: [{ fullName: 'Stripe E2E Test Passenger',
      identityDocument: `079${String(Date.now()).slice(-9)}` }],
  })).payload.data;
  const bookingId = booking.id || booking.bookingId;
  if (!bookingId) throw new Error('Booking response has no ID');
  if (process.argv.includes('--booking-only')) {
    console.log(JSON.stringify({ bookingId, flightId, seatNumber: seat.seatNumber }, null, 2));
    return;
  }
  const payment = (await request('POST', '/api/v1/payments', {
    bookingId, method: 'STRIPE',
  }, { 'Idempotency-Key': crypto.randomUUID() })).payload.data;
  const checkout = new URL(payment.checkoutUrl);
  if (checkout.protocol !== 'https:' || checkout.hostname !== 'checkout.stripe.com') {
    throw new Error('Stripe did not return a hosted Checkout URL');
  }
  if (process.argv.includes('--compensation')) {
    await request('POST', `/api/v1/payments/${payment.paymentId}/cancel`, {
      reason: 'Stripe E2E compensation verification',
    });
    let state;
    let seatState;
    for (let attempt = 0; attempt < 15; attempt++) {
      state = (await request('GET', `/api/v1/bookings/${bookingId}/status`)).payload.data;
      const currentSeats = (await request('GET', `/api/v1/flights/${flightId}/seats?includeTemporaryLocks=true`)).payload.data.items;
      seatState = currentSeats.find(item => item.seatNumber === seat.seatNumber);
      if (state.bookingStatus === 'PAYMENT_FAILED' && seatState?.status === 'AVAILABLE' && !seatState.temporarilyLocked) break;
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
    const result = { bookingId, paymentId: payment.paymentId, flightId,
      seatNumber: seat.seatNumber, bookingStatus: state.bookingStatus,
      seatStatus: seatState?.status, seatTemporarilyLocked: seatState?.temporarilyLocked };
    console.log(JSON.stringify(result, null, 2));
    if (state.bookingStatus !== 'PAYMENT_FAILED' || seatState?.status !== 'AVAILABLE' || seatState.temporarilyLocked) process.exitCode = 2;
    return;
  }
  console.log(JSON.stringify({ bookingId, paymentId: payment.paymentId,
    flightId, seatNumber: seat.seatNumber, expiresAt: payment.expiresAt,
    checkoutUrl: checkout.toString() }, null, 2));
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
