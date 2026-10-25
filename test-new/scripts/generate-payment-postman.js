const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const folders = [];

function event(listen, exec) {
  return { listen, script: { type: 'text/javascript', exec } };
}

function request({ kind, status, error, internal = false, name, method, url, token, body, headers = [], requires = [], pre = [], tests = [] }) {
  const needed = [...new Set([...(token ? [token] : []), ...requires])];
  const prerequisite = needed.length ? [
    `const requiredNames = ${JSON.stringify(needed)};`,
    'const missingNames = requiredNames.filter((name) => !pm.environment.get(name) && !pm.collectionVariables.get(name));',
    'if (missingNames.length) {',
    '  const reason = `PREREQUISITE MISSING: ${missingNames.join(", ")}; request skipped; collection continues`;',
    '  console.error(reason);',
    '  pm.collectionVariables.set("lastSkippedPrerequisite", reason);',
    '  pm.execution.skipRequest();',
    '}'
  ] : [];
  const requestHeaders = [{ key: 'Accept', value: 'application/json', type: 'text' }, ...headers];
  if (token) requestHeaders.push({ key: 'Authorization', value: `Bearer {{${token}}}`, type: 'text' });
  if (body !== undefined) requestHeaders.push({ key: 'Content-Type', value: 'application/json', type: 'text' });
  const item = {
    name: `[${kind}]${internal ? '[INTERNAL]' : ''}[${status}]${error ? `[ERR:${error}]` : ''} ${name}`,
    request: {
      method,
      header: requestHeaders,
      ...(body !== undefined ? { body: { mode: 'raw', raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } } : {}),
      url
    }
  };
  if (prerequisite.length || pre.length || tests.length) {
    item.event = [
      ...((prerequisite.length || pre.length) ? [event('prerequest', [...prerequisite, ...pre])] : []),
      ...(tests.length ? [event('test', tests)] : [])
    ];
  }
  return item;
}

function folder(name, item) { folders.push({ name, item }); }

function tokenTests(tokenName, role, userIdName) {
  return [
    'if (pm.response.code === 200) {',
    '  const data = pm.response.json().data;',
    `  pm.environment.set("${tokenName}", data.accessToken);`,
    `  pm.environment.set("${userIdName}", data.user.id);`,
    '  pm.environment.set("token", data.accessToken);',
    '  pm.test("Login returns expected role and token pair", function () {',
    '    pm.expect(data.accessToken).to.be.a("string").and.not.empty;',
    '    pm.expect(data.refreshToken).to.be.a("string").and.not.empty;',
    `    pm.expect(data.user.role).to.eql("${role}");`,
    '  });',
    '}'
  ];
}

function savePayment(variable) {
  return [
    'if (pm.response.code === 201) {',
    '  const data = pm.response.json().data;',
    `  if (data && data.paymentId) pm.environment.set("${variable}", data.paymentId);`,
    '}'
  ];
}

const idempotency = (variable) => [{ key: 'Idempotency-Key', value: `{{${variable}}}`, type: 'text' }];
const createBody = (method = 'BANK_TRANSFER') => ({ bookingId: '{{pendingBookingId}}', method });

folder('00 - Health check and run initialization', [
  request({
    kind: 'NORMAL', status: 200, name: 'Gateway health before Payment tests', method: 'GET', url: '{{baseUrl}}/health',
    pre: [
      'const runUuid = pm.variables.replaceIn("{{$guid}}");',
      'const compact = runUuid.replace(/-/g, "");',
      'pm.collectionVariables.set("paymentRunUuid", runUuid);',
      'pm.collectionVariables.set("createIdempotencyKey", `create-${runUuid}`);',
      'pm.collectionVariables.set("cancelIdempotencyKey", `cancel-${pm.variables.replaceIn("{{$guid}}")}`);',
      'pm.collectionVariables.set("callbackIdempotencyKey", `callback-${pm.variables.replaceIn("{{$guid}}")}`);',
      'pm.collectionVariables.set("minIdempotencyKey", compact.slice(0, 16));',
      'pm.collectionVariables.set("maxIdempotencyKey", (`max-${runUuid}-` + compact.repeat(3)).slice(0, 100));',
      'pm.collectionVariables.set("shortIdempotencyKey", compact.slice(0, 15));',
      'pm.collectionVariables.set("longIdempotencyKey", (`long-${runUuid}-` + compact.repeat(4)).slice(0, 101));',
      'pm.collectionVariables.set("providerTransactionReference", `POSTMAN-${runUuid}`);',
      'const volatile = ["adminToken","passengerToken","passenger2Token","createdPaymentId","createdCancelPaymentId","createdCallbackPaymentId","minKeyPaymentId","maxKeyPaymentId","unexpectedProtectedPaymentId","unexpectedAdminPaymentId"];',
      'volatile.forEach((name) => pm.environment.unset(name));'
    ],
    tests: ['if (pm.response.code === 200) pm.test("Gateway reports UP", () => pm.expect(pm.response.json().data).to.deep.eql({ status: "UP" }));']
  })
]);

