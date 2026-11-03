const http = require('http');

const port = Number(process.env.MOCK_PROVIDER_PORT || 1080);
const signature = process.env.MOCK_PROVIDER_SIGNATURE || 'local-test-provider-signature';

function respond(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 1024 * 1024) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch (error) { reject(error); } });
    req.on('error', reject);
  });
}

function safeCallbackUrl(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('callbackUrl must use HTTP(S)');
  if (!['localhost', '127.0.0.1', 'gateway', 'host.docker.internal'].includes(url.hostname)) {
    throw new Error('callbackUrl host is not allowed by the local mock');
  }
  return url;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/health') return respond(res, 200, { status: 'UP' });
  if (req.method !== 'POST' || !['/payments/success', '/payments/failure'].includes(req.url)) {
    return respond(res, 404, { error: 'Not found' });
  }

  try {
    const input = await readJson(req);
    const callbackUrl = safeCallbackUrl(input.callbackUrl);
    const success = req.url.endsWith('/success');
    const callbackBody = {
      paymentId: input.paymentId,
      bookingId: input.bookingId,
      providerTransactionId: input.providerTransactionId,
      responseCode: success ? '00' : '51',
      status: success ? 'SUCCESS' : 'FAILED',
      message: success ? 'Payment completed' : 'Insufficient funds'
    };
    const callback = await fetch(callbackUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Provider-Signature': signature },
      body: JSON.stringify(callbackBody)
    });
    const callbackText = await callback.text();
    if (!callback.ok) return respond(res, 502, { forwarded: false, callbackStatus: callback.status, callbackBody: callbackText });
    return respond(res, 200, { forwarded: true, scenario: success ? 'PAYMENT_SUCCESS' : 'INSUFFICIENT_FUNDS', callbackStatus: callback.status });
  } catch (error) {
    return respond(res, 400, { error: error.message });
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Payment provider mock listening at http://localhost:${port}`);
});