folder('01 - Bootstrap authentication', [
  request({ kind: 'NORMAL', status: 200, name: 'Login admin and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('adminToken', 'ADMIN', 'adminUserId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Login payment owner and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger1@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('passengerToken', 'PASSENGER', 'passengerUserId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Login second passenger and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger2@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('passenger2Token', 'PASSENGER', 'passenger2UserId') }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject wrong admin password', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: 'WrongPassword!123' } })
]);

folder('02 - Create payment and idempotency', [
  request({
    kind: 'NORMAL', status: 201, name: 'Create payment from verified pending booking', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId', 'createIdempotencyKey'], headers: idempotency('createIdempotencyKey'), body: createBody(),
    tests: [
      ...savePayment('createdPaymentId'),
      'if (pm.response.code === 201) {',
      '  const d = pm.response.json().data;',
      '  pm.collectionVariables.set("originalCreatedPaymentId", d.paymentId);',
      '  pm.test("Payment uses server price and starts processing", () => { pm.expect(d.bookingId).to.eql(pm.environment.get("pendingBookingId")); pm.expect(d.method).to.eql("BANK_TRANSFER"); pm.expect(d.status).to.eql("PROCESSING"); pm.expect(Number(d.amount)).to.be.above(0); pm.expect(d.checkoutUrl).to.be.a("string").and.not.empty; pm.expect(Number.isNaN(Date.parse(d.expiresAt))).to.eql(false); });',
      '}'
    ]
  }),
  request({ kind: 'NORMAL', status: 201, name: 'Replay identical request with same idempotency key', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId', 'createIdempotencyKey', 'createdPaymentId'], headers: idempotency('createIdempotencyKey'), body: createBody(), tests: ['if (pm.response.code === 201) pm.test("Idempotent replay returns original payment", () => pm.expect(pm.response.json().data.paymentId).to.eql(pm.environment.get("createdPaymentId")));'] }),
  request({ kind: 'ABNORMAL', status: 409, error: 'IDEMPOTENCY_CONFLICT', name: 'Reject changed fingerprint with reused idempotency key', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId', 'createIdempotencyKey'], headers: idempotency('createIdempotencyKey'), body: createBody('VNPAY') }),
  request({ kind: 'BOUNDARY', status: 201, name: 'Accept minimum 16-character idempotency key', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId', 'minIdempotencyKey'], headers: idempotency('minIdempotencyKey'), body: createBody('VNPAY'), tests: savePayment('minKeyPaymentId') }),
  request({ kind: 'BOUNDARY', status: 201, name: 'Accept maximum 100-character idempotency key', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId', 'maxIdempotencyKey'], headers: idempotency('maxIdempotencyKey'), body: createBody('MOMO'), tests: savePayment('maxKeyPaymentId') }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject 15-character idempotency key', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId', 'shortIdempotencyKey'], headers: idempotency('shortIdempotencyKey'), body: createBody() }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject 101-character idempotency key', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId', 'longIdempotencyKey'], headers: idempotency('longIdempotencyKey'), body: createBody() }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject missing idempotency key', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId'], body: createBody() }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed booking UUID', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', headers: [{ key: 'Idempotency-Key', value: 'bad-uuid-payment-key-0001', type: 'text' }], body: { bookingId: 'not-a-uuid', method: 'VNPAY' } }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject unknown booking', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', headers: [{ key: 'Idempotency-Key', value: 'unknown-booking-key-0001', type: 'text' }], body: { bookingId: 'ffffffff-ffff-4fff-8fff-ffffffffffff', method: 'VNPAY' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unsupported payment method', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId'], headers: [{ key: 'Idempotency-Key', value: 'invalid-method-key-00001', type: 'text' }], body: { bookingId: '{{pendingBookingId}}', method: 'CASH' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject client supplied amount', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId'], headers: [{ key: 'Idempotency-Key', value: 'protected-amount-{{paymentRunUuid}}', type: 'text' }], body: { bookingId: '{{pendingBookingId}}', method: 'BANK_TRANSFER', amount: '1.00' }, tests: savePayment('unexpectedProtectedPaymentId') }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject payment creation without bearer token', method: 'POST', url: '{{baseUrl}}/api/v1/payments', requires: ['pendingBookingId'], headers: [{ key: 'Idempotency-Key', value: 'anonymous-payment-key-0001', type: 'text' }], body: createBody() }),
  request({ kind: 'ABNORMAL', status: 403, error: 'ROLE_REQUIRED', name: 'Reject Admin creating passenger payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'adminToken', requires: ['pendingBookingId'], headers: [{ key: 'Idempotency-Key', value: 'admin-payment-{{paymentRunUuid}}', type: 'text' }], body: createBody(), tests: savePayment('unexpectedAdminPaymentId') })
]);

folder('03 - Payment lookup and ownership', [
  request({ kind: 'NORMAL', status: 200, name: 'Owner gets payment detail', method: 'GET', url: '{{baseUrl}}/api/v1/payments/{{paymentId}}', token: 'passengerToken', requires: ['paymentId'], tests: ['if (pm.response.code === 200) pm.test("Payment detail matches seed", () => { const d=pm.response.json().data; pm.expect(d.paymentId).to.eql(pm.environment.get("paymentId")); pm.expect(d.bookingId).to.eql(pm.environment.get("bookingId")); pm.expect(d).to.include.all.keys("amount","method","status","providerTransactionId","expiresAt"); });'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin gets payment detail', method: 'GET', url: '{{baseUrl}}/api/v1/payments/{{paymentId}}', token: 'adminToken', requires: ['paymentId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Hide payment from another passenger', method: 'GET', url: '{{baseUrl}}/api/v1/payments/{{paymentId}}', token: 'passenger2Token', requires: ['paymentId'] }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject payment detail without bearer token', method: 'GET', url: '{{baseUrl}}/api/v1/payments/{{paymentId}}', requires: ['paymentId'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed payment UUID', method: 'GET', url: '{{baseUrl}}/api/v1/payments/not-a-uuid', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Return not found for unknown payment UUID', method: 'GET', url: '{{baseUrl}}/api/v1/payments/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'adminToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Owner gets payment by booking', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{bookingId}}/payment', token: 'passengerToken', requires: ['bookingId'], tests: ['if (pm.response.code === 200) pm.test("Booking payment summary excludes provider fields", () => { const d=pm.response.json().data; pm.expect(d).to.have.all.keys("paymentId","bookingId","amount","status","expiresAt"); pm.expect(d.bookingId).to.eql(pm.environment.get("bookingId")); });'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin gets payment by booking', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{bookingId}}/payment', token: 'adminToken', requires: ['bookingId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Hide booking payment from another passenger', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{bookingId}}/payment', token: 'passenger2Token', requires: ['bookingId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Return not found for booking without payment', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/ffffffff-ffff-4fff-8fff-ffffffffffff/payment', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed booking UUID in payment lookup', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/not-a-uuid/payment', token: 'adminToken' })
]);

folder('04 - Cancel payment', [
  request({ kind: 'NORMAL', status: 201, name: 'Create processing payment for cancellation', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId', 'cancelIdempotencyKey'], headers: idempotency('cancelIdempotencyKey'), body: createBody(), tests: savePayment('createdCancelPaymentId') }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Hide cancellation from another passenger', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{createdCancelPaymentId}}/cancel', token: 'passenger2Token', requires: ['createdCancelPaymentId'], body: { reason: 'Not the owner' } }),
  request({ kind: 'NORMAL', status: 200, name: 'Owner cancels processing payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{createdCancelPaymentId}}/cancel', token: 'passengerToken', requires: ['createdCancelPaymentId'], body: { reason: 'Payment timeout' }, tests: ['if (pm.response.code === 200) pm.test("Cancellation result is final", () => { const d=pm.response.json().data; pm.expect(d.paymentId).to.eql(pm.environment.get("createdCancelPaymentId")); pm.expect(d.status).to.eql("CANCELLED"); pm.expect(Number.isNaN(Date.parse(d.cancelledAt))).to.eql(false); });'] }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject repeated cancellation', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{createdCancelPaymentId}}/cancel', token: 'passengerToken', requires: ['createdCancelPaymentId'], body: { reason: 'Repeat cancellation' } }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject cancellation of completed payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{paymentId}}/cancel', token: 'passengerToken', requires: ['paymentId'], body: { reason: 'Cannot cancel completed payment' } }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject cancellation of unknown payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments/ffffffff-ffff-4fff-8fff-ffffffffffff/cancel', token: 'adminToken', body: { reason: 'Unknown payment' } }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject cancellation without bearer token', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{processingPaymentId}}/cancel', requires: ['processingPaymentId'], body: { reason: 'Anonymous cancellation' } }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin cancels seed processing payment as independent fallback', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{processingPaymentId}}/cancel', token: 'adminToken', requires: ['processingPaymentId'], body: { reason: 'Postman fallback cancellation' }, tests: ['if (pm.response.code === 200) pm.test("Seed processing payment is cancelled", () => { const d=pm.response.json().data; pm.expect(d.paymentId).to.eql(pm.environment.get("processingPaymentId")); pm.expect(d.status).to.eql("CANCELLED"); });'] })
]);

folder('05 - Provider callback', [
  request({
    kind: 'NORMAL', status: 200, name: 'Accept signed duplicate VNPay callback for completed seed payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments/providers/vnpay/callback', requires: ['paymentId'],
    pre: [
      'const transactionNo = `SEED-${pm.variables.replaceIn("{{$guid}}").replace(/-/g, "").slice(0, 12)}`;',
      'pm.collectionVariables.set("seedVnpTransactionNo", transactionNo);',
      'const fields = { vnp_Amount: "150000000", vnp_ResponseCode: "00", vnp_TransactionNo: transactionNo, vnp_TransactionStatus: "00", vnp_TxnRef: pm.environment.get("paymentId") };',
      'const hashData = Object.keys(fields).sort().map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(fields[key])}`).join("&");',
      'const hashSecret = pm.environment.get("vnpayHashSecret") || pm.collectionVariables.get("vnpayHashSecret") || "";',
      'const signature = CryptoJS.HmacSHA512(hashData, hashSecret).toString(CryptoJS.enc.Hex);',
      'pm.collectionVariables.set("seedVnpSignature", signature);'
    ],
    body: { vnp_TxnRef: '{{paymentId}}', vnp_Amount: '150000000', vnp_ResponseCode: '00', vnp_TransactionStatus: '00', vnp_TransactionNo: '{{seedVnpTransactionNo}}', vnp_SecureHash: '{{seedVnpSignature}}' },
    tests: ['if (pm.response.code === 200) pm.test("Completed seed callback is accepted idempotently", () => { const d=pm.response.json().data; pm.expect(d.accepted).to.eql(true); pm.expect(d.duplicate).to.eql(true); pm.expect(d.paymentId).to.eql(pm.environment.get("paymentId")); });']
  }),
  request({ kind: 'NORMAL', status: 201, name: 'Create bank-transfer payment for callback', method: 'POST', url: '{{baseUrl}}/api/v1/payments', token: 'passengerToken', requires: ['pendingBookingId', 'callbackIdempotencyKey'], headers: idempotency('callbackIdempotencyKey'), body: createBody(), tests: [
    ...savePayment('createdCallbackPaymentId'),
    'if (pm.response.code === 201) { const d=pm.response.json().data; pm.collectionVariables.set("callbackAmount", d.amount); }'
  ] }),
  request({
    kind: 'NORMAL', status: 200, name: 'Accept valid bank-transfer callback without JWT', method: 'POST', url: '{{baseUrl}}/api/v1/payments/providers/bank_transfer/callback', requires: ['createdCallbackPaymentId', 'callbackAmount', 'providerTransactionReference'],
    pre: [
      'const secret = "bank_transfer_secret_key_2026";',
      'const transId = pm.collectionVariables.get("providerTransactionReference") || pm.environment.get("providerTransactionReference");',
      'const amount = pm.collectionVariables.get("callbackAmount") || pm.environment.get("callbackAmount");',
      'const signature = CryptoJS.HmacSHA256(`${transId}|${amount}`, secret).toString(CryptoJS.enc.Hex);',
      'pm.collectionVariables.set("bankTransferSignature", signature);'
    ],
    body: { paymentId: '{{createdCallbackPaymentId}}', amount: '{{callbackAmount}}', status: 'SUCCESS', transactionReference: '{{providerTransactionReference}}', signature: '{{bankTransferSignature}}' },
    tests: ['if (pm.response.code === 200) pm.test("Callback completes selected payment", () => { const d=pm.response.json().data; pm.expect(d.accepted).to.eql(true); pm.expect(d.duplicate).to.eql(false); pm.expect(d.paymentId).to.eql(pm.environment.get("createdCallbackPaymentId")); pm.expect(d.status).to.eql("COMPLETED"); });']
  }),
  request({ kind: 'NORMAL', status: 200, name: 'Deduplicate repeated provider callback', method: 'POST', url: '{{baseUrl}}/api/v1/payments/providers/bank_transfer/callback', requires: ['createdCallbackPaymentId', 'callbackAmount', 'providerTransactionReference'], body: { paymentId: '{{createdCallbackPaymentId}}', amount: '{{callbackAmount}}', status: 'SUCCESS', transactionReference: '{{providerTransactionReference}}', signature: '{{bankTransferSignature}}' }, tests: ['if (pm.response.code === 200) pm.test("Repeated callback is marked duplicate", () => pm.expect(pm.response.json().data.duplicate).to.eql(true));'] }),
  request({ kind: 'ABNORMAL', status: 401, error: 'INVALID_CHECKSUM', name: 'Reject callback with invalid signature', method: 'POST', url: '{{baseUrl}}/api/v1/payments/providers/bank_transfer/callback', body: { paymentId: '{{createdCallbackPaymentId}}', amount: '{{callbackAmount}}', status: 'SUCCESS', transactionReference: 'INVALID-SIGNATURE-REFERENCE', signature: 'invalid' }, requires: ['createdCallbackPaymentId', 'callbackAmount'] }),
  request({
    kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject callback amount mismatch', method: 'POST', url: '{{baseUrl}}/api/v1/payments/providers/bank_transfer/callback',
    pre: [
      'const secret = "bank_transfer_secret_key_2026";',
      'const signature = CryptoJS.HmacSHA256("WRONG-AMOUNT-REFERENCE|1.00", secret).toString(CryptoJS.enc.Hex);',
      'pm.collectionVariables.set("bankTransferMismatchSignature", signature);'
    ],
    body: { paymentId: '{{createdCallbackPaymentId}}', amount: '1.00', status: 'SUCCESS', transactionReference: 'WRONG-AMOUNT-REFERENCE', signature: '{{bankTransferMismatchSignature}}' },
    requires: ['createdCallbackPaymentId']
  }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject unsupported callback provider', method: 'POST', url: '{{baseUrl}}/api/v1/payments/providers/crypto/callback', body: { paymentId: '{{createdCallbackPaymentId}}', amount: '{{callbackAmount}}', signature: '{{bankTransferSignature}}' }, requires: ['createdCallbackPaymentId', 'callbackAmount'] }),
  request({
    kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject callback missing payment reference', method: 'POST', url: '{{baseUrl}}/api/v1/payments/providers/bank_transfer/callback',
    pre: [
      'const secret = "bank_transfer_secret_key_2026";',
      'const signature = CryptoJS.HmacSHA256("MISSING-PAYMENT-REFERENCE|1500000.00", secret).toString(CryptoJS.enc.Hex);',
      'pm.collectionVariables.set("bankTransferMissingRefSignature", signature);'
    ],
    body: { amount: '1500000.00', status: 'SUCCESS', transactionReference: 'MISSING-PAYMENT-REFERENCE', signature: '{{bankTransferMissingRefSignature}}' }
  })
]);

folder('06 - Refund payment', [
  request({ kind: 'ABNORMAL', status: 403, error: 'ROLE_REQUIRED', name: 'Reject Passenger refunding completed payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{createdCallbackPaymentId}}/refund', token: 'passengerToken', requires: ['createdCallbackPaymentId'], body: { reason: 'TICKET_ISSUANCE_FAILED' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject refund without reason', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{createdCallbackPaymentId}}/refund', token: 'adminToken', requires: ['createdCallbackPaymentId'], body: {} }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject refund of processing payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{minKeyPaymentId}}/refund', token: 'adminToken', requires: ['minKeyPaymentId'], body: { reason: 'Processing payment cannot be refunded' } }),
  request({ kind: 'NORMAL', status: 202, name: 'Admin refunds completed payment according to contract', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{createdCallbackPaymentId}}/refund', token: 'adminToken', requires: ['createdCallbackPaymentId'], body: { reason: 'TICKET_ISSUANCE_FAILED' }, tests: ['if ([200,202].includes(pm.response.code)) pm.test("Refund response identifies payment and refund", () => { const d=pm.response.json().data; pm.expect(d.paymentId).to.eql(pm.environment.get("createdCallbackPaymentId")); pm.expect(d.status).to.eql("REFUNDED"); pm.expect(d.refundReference).to.match(/^[0-9a-f-]{36}$/i); });'] }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject repeated refund', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{createdCallbackPaymentId}}/refund', token: 'adminToken', requires: ['createdCallbackPaymentId'], body: { reason: 'Repeated refund' } }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject refund of unknown payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments/ffffffff-ffff-4fff-8fff-ffffffffffff/refund', token: 'adminToken', body: { reason: 'Unknown payment' } }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject refund without bearer token', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{paymentId}}/refund', requires: ['paymentId'], body: { reason: 'Anonymous refund' } }),
  request({ kind: 'NORMAL', status: 202, name: 'Admin refunds completed seed payment as independent fallback', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{paymentId}}/refund', token: 'adminToken', requires: ['paymentId'], body: { reason: 'TICKET_ISSUANCE_FAILED' }, tests: ['if ([200,202].includes(pm.response.code)) pm.test("Seed refund returns contract payload", () => { const d=pm.response.json().data; pm.expect(d.paymentId).to.eql(pm.environment.get("paymentId")); pm.expect(d.status).to.eql("REFUNDED"); pm.expect(d.refundReference).to.match(/^[0-9a-f-]{36}$/i); });'] }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject repeated seed payment refund', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{paymentId}}/refund', token: 'adminToken', requires: ['paymentId'], body: { reason: 'Repeated seed refund' } })
]);

folder('07 - Best-effort cleanup', [
  ...['createdPaymentId','minKeyPaymentId','maxKeyPaymentId','unexpectedProtectedPaymentId','unexpectedAdminPaymentId'].map((variable) => request({ kind: 'NORMAL', status: 200, name: `Cancel ${variable} when it was created`, method: 'POST', url: `{{baseUrl}}/api/v1/payments/{{${variable}}}/cancel`, token: 'adminToken', requires: [variable], body: { reason: 'Postman isolated test cleanup' } }))
]);

const collectionEvents = [
  event('prerequest', ['if (!pm.collectionVariables.get("paymentSuiteStartedAt")) pm.collectionVariables.set("paymentSuiteStartedAt", new Date().toISOString());']),
  event('test', [
    'const match = pm.info.requestName.match(/^\\[(NORMAL|BOUNDARY|ABNORMAL)\\](?:\\[INTERNAL\\])?\\[(\\d{3})\\](?:\\[ERR:([A-Z0-9_]+)\\])?/);',
    'pm.test("Request name declares expected status", function () { pm.expect(match).to.not.eql(null); });',
    'if (match) {',
    '  const expected = Number(match[2]);',
    '  const expectedError = match[3];',
    '  console.log(`[HTTP] ${pm.info.requestName} | expected=${expected} actual=${pm.response.code}`);',
    '  pm.test(`HTTP status: expected ${expected}, actual ${pm.response.code}`, function () { pm.expect(pm.response.code).to.eql(expected); });',
    '  pm.test("Response time is below 1500 ms", function () { pm.expect(pm.response.responseTime).to.be.below(1500); });',
    '  if (expected === 204) {',
    '    pm.test("204 response body is empty", function () { pm.expect(pm.response.text()).to.eql(""); });',
    '  } else {',
    '    pm.test("Content-Type is JSON", function () { pm.expect(pm.response.headers.get("Content-Type") || "").to.match(/^application\\/json(?:;|$)/i); });',
    '    let payload;',
    '    pm.test("Response is valid JSON", function () { payload = pm.response.json(); pm.expect(payload).to.be.an("object"); });',
    '    if (payload) {',
    '      pm.test("Response envelope follows APIs.md", function () {',
    '        pm.expect(payload).to.have.all.keys("success", "message", "data", "error", "timestamp", "requestId");',
    '        pm.expect(payload.message).to.be.a("string").and.not.empty;',
    '        pm.expect(Number.isNaN(Date.parse(payload.timestamp))).to.eql(false);',
    '        pm.expect(payload.requestId).to.match(/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);',
    '      });',
    '      if (expected >= 200 && expected < 300) {',
    '        pm.test("Success envelope is consistent", function () { pm.expect(payload.success).to.eql(true); pm.expect(payload.data).to.not.eql(null); pm.expect(payload.error).to.eql(null); });',
    '      } else {',
    '        pm.test("Error envelope is consistent", function () {',
    '          pm.expect(payload.success).to.eql(false); pm.expect(payload.data).to.eql(null); pm.expect(payload.error).to.be.an("object");',
    '          pm.expect(payload.error).to.have.all.keys("code", "details"); pm.expect(payload.error.details).to.be.an("array");',
    '          if (expectedError) pm.expect(payload.error.code).to.eql(expectedError);',
    '        });',
    '      }',
    '    }',
    '  }',
    '}'
  ])
];

const collection = {
  info: {
    _postman_id: '7a61644e-bc7e-45ce-9b57-f11200000004',
    name: 'AERO_SOA Sprint 4 - Payment Isolated',
    description: 'Strict APIs.md contract tests for all 6 Payment endpoints through the API Gateway. Health and Identity bootstrap requests are excluded from the endpoint count. Run against freshly reset/reseeded data.',
    schema
  },
  event: collectionEvents,
  variable: [
    { key: 'paymentSuiteStartedAt', value: '' },
    { key: 'paymentRunUuid', value: '' },
    { key: 'createIdempotencyKey', value: '' },
    { key: 'cancelIdempotencyKey', value: '' },
    { key: 'callbackIdempotencyKey', value: '' },
    { key: 'minIdempotencyKey', value: '' },
    { key: 'maxIdempotencyKey', value: '' },
    { key: 'shortIdempotencyKey', value: '' },
    { key: 'longIdempotencyKey', value: '' },
    { key: 'providerTransactionReference', value: '' },
    { key: 'callbackAmount', value: '' },
    { key: 'seedVnpTransactionNo', value: '' },
    { key: 'seedVnpSignature', value: '' },
    { key: 'lastSkippedPrerequisite', value: '' }
  ],
  item: folders
};

function flatten(nodes, output = []) {
  for (const node of nodes || []) node.item ? flatten(node.item, output) : output.push(node);
  return output;
}

function signature(item) {
  let route = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  route = route.replace(/\/api\/v1\/payments\/providers\/[^/]+\/callback$/i, '/api/v1/payments/providers/{provider}/callback');
  route = route.replace(/\/api\/v1\/payments\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/payments/{paymentId}');
  route = route.replace(/\/api\/v1\/bookings\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)\/payment$/i, '/api/v1/bookings/{bookingId}/payment');
  return `${item.request.method} ${route}`;
}

const requests = flatten(collection.item);
const business = requests.filter((item) => !['{{baseUrl}}/health', '{{baseUrl}}/api/v1/auth/login'].includes(item.request.url));
const endpoints = new Set(business.map(signature));
if (endpoints.size !== 6) throw new Error(`Expected 6 Payment endpoints, generated ${endpoints.size}: ${[...endpoints].join(', ')}`);

const isolatedRoot = path.join(root, 'L1_isolated');
fs.mkdirSync(isolatedRoot, { recursive: true });
fs.writeFileSync(path.join(isolatedRoot, '04_Payment.postman_collection.json'), `${JSON.stringify(collection, null, 2)}\n`, 'utf8');

const environmentPath = path.join(root, 'AERO_SOA.postman_environment.json');
const environment = JSON.parse(fs.readFileSync(environmentPath, 'utf8'));
const runtimeVariables = ['createdPaymentId','createdCancelPaymentId','createdCallbackPaymentId','minKeyPaymentId','maxKeyPaymentId','unexpectedProtectedPaymentId','unexpectedAdminPaymentId'];
const keys = new Set((environment.values || []).map((entry) => entry.key));
for (const key of runtimeVariables) if (!keys.has(key)) environment.values.push({ key, value: '', type: 'default', enabled: true });
environment._postman_exported_at = new Date().toISOString();
environment._postman_exported_using = 'AERO_SOA test-new/scripts/generate-payment-postman.js';
fs.writeFileSync(environmentPath, `${JSON.stringify(environment, null, 2)}\n`, 'utf8');
console.log(`Generated Payment collection: ${requests.length} scenarios; ${endpoints.size} business endpoints.`);

