const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SCHEMA = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const rows = [];
let sequence = 1;

const seed = {
  adminUserId: 'a1b2c3d4-0000-0000-0000-000000000001',
  passengerUserId: 'a1b2c3d4-0000-0000-0000-000000000003',
  passenger2UserId: 'a1b2c3d4-0000-0000-0000-000000000004',
  pendingUserId: 'a1b2c3d4-0000-0000-0000-000000000005',
  airlineId: 'a0000000-0000-0000-0000-000000000001',
  departureAirportId: 'b0000000-0000-0000-0000-000000000002',
  arrivalAirportId: 'b0000000-0000-0000-0000-000000000001',
  planeId: 'c0000000-0000-0000-0000-000000000001',
  flightId: 'f1b2c3d4-0000-0000-0000-000000000123',
  departedFlightId: 'f1b2c3d4-0000-0000-0000-000000000125',
  e2eFlightId: '4f66e925-466a-486c-b85c-827747cd24e2',
  bookingId: 'b1b2c3d4-0000-0000-0000-000000000001',
  pendingBookingId: 'b1b2c3d4-0000-0000-0000-000000000002',
  ticketId: 'cc1b2c3d-0000-0000-0000-000000000001',
  paymentId: 'ce1b2c3d-0000-0000-0000-000000000001',
  processingPaymentId: 'ce1b2c3d-0000-0000-0000-000000000002',
  voucherId: 'cd1b2c3d-0000-0000-0000-000000000001',
  expiredVoucherId: 'ec000000-0000-0000-0000-000000000005',
  tierRuleId: 'ea000000-0000-0000-0000-000000000002'
};

function script(list) {
  return { type: 'text/javascript', exec: list };
}

function event(listen, lines) {
  return { listen, script: script(lines) };
}

function authHeader(token = 'token') {
  return [
    { key: 'Cookie', value: `aero_access_token={{${token}}}; aero_csrf_token={{${token}Csrf}}`, type: 'text' },
    { key: 'X-CSRF-Token', value: `{{${token}Csrf}}`, type: 'text' }
  ];
}

const errorCodesByStatus = {
  400: ['VALIDATION_ERROR'],
  401: ['AUTHENTICATION_REQUIRED', 'TOKEN_EXPIRED', 'TOKEN_REVOKED'],
  403: ['FORBIDDEN', 'ROLE_REQUIRED'],
  404: ['RESOURCE_NOT_FOUND'],
  409: ['RESOURCE_CONFLICT', 'SEAT_ALREADY_LOCKED', 'SEAT_LOCK_CONFLICT', 'IDEMPOTENCY_CONFLICT', 'INVALID_STATUS_TRANSITION'],
  422: ['BUSINESS_RULE_VIOLATION'],
  429: ['RATE_LIMIT_EXCEEDED'],
  500: ['INTERNAL_ERROR'],
  502: ['UPSTREAM_UNAVAILABLE'],
  503: ['UPSTREAM_UNAVAILABLE', 'SERVICE_UNAVAILABLE']
};

function responseContractAssertions(url, expected, expectedError) {
  if (!url.startsWith('{{baseUrl}}')) return [];
  if (url.endsWith('/api/v1/payments/momo-ipn')) return [];

  const statuses = Array.isArray(expected) ? expected : [expected];
  if (statuses.every((status) => status === 204)) {
    return [
      'pm.test("204 response has no body", function () { pm.expect(pm.response.text()).to.eql(""); });'
    ];
  }

  if (statuses.every((status) => status >= 200 && status < 300)) {
    return [
      'pm.test("Content-Type is JSON", function () { pm.expect(pm.response.headers.get("Content-Type") || "").to.match(/^application\\/json(?:;|$)/i); });',
      'pm.test("Response matches the documented success envelope", function () {',
      '  const payload = pm.response.json();',
      '  pm.expect(payload).to.have.all.keys("success", "message", "data", "error", "timestamp", "requestId");',
      '  pm.expect(payload.success).to.eql(true);',
      '  pm.expect(payload.message).to.be.a("string").and.not.empty;',
      '  pm.expect(payload.data).to.not.eql(null);',
      '  pm.expect(payload.error).to.eql(null);',
      '  pm.expect(Number.isNaN(Date.parse(payload.timestamp))).to.eql(false);',
      '  pm.expect(payload.requestId).to.match(/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);',
      '});'
    ];
  }

  const allowedCodes = expectedError
    ? (Array.isArray(expectedError) ? expectedError : [expectedError])
    : [...new Set(statuses.flatMap((status) => errorCodesByStatus[status] || []))];
  if (!allowedCodes.length) throw new Error(`No documented error code configured for ${statuses.join('/')} ${url}`);
  return [
    'pm.test("Content-Type is JSON", function () { pm.expect(pm.response.headers.get("Content-Type") || "").to.match(/^application\\/json(?:;|$)/i); });',
    'pm.test("Response matches the documented error envelope and code", function () {',
    '  const payload = pm.response.json();',
    '  pm.expect(payload).to.have.all.keys("success", "message", "data", "error", "timestamp", "requestId");',
    '  pm.expect(payload.success).to.eql(false);',
    '  pm.expect(payload.message).to.be.a("string").and.not.empty;',
    '  pm.expect(payload.data).to.eql(null);',
    '  pm.expect(payload.error).to.be.an("object");',
    '  pm.expect(payload.error).to.have.all.keys("code", "details");',
    `  pm.expect(payload.error.code).to.be.oneOf(${JSON.stringify(allowedCodes)});`,
    '  pm.expect(payload.error.details).to.be.an("array");',
    '  pm.expect(Number.isNaN(Date.parse(payload.timestamp))).to.eql(false);',
    '  pm.expect(payload.requestId).to.match(/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);',
    '});'
  ];
}

function makeRequest({
  name,
  method,
  url,
  expected,
  layer,
  module,
  input = 'Fixed',
  auth,
  headers = [],
  body,
  pre = [],
  tests = [],
  expectedError,
  description = ''
}) {
  const statusTest = Array.isArray(expected)
    ? `pm.test("Status code is one of ${expected.join(', ')}", function () { pm.expect(pm.response.code).to.be.oneOf(${JSON.stringify(expected)}); });`
    : `pm.test("Status code is ${expected}", function () { pm.response.to.have.status(${expected}); });`;
  const allHeaders = [{ key: 'Accept', value: 'application/json', type: 'text' }];
  if (auth) allHeaders.push(...authHeader(auth));
  allHeaders.push(...headers);
  if (body !== undefined && !allHeaders.some((h) => h.key.toLowerCase() === 'content-type')) {
    allHeaders.push({ key: 'Content-Type', value: 'application/json', type: 'text' });
  }
  const contractTests = responseContractAssertions(url, expected, expectedError);
  const allTests = [...contractTests, ...tests];
  const item = {
    name,
    protocolProfileBehavior: { disableCookies: true },
    event: [
      ...(pre.length ? [event('prerequest', pre)] : []),
      event('test', [statusTest, ...allTests])
    ],
    request: {
      method,
      header: allHeaders,
      ...(body !== undefined ? { body: { mode: 'raw', raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } } : {}),
      url,
      description
    }
  };
  rows.push({
    stt: sequence++,
    layer,
    scenario: `${module} — ${name}`,
    endpoint: `${method} ${url.replace('{{baseUrl}}', '').replace('{{mockServerUrl}}', '[mock]')}`,
    input,
    expected: `${Array.isArray(expected) ? expected.join('/') : expected}; status, response time, response contract${tests.length ? ', business/schema assertions' : ''}${expectedError ? `, error=${Array.isArray(expectedError) ? expectedError.join('/') : expectedError}` : ''}`
  });
  return item;
}

function folder(name, item, description) {
  return { name, description, item };
}

function collection(name, description, items) {
  return {
    info: { name, description, schema: SCHEMA },
    event: [event('test', [
      'pm.test("Response time is below 1500 ms", function () {',
      '  pm.expect(pm.response.responseTime).to.be.below(1500);',
      '});'
    ])],
    item: items
  };
}

const loginTests = (tokenName) => [
  'if (pm.response.code === 200) {',
  '  const jsonData = pm.response.json();',
  '  const cookieHeaders = pm.response.headers.all().filter(h => h.key.toLowerCase() === "set-cookie").map(h => h.value);',
  '  const cookieValue = name => { const line = cookieHeaders.find(h => h.startsWith(name + "=")); return line && line.split(";")[0].slice(name.length + 1); };',
  `  pm.environment.set("${tokenName}", cookieValue("aero_access_token") || "");`,
  `  pm.environment.set("${tokenName}Refresh", cookieValue("aero_refresh_token") || "");`,
  `  pm.environment.set("${tokenName}Csrf", cookieValue("aero_csrf_token") || "");`,
  '  pm.test("HttpOnly auth cookies and CSRF cookie are issued without tokens in JSON", function () {',
  '    pm.expect(jsonData.data).to.not.have.property("accessToken");',
  '    pm.expect(jsonData.data).to.not.have.property("refreshToken");',
  '    pm.expect(cookieHeaders.some(h => h.startsWith("aero_access_token=") && /HttpOnly/i.test(h))).to.eql(true);',
  '    pm.expect(cookieHeaders.some(h => h.startsWith("aero_refresh_token=") && /HttpOnly/i.test(h))).to.eql(true);',
  '    pm.expect(cookieValue("aero_csrf_token")).to.be.a("string").and.not.empty;',
  '  });',
  '}'
];

function login(name, email, tokenName, layer, module, reset = false) {
  return makeRequest({
    name,
    method: 'POST',
    url: '{{baseUrl}}/api/v1/auth/login',
    expected: 200,
    layer,
    module,
    input: 'Fixed (seed)',
    body: { email, password: '{{seedPassword}}' },
    pre: reset ? [
      'pm.collectionVariables.clear();',
      'const n = Date.now();',
      'pm.collectionVariables.set("runId", String(n));',
      'pm.collectionVariables.set("runSuffix", String(n).slice(-7));'
    ] : [],
    tests: loginTests(tokenName)
  });
}

function bootstrap(layer, module, roles = ['admin', 'passenger']) {
  const config = {
    admin: ['Login admin and save token', 'admin@aero.test', 'adminToken'],
    passenger: ['Login passenger and save token', 'passenger1@aero.test', 'passengerToken'],
    passenger2: ['Login VIP passenger and save token', 'passenger2@aero.test', 'passenger2Token']
  };
  return folder('00 - Bootstrap authentication', roles.map((role, index) => {
    const c = config[role];
    return login(c[0], c[1], c[2], layer, module, index === 0);
  }));
}

function envelopeAssertions() {
  // Kept at call sites to document intent; makeRequest applies the shared contract.
  return [];
}

function writeJson(relative, value) {
  const target = path.join(ROOT, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

const L1 = 'Tầng 1 — Isolated Service';
const L2 = 'Tầng 2 — Contract & Schema';
const L3 = 'Tầng 3 — Cross-Service Saga';

// ---------------------------------------------------------------------------
// Layer 1.1 — Identity, authentication, profile, RBAC and notifications
// ---------------------------------------------------------------------------
{
  const module = 'Identity/Auth/Notification';
  const health = [
    makeRequest({ name: 'Gateway liveness', method: 'GET', url: '{{baseUrl}}/health', expected: 200, layer: L1, module, tests: ['pm.test("Gateway reports UP", function () { pm.expect(pm.response.json().data).to.deep.eql({ status: "UP" }); });'] }),
    makeRequest({ name: 'Gateway readiness', method: 'GET', url: '{{baseUrl}}/ready', expected: 200, layer: L1, module, tests: [
      'pm.test("Gateway and mandatory dependencies report ready", function () {',
      '  const data = pm.response.json().data;',
      '  pm.expect(data).to.have.all.keys("status", "checks");',
      '  pm.expect(data.status).to.eql("READY");',
      '  pm.expect(data.checks).to.deep.eql({ routing: "UP", upstreams: "UP", messageBroker: "UP" });',
      '});'
    ] })
  ];
  const auth = [
    makeRequest({
      name: 'Register valid passenger with generated sensitive data', method: 'POST', url: '{{baseUrl}}/api/v1/auth/register', expected: 201, layer: L1, module, input: 'Pre-request',
      pre: [
        'const now = Date.now();',
        'const tail = String(now).slice(-8);',
        'pm.collectionVariables.set("dynamicEmail", `test_user_${now}@automated.test`);',
        'pm.collectionVariables.set("dynamicPhone", `09${tail}`);',
        'pm.collectionVariables.set("dynamicPassword", `Aero!${now}a`);'
      ],
      body: { email: '{{dynamicEmail}}', password: '{{dynamicPassword}}', fullName: 'Automated Passenger', phone: '{{dynamicPhone}}', dateOfBirth: '2000-01-01' },
      tests: [
        ...envelopeAssertions(),
        'if (pm.response.code === 201) { const j = pm.response.json(); pm.environment.set("registeredUserId", j.data.userId); pm.test("Default status is PENDING_VERIFICATION", () => pm.expect(j.data.status).to.eql("PENDING_VERIFICATION")); }'
      ]
    }),
    makeRequest({ name: 'Reject duplicate email', method: 'POST', url: '{{baseUrl}}/api/v1/auth/register', expected: 409, expectedError: 'RESOURCE_CONFLICT', layer: L1, module, input: 'Pre-request/reused', body: { email: '{{dynamicEmail}}', password: '{{dynamicPassword}}', fullName: 'Duplicate Passenger', phone: '+84911111111' } }),
    makeRequest({ name: 'Reject weak password', method: 'POST', url: '{{baseUrl}}/api/v1/auth/register', expected: 400, layer: L1, module, input: 'Fixed invalid', body: { email: 'weak_{{$timestamp}}@automated.test', password: 'weak', fullName: 'Weak Password', phone: '+84922222222' } }),
    makeRequest({ name: 'Reject client supplied role', method: 'POST', url: '{{baseUrl}}/api/v1/auth/register', expected: 400, layer: L1, module, input: 'Dynamic invalid', body: { email: 'role_{{$timestamp}}@automated.test', password: 'Strong!Pass123', fullName: 'Role Injection', phone: '+84933333333', role: 'ADMIN' } }),
    login('Login admin and extract token', 'admin@aero.test', 'adminToken', L1, module, true),
    login('Login passenger and extract token', 'passenger1@aero.test', 'passengerToken', L1, module),
    makeRequest({ name: 'Reject wrong password', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', expected: 401, layer: L1, module, input: 'Fixed invalid', body: { email: 'admin@aero.test', password: 'Wrong!Password123' } }),
    makeRequest({ name: 'Reject invalid Google credential', method: 'POST', url: '{{baseUrl}}/api/v1/auth/google', expected: 401, layer: L1, module, input: 'Fixed invalid', body: { authorizationCode: 'invalid-authorization-code' } }),
    makeRequest({ name: 'Reject invalid email verification token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/verify-email', expected: 422, layer: L1, module, input: 'Fixed invalid', body: { token: 'invalid-verification-token' } }),
    makeRequest({ name: 'Refresh passenger token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/refresh', expected: 200, layer: L1, module, input: 'Extracted cookie', headers: [{ key: 'Cookie', value: 'aero_refresh_token={{passengerTokenRefresh}}; aero_csrf_token={{passengerTokenCsrf}}', type: 'text' }, { key: 'X-CSRF-Token', value: '{{passengerTokenCsrf}}', type: 'text' }], body: {}, tests: loginTests('passengerToken') })
  ];
  const profile = [
    makeRequest({ name: 'Get own profile', method: 'GET', url: '{{baseUrl}}/api/v1/users/me', expected: 200, layer: L1, module, auth: 'passengerToken', tests: [...envelopeAssertions(), 'if (pm.response.code === 200) pm.test("Seed passenger email matches", () => pm.expect(pm.response.json().data.email).to.eql("passenger1@aero.test"));'] }),
    makeRequest({ name: 'Profile without token', method: 'GET', url: '{{baseUrl}}/api/v1/users/me', expected: 401, layer: L1, module, input: 'Missing auth' }),
    makeRequest({ name: 'Profile with forged token', method: 'GET', url: '{{baseUrl}}/api/v1/users/me', expected: 401, layer: L1, module, input: 'Forged auth', headers: [{ key: 'Authorization', value: 'Bearer forged.invalid.token', type: 'text' }] }),
    makeRequest({ name: 'Update own profile with generated phone', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/me', expected: 200, layer: L1, module, input: 'Pre-request', auth: 'passengerToken', pre: ['const now = Date.now(); pm.collectionVariables.set("profilePhone", `08${String(now).slice(-8)}`); pm.collectionVariables.set("profileIdentityDocument", `079${String(now).slice(-9)}`);'], body: { fullName: 'Passenger One', phone: '{{profilePhone}}', dateOfBirth: '2000-01-01', identityDocument: '{{profileIdentityDocument}}' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Reject protected field in profile update', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/me', expected: 400, layer: L1, module, input: 'Fixed invalid', auth: 'passengerToken', body: { role: 'ADMIN' } }),
    makeRequest({ name: 'Reject weak new password', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/change-password', expected: 400, layer: L1, module, input: 'Fixed invalid', auth: 'passengerToken', body: { currentPassword: '{{seedPassword}}', newPassword: 'weak' } }),
    makeRequest({ name: 'Reject email change with wrong current password', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/change-email', expected: 422, layer: L1, module, input: 'Pre-request invalid credential', auth: 'passengerToken', pre: ['pm.collectionVariables.set("newEmail", `new_${Date.now()}@automated.test`);'], body: { newEmail: '{{newEmail}}', currentPassword: 'Wrong!Password123' } }),
    makeRequest({ name: 'Reject invalid email-change OTP', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/verify-email-change', expected: 422, layer: L1, module, input: 'Fixed invalid', auth: 'passengerToken', body: { otp: '000000' } }),
    makeRequest({ name: 'Passenger cannot list users', method: 'GET', url: '{{baseUrl}}/api/v1/users', expected: 403, layer: L1, module, input: 'RBAC', auth: 'passengerToken' }),
    makeRequest({ name: 'Admin lists users', method: 'GET', url: '{{baseUrl}}/api/v1/users?page=1&pageSize=20&role=PASSENGER', expected: 200, layer: L1, module, auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin gets seeded pending user', method: 'GET', url: `{{baseUrl}}/api/v1/users/${seed.pendingUserId}`, expected: 200, layer: L1, module, input: 'Fixed seed', auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin gets unknown user', method: 'GET', url: '{{baseUrl}}/api/v1/users/ffffffff-ffff-4fff-8fff-ffffffffffff', expected: 404, layer: L1, module, input: 'Fixed missing', auth: 'adminToken' }),
    makeRequest({ name: 'Admin rejects unsupported role for generated user', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/{{registeredUserId}}/role', expected: 400, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { role: 'CREW', reason: 'Automated RBAC test' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin activates generated user', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/{{registeredUserId}}/status', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { status: 'ACTIVE', reason: 'Automated lifecycle test' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin soft deletes generated user', method: 'DELETE', url: '{{baseUrl}}/api/v1/users/{{registeredUserId}}', expected: 204, layer: L1, module, input: 'Extracted', auth: 'adminToken' })
  ];
  const notifications = [
    makeRequest({ name: 'Passenger lists own notifications', method: 'GET', url: '{{baseUrl}}/api/v1/notifications?page=1&pageSize=20', expected: 200, layer: L1, module, auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Unknown notification returns not found', method: 'GET', url: '{{baseUrl}}/api/v1/notifications/ffffffff-ffff-4fff-8fff-ffffffffffff', expected: 404, layer: L1, module, input: 'Fixed missing', auth: 'passengerToken' }),
    makeRequest({ name: 'Passenger cannot create campaign', method: 'POST', url: '{{baseUrl}}/api/v1/notifications/campaigns', expected: 403, layer: L1, module, input: 'RBAC', auth: 'passengerToken', body: { template: 'SUMMER_PROMOTION', channels: ['EMAIL'], audience: { tiers: ['GOLD'] } } }),
    makeRequest({ name: 'Admin creates campaign', method: 'POST', url: '{{baseUrl}}/api/v1/notifications/campaigns', expected: 201, layer: L1, module, input: 'Pre-request', auth: 'adminToken', pre: ['pm.collectionVariables.set("campaignTime", new Date(Date.now() + 86400000).toISOString());'], body: { template: 'SUMMER_PROMOTION', channels: ['EMAIL'], audience: { tiers: ['GOLD', 'DIAMOND'] }, scheduledAt: '{{campaignTime}}' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("campaignId", pm.response.json().data.campaignId);'] }),
    makeRequest({ name: 'Admin queues campaign', method: 'POST', url: '{{baseUrl}}/api/v1/notifications/campaigns/{{campaignId}}/send', expected: 202, layer: L1, module, input: 'Extracted', auth: 'adminToken', tests: envelopeAssertions() })
  ];
  const session = [
    makeRequest({ name: 'Logout and revoke passenger session', method: 'POST', url: '{{baseUrl}}/api/v1/auth/logout', expected: 204, layer: L1, module, input: 'Extracted', auth: 'passengerToken' })
  ];
  writeJson('1-isolated-service/01_Identity_Auth_Notification.postman_collection.json', collection('01. Isolated — Identity, Auth & Notification', 'SRS 3.1/3.7; APIs.md sections 3, 8, 12.1 and 12.4.', [folder('01 - Gateway health', health), folder('02 - Authentication', auth), folder('03 - Profile and RBAC', profile), folder('04 - Notifications', notifications), folder('99 - Session cleanup', session)]));
}

// ---------------------------------------------------------------------------
// Layer 1.2 — Flight catalog
// ---------------------------------------------------------------------------
{
  const module = 'Flight Catalog';
  const publicApi = [
    makeRequest({ name: 'Search scheduled flights', method: 'GET', url: '{{baseUrl}}/api/v1/flights/search?departureAirport=HAN&arrivalAirport=SGN&departureDate={{searchDate}}&passengers=1&cabinClass=ECONOMY', expected: 200, layer: L1, module, input: 'Pre-request + seed', pre: ['const d = new Date(Date.now() + 2 * 86400000); pm.collectionVariables.set("searchDate", d.toISOString().slice(0, 10));'], tests: [...envelopeAssertions(), 'if (pm.response.code === 200) pm.test("Search returns items array", () => pm.expect(pm.response.json().data.items).to.be.an("array"));'] }),
    makeRequest({ name: 'Reject search without departure date', method: 'GET', url: '{{baseUrl}}/api/v1/flights/search?departureAirport=HAN&arrivalAirport=SGN', expected: 400, layer: L1, module, input: 'Missing required field' }),
    makeRequest({ name: 'Get seeded flight detail', method: 'GET', url: `{{baseUrl}}/api/v1/flights/${seed.flightId}`, expected: 200, layer: L1, module, input: 'Fixed seed', tests: envelopeAssertions() }),
    makeRequest({ name: 'Get unknown flight', method: 'GET', url: '{{baseUrl}}/api/v1/flights/ffffffff-ffff-4fff-8fff-ffffffffffff', expected: 404, layer: L1, module, input: 'Fixed missing' }),
    makeRequest({ name: 'Get flight availability aggregate', method: 'GET', url: `{{baseUrl}}/api/v1/flights/${seed.flightId}/availability`, expected: 200, layer: L1, module, input: 'Fixed seed', tests: envelopeAssertions() })
  ];
  const airport = [
    makeRequest({ name: 'Admin lists airports', method: 'GET', url: '{{baseUrl}}/api/v1/airports?page=1&pageSize=20', expected: 200, layer: L1, module, auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin gets seeded airport', method: 'GET', url: `{{baseUrl}}/api/v1/airports/${seed.departureAirportId}`, expected: 200, layer: L1, module, input: 'Fixed seed', auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Passenger cannot create airport', method: 'POST', url: '{{baseUrl}}/api/v1/airports', expected: 403, layer: L1, module, input: 'RBAC', auth: 'passengerToken', body: { iataCode: 'ZZZ', icaoCode: 'VVZZ', name: 'Forbidden Airport', city: 'Test', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' } }),
    makeRequest({ name: 'Admin creates dynamic airport', method: 'POST', url: '{{baseUrl}}/api/v1/airports', expected: 201, layer: L1, module, input: 'Pre-request', auth: 'adminToken', pre: ['const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"; const pick = n => Array.from({length:n}, () => chars[Math.floor(Math.random()*chars.length)]).join(""); pm.collectionVariables.set("dynamicIata", pick(3)); pm.collectionVariables.set("dynamicIcao", pick(4));'], body: { iataCode: '{{dynamicIata}}', icaoCode: '{{dynamicIcao}}', name: 'Automation Airport', city: 'Automation City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("createdAirportId", pm.response.json().data.id);'] }),
    makeRequest({ name: 'Reject duplicate airport code', method: 'POST', url: '{{baseUrl}}/api/v1/airports', expected: 409, expectedError: 'RESOURCE_CONFLICT', layer: L1, module, input: 'Reused dynamic', auth: 'adminToken', body: { iataCode: '{{dynamicIata}}', icaoCode: '{{dynamicIcao}}', name: 'Duplicate Airport', city: 'Automation City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' } }),
    makeRequest({ name: 'Admin updates dynamic airport', method: 'PATCH', url: '{{baseUrl}}/api/v1/airports/{{createdAirportId}}', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { name: 'Automation Airport Updated', city: 'Automation City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin puts dynamic airport under maintenance', method: 'PATCH', url: '{{baseUrl}}/api/v1/airports/{{createdAirportId}}/status', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { status: 'UNDER_MAINTENANCE', reason: 'Automation status test' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin reactivates dynamic airport', method: 'PATCH', url: '{{baseUrl}}/api/v1/airports/{{createdAirportId}}/status', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { status: 'ACTIVE', reason: 'Automation status restore' }, tests: envelopeAssertions() })
  ];
  const airlinePlaneFlight = [
    makeRequest({ name: 'Admin creates dynamic airline', method: 'POST', url: '{{baseUrl}}/api/v1/airlines', expected: 201, layer: L1, module, input: 'Pre-request', auth: 'adminToken', pre: ['pm.collectionVariables.set("dynamicAirlineCode", `T${String(Date.now()).slice(-6)}`);'], body: { code: '{{dynamicAirlineCode}}', name: 'Automation Airline', country: 'Vietnam' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("createdAirlineId", pm.response.json().data.id);'] }),
    makeRequest({ name: 'Admin lists airlines', method: 'GET', url: '{{baseUrl}}/api/v1/airlines?page=1&pageSize=20', expected: 200, layer: L1, module, auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin gets dynamic airline', method: 'GET', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin updates dynamic airline', method: 'PATCH', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { name: 'Automation Airline Updated', country: 'Vietnam' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin inactivates dynamic airline', method: 'PATCH', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}/status', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { status: 'INACTIVE', reason: 'Automation status test' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin reactivates dynamic airline', method: 'PATCH', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}/status', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { status: 'ACTIVE', reason: 'Automation status restore' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin creates dynamic plane', method: 'POST', url: '{{baseUrl}}/api/v1/planes', expected: 201, layer: L1, module, input: 'Pre-request + extracted', auth: 'adminToken', pre: ['pm.collectionVariables.set("dynamicRegistration", `TST-${String(Date.now()).slice(-6)}`);'], body: { airlineId: '{{createdAirlineId}}', registrationCode: '{{dynamicRegistration}}', maxSeats: 1, cabinLayout: { rows: [{ row: 1, seats: [{ number: '1A', cabinClass: 'ECONOMY' }] }] } }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("createdPlaneId", pm.response.json().data.id);'] }),
    makeRequest({ name: 'Admin lists planes', method: 'GET', url: '{{baseUrl}}/api/v1/planes?page=1&pageSize=20', expected: 200, layer: L1, module, auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin gets dynamic plane', method: 'GET', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin updates dynamic plane', method: 'PATCH', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { airlineId: '{{createdAirlineId}}', registrationCode: '{{dynamicRegistration}}', maxSeats: 1, cabinLayout: { rows: [{ row: 1, seats: [{ number: '1A', cabinClass: 'ECONOMY' }] }] } }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin puts dynamic plane in maintenance', method: 'PATCH', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}/status', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { status: 'MAINTENANCE', reason: 'Automation status test' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin reactivates dynamic plane', method: 'PATCH', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}/status', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { status: 'ACTIVE', reason: 'Automation status restore' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Reject plane with nonexistent airline', method: 'POST', url: '{{baseUrl}}/api/v1/planes', expected: 422, layer: L1, module, input: 'Fixed missing FK', auth: 'adminToken', body: { airlineId: 'ffffffff-ffff-4fff-8fff-ffffffffffff', registrationCode: 'BAD-FK-{{$randomInt}}', maxSeats: 1, cabinLayout: { rows: [{ row: 1, seats: [{ number: '1A', cabinClass: 'ECONOMY' }] }] } } }),
    makeRequest({ name: 'Admin creates dynamic flight', method: 'POST', url: '{{baseUrl}}/api/v1/flights', expected: 201, layer: L1, module, input: 'Pre-request + seed/extracted', auth: 'adminToken', pre: ['const dep = new Date(Date.now() + 7*86400000); const arr = new Date(dep.getTime()+7200000); pm.collectionVariables.set("departureTime", dep.toISOString()); pm.collectionVariables.set("arrivalTime", arr.toISOString()); pm.collectionVariables.set("dynamicFlightNumber", `AT${String(Date.now()).slice(-6)}`);'], body: { flightNumber: '{{dynamicFlightNumber}}', airlineId: '{{createdAirlineId}}', planeId: '{{createdPlaneId}}', departureAirportId: seed.departureAirportId, arrivalAirportId: seed.arrivalAirportId, departureTime: '{{departureTime}}', arrivalTime: '{{arrivalTime}}', basePriceEconomy: '1000000.00', basePriceBusiness: '2500000.00' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("createdFlightId", pm.response.json().data.id);'] }),
    makeRequest({ name: 'Admin lists flights', method: 'GET', url: '{{baseUrl}}/api/v1/flights?page=1&pageSize=20', expected: 200, layer: L1, module, auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin updates dynamic flight schedule and prices', method: 'PATCH', url: '{{baseUrl}}/api/v1/flights/{{createdFlightId}}', expected: 200, layer: L1, module, input: 'Extracted + pre-request', auth: 'adminToken', pre: ['const dep = new Date(Date.now() + 8*86400000); const arr = new Date(dep.getTime()+7200000); pm.collectionVariables.set("updatedDepartureTime", dep.toISOString()); pm.collectionVariables.set("updatedArrivalTime", arr.toISOString());'], body: { departureTime: '{{updatedDepartureTime}}', arrivalTime: '{{updatedArrivalTime}}', basePriceEconomy: '1100000.00', basePriceBusiness: '2600000.00' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Reject same departure and arrival airport', method: 'POST', url: '{{baseUrl}}/api/v1/flights', expected: 422, layer: L1, module, input: 'Fixed invalid + extracted', auth: 'adminToken', body: { flightNumber: 'BAD{{$randomInt}}', airlineId: '{{createdAirlineId}}', planeId: '{{createdPlaneId}}', departureAirportId: seed.departureAirportId, arrivalAirportId: seed.departureAirportId, departureTime: '{{departureTime}}', arrivalTime: '{{arrivalTime}}', basePriceEconomy: '1000000.00', basePriceBusiness: '2500000.00' } }),
    makeRequest({ name: 'Admin delays dynamic flight', method: 'PATCH', url: '{{baseUrl}}/api/v1/flights/{{createdFlightId}}/status', expected: 200, layer: L1, module, input: 'Extracted', auth: 'adminToken', body: { status: 'DELAYED', reason: 'Automated status transition' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Reject invalid departed-to-scheduled transition', method: 'PATCH', url: `{{baseUrl}}/api/v1/flights/${seed.departedFlightId}/status`, expected: 409, expectedError: 'INVALID_STATUS_TRANSITION', layer: L1, module, input: 'Fixed seed', auth: 'adminToken', body: { status: 'SCHEDULED', reason: 'Negative transition test' } }),
    makeRequest({ name: 'Admin deletes dynamic flight', method: 'DELETE', url: '{{baseUrl}}/api/v1/flights/{{createdFlightId}}', expected: 204, layer: L1, module, input: 'Extracted', auth: 'adminToken' }),
    makeRequest({ name: 'Admin deletes dynamic plane', method: 'DELETE', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}', expected: 204, layer: L1, module, input: 'Extracted', auth: 'adminToken' }),
    makeRequest({ name: 'Admin deletes dynamic airline', method: 'DELETE', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}', expected: 204, layer: L1, module, input: 'Extracted', auth: 'adminToken' }),
    makeRequest({ name: 'Admin deletes dynamic airport', method: 'DELETE', url: '{{baseUrl}}/api/v1/airports/{{createdAirportId}}', expected: 204, layer: L1, module, input: 'Extracted', auth: 'adminToken' })
  ];
  writeJson('1-isolated-service/02_Flight_Catalog.postman_collection.json', collection('02. Isolated — Flight Catalog', 'SRS 3.2; APIs.md section 4. Dynamic resources are cleaned up at the end.', [bootstrap(L1, module, ['admin', 'passenger']), folder('01 - Public search and detail', publicApi), folder('02 - Airport CRUD and RBAC', airport), folder('03 - Airline, plane and flight lifecycle', airlinePlaneFlight)]));
}

// ---------------------------------------------------------------------------
// Layer 1.3 — Booking, seat and ticket
// ---------------------------------------------------------------------------
{
  const module = 'Booking/Seat/Ticket';
  const seatBooking = [
    makeRequest({ name: 'Get seeded seat map', method: 'GET', url: `{{baseUrl}}/api/v1/flights/${seed.flightId}/seats?includeTemporaryLocks=true`, expected: 200, layer: L1, module, input: 'Fixed seed + response-derived', tests: [
      'if (pm.response.code === 200) {',
      '  const available = pm.response.json().data.items.filter(s => s.status === "AVAILABLE" && !s.temporarilyLocked);',
      '  pm.test("At least two seats are available", () => pm.expect(available.length).to.be.at.least(2));',
      '  if (available.length >= 2) { pm.collectionVariables.set("isolatedConflictSeat", available[0].seatNumber); pm.collectionVariables.set("isolatedBookingSeat", available[1].seatNumber); }',
      '}'
    ] }),
    makeRequest({ name: 'Lock seeded available seat', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', expected: 201, layer: L1, module, input: 'Pre-request + response-derived', auth: 'passengerToken', pre: ['pm.collectionVariables.set("seatSessionId", pm.variables.replaceIn("{{$randomUUID}}"));'], body: { flightId: seed.flightId, seatNumbers: ['{{isolatedConflictSeat}}'], sessionId: '{{seatSessionId}}' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("seatLockId", pm.response.json().data.lockId);'] }),
    makeRequest({ name: 'Reject lock for already locked seat', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', expected: 409, expectedError: ['SEAT_ALREADY_LOCKED', 'SEAT_LOCK_CONFLICT'], layer: L1, module, input: 'Reused lock', auth: 'passengerToken', body: { flightId: seed.flightId, seatNumbers: ['{{isolatedConflictSeat}}'], sessionId: '{{$randomUUID}}' } }),
    makeRequest({ name: 'Release owned seat lock', method: 'DELETE', url: '{{baseUrl}}/api/v1/seats/locks/{{seatLockId}}', expected: 204, layer: L1, module, input: 'Extracted', auth: 'passengerToken' }),
    makeRequest({ name: 'Release unknown seat lock', method: 'DELETE', url: '{{baseUrl}}/api/v1/seats/locks/ffffffff-ffff-4fff-8fff-ffffffffffff', expected: 404, layer: L1, module, input: 'Fixed missing', auth: 'passengerToken' }),
    makeRequest({ name: 'Lock seat for booking', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', expected: 201, layer: L1, module, input: 'Dynamic + response-derived', auth: 'passengerToken', body: { flightId: seed.flightId, seatNumbers: ['{{isolatedBookingSeat}}'], sessionId: '{{$randomUUID}}' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("bookingSeatLockId", pm.response.json().data.lockId);'] }),
    makeRequest({ name: 'Create booking from seat lock', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', expected: 201, layer: L1, module, input: 'Extracted + pre-request', auth: 'passengerToken', pre: ['pm.collectionVariables.set("passengerDocument", `079${String(Date.now()).slice(-9)}`);'], body: { flightId: seed.flightId, seatLockId: '{{bookingSeatLockId}}', passengers: [{ fullName: 'Automated Passenger', identityDocument: '{{passengerDocument}}' }] }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) { const j=pm.response.json(); pm.environment.set("createdBookingId", j.data.id || j.data.bookingId); pm.test("Server owns booking price and status", () => { pm.expect(j.data.status).to.eql("PENDING_PAYMENT"); pm.expect(Number(j.data.totalAmount)).to.be.above(0); }); }'] }),
    makeRequest({ name: 'Reject booking without passengers', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', expected: 400, layer: L1, module, input: 'Missing required field', auth: 'passengerToken', body: { flightId: seed.flightId, seatLockId: '{{bookingSeatLockId}}', passengers: [] } }),
    makeRequest({ name: 'List own bookings', method: 'GET', url: '{{baseUrl}}/api/v1/bookings?page=1&pageSize=20', expected: 200, layer: L1, module, auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Get generated booking', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}', expected: 200, layer: L1, module, input: 'Extracted', auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Booking detail without token', method: 'GET', url: `{{baseUrl}}/api/v1/bookings/${seed.bookingId}`, expected: 401, layer: L1, module, input: 'Missing auth' }),
    makeRequest({ name: 'Cancel generated booking', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}/cancel', expected: 202, layer: L1, module, input: 'Extracted', auth: 'passengerToken', body: { reason: 'Layer 1 cleanup and compensation check' }, tests: envelopeAssertions() })
  ];
  const tickets = [
    makeRequest({ name: 'Passenger lists own tickets', method: 'GET', url: '{{baseUrl}}/api/v1/tickets?page=1&pageSize=20', expected: 200, layer: L1, module, auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Passenger gets own seeded ticket', method: 'GET', url: `{{baseUrl}}/api/v1/tickets/${seed.ticketId}`, expected: 200, layer: L1, module, input: 'Fixed seed', auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin finds ticket by PNR', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/pnr/VN123PAX1', expected: 200, layer: L1, module, input: 'Fixed seed', auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Passenger finds own ticket by PNR', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/pnr/VN123PAX1', expected: 200, layer: L1, module, input: 'Owner access', auth: 'passengerToken', tests: envelopeAssertions() })
  ];
  writeJson('1-isolated-service/03_Booking_Seat_Ticket.postman_collection.json', collection('03. Isolated — Booking, Seat & Ticket', 'SRS 3.3/3.6; APIs.md sections 5 and 12.2.', [bootstrap(L1, module, ['passenger', 'admin']), folder('01 - Seat and booking lifecycle', seatBooking), folder('02 - Ticket access and RBAC', tickets)]));
}

// ---------------------------------------------------------------------------
// Layer 1.4 — Payment
// ---------------------------------------------------------------------------
{
  const module = 'Payment';
  const items = [
    makeRequest({ name: 'Discover seat for fresh payment booking', method: 'GET', url: `{{baseUrl}}/api/v1/flights/${seed.flightId}/seats?includeTemporaryLocks=true`, expected: 200, layer: L1, module, input: 'Seed + response-derived', tests: ['const available = pm.response.json().data.items.filter(s => s.status === "AVAILABLE" && !s.temporarilyLocked); pm.test("Payment fixture seat exists", () => pm.expect(available.length).to.be.above(0)); if (available.length) pm.environment.set("paymentSeat", available[0].seatNumber);'] }),
    makeRequest({ name: 'Lock seat for payment fixture', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', expected: 201, layer: L1, module, input: 'Response-derived', auth: 'passengerToken', body: { flightId: seed.flightId, seatNumbers: ['{{paymentSeat}}'], sessionId: '{{$randomUUID}}' }, tests: ['pm.environment.set("paymentLockId", pm.response.json().data.lockId);'] }),
    makeRequest({ name: 'Create fresh payment fixture booking', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', expected: 201, layer: L1, module, input: 'Response-derived', auth: 'passengerToken', pre: ['pm.collectionVariables.set("paymentCitizenId", `079${String(Date.now()).slice(-9)}`);'], body: { flightId: seed.flightId, seatLockId: '{{paymentLockId}}', passengers: [{ fullName: 'Payment Test Passenger', identityDocument: '{{paymentCitizenId}}' }] }, tests: ['if (pm.response.code === 201) pm.environment.set("paymentBookingId", pm.response.json().data.id);'] }),
    makeRequest({ name: 'Create Stripe payment with idempotency key', method: 'POST', url: '{{baseUrl}}/api/v1/payments', expected: 201, layer: L1, module, input: 'Fresh booking / Stripe sandbox', auth: 'passengerToken', pre: ['pm.collectionVariables.set("paymentIdempotencyKey", pm.variables.replaceIn("{{$randomUUID}}"));'], headers: [{ key: 'Idempotency-Key', value: '{{paymentIdempotencyKey}}', type: 'text' }], body: { bookingId: '{{paymentBookingId}}', method: 'STRIPE' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("createdPaymentId", pm.response.json().data.paymentId);'] }),
    makeRequest({ name: 'Replay identical Stripe payment request idempotently', method: 'POST', url: '{{baseUrl}}/api/v1/payments', expected: 201, layer: L1, module, input: 'Reused idempotency key', auth: 'passengerToken', headers: [{ key: 'Idempotency-Key', value: '{{paymentIdempotencyKey}}', type: 'text' }], body: { bookingId: '{{paymentBookingId}}', method: 'STRIPE' }, tests: ['if (pm.response.code === 201) pm.test("Idempotent replay returns the original payment", function () { pm.expect(pm.response.json().data.paymentId).to.eql(pm.environment.get("createdPaymentId")); });'] }),
    makeRequest({ name: 'Reject same key with different fingerprint', method: 'POST', url: '{{baseUrl}}/api/v1/payments', expected: 409, expectedError: 'IDEMPOTENCY_CONFLICT', layer: L1, module, input: 'Reused key / changed body', auth: 'passengerToken', headers: [{ key: 'Idempotency-Key', value: '{{paymentIdempotencyKey}}', type: 'text' }], body: { bookingId: '{{paymentBookingId}}', method: 'MOMO' } }),
    makeRequest({ name: 'Reject payment without idempotency key', method: 'POST', url: '{{baseUrl}}/api/v1/payments', expected: 400, layer: L1, module, input: 'Missing required header', auth: 'passengerToken', body: { bookingId: '{{paymentBookingId}}', method: 'MOMO' } }),
    makeRequest({ name: 'Payment creation without token', method: 'POST', url: '{{baseUrl}}/api/v1/payments', expected: 401, layer: L1, module, input: 'Missing auth', headers: [{ key: 'Idempotency-Key', value: '{{$randomUUID}}', type: 'text' }], body: { bookingId: seed.pendingBookingId, method: 'MOMO' } }),
    makeRequest({ name: 'Get completed seeded payment', method: 'GET', url: `{{baseUrl}}/api/v1/payments/${seed.paymentId}`, expected: 200, layer: L1, module, input: 'Fixed seed', auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Get payment by booking', method: 'GET', url: `{{baseUrl}}/api/v1/bookings/${seed.bookingId}/payment`, expected: 200, layer: L1, module, input: 'Fixed seed', auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Cancel freshly created processing payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments/{{createdPaymentId}}/cancel', expected: 200, layer: L1, module, input: 'Fresh fixture', auth: 'passengerToken', body: { reason: 'Automated cancellation test' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin refund of unknown payment returns not found', method: 'POST', url: '{{baseUrl}}/api/v1/payments/ffffffff-ffff-4fff-8fff-ffffffffffff/refund', expected: 404, layer: L1, module, input: 'Fixed missing', auth: 'adminToken', body: { reason: 'TICKET_ISSUANCE_FAILED' } }),
    makeRequest({ name: 'Passenger cannot refund payment', method: 'POST', url: `{{baseUrl}}/api/v1/payments/${seed.paymentId}/refund`, expected: 403, layer: L1, module, input: 'RBAC', auth: 'passengerToken', body: { reason: 'Unauthorized refund attempt' } }),
    makeRequest({ name: 'MoMo IPN acknowledges invalid signature without accepting payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments/momo-ipn', expected: 200, layer: L1, module, input: 'Invalid provider signature', body: { orderId: seed.processingPaymentId, transId: '{{$randomUUID}}', resultCode: 0, responseTime: '{{$timestamp}}000', signature: 'invalid-signature' }, tests: ['pm.test("Invalid signature is rejected in MoMo acknowledgment", () => pm.expect(pm.response.json().resultCode).to.eql(99));'] })
  ];
  writeJson('1-isolated-service/04_Payment.postman_collection.json', collection('04. Isolated — Payment', 'SRS 3.4; APIs.md sections 6 and 12.3. Provider callback negative test only; no client-side success forgery.', [bootstrap(L1, module, ['admin', 'passenger']), folder('01 - Payment lifecycle, idempotency and RBAC', items)]));
}

// ---------------------------------------------------------------------------
// Layer 1.5 — Loyalty, voucher and tier rules
// ---------------------------------------------------------------------------
{
  const module = 'Loyalty/Voucher/Tier';
  const loyalty = [
    makeRequest({ name: 'Get own loyalty balance', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/me', expected: 200, layer: L1, module, auth: 'passengerToken', tests: [...envelopeAssertions(), 'if (pm.response.code === 200) pm.test("Points are non-negative", () => pm.expect(pm.response.json().data.pointsBalance).to.be.at.least(0));'] }),
    makeRequest({ name: 'Get own loyalty history', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/me/history?page=1&pageSize=20', expected: 200, layer: L1, module, auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin gets seeded member', method: 'GET', url: `{{baseUrl}}/api/v1/loyalty/users/${seed.passengerUserId}`, expected: 200, layer: L1, module, input: 'Fixed seed', auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Passenger cannot inspect another member', method: 'GET', url: `{{baseUrl}}/api/v1/loyalty/users/${seed.passenger2UserId}`, expected: 403, layer: L1, module, input: 'RBAC', auth: 'passengerToken' }),
    makeRequest({ name: 'Reject adjustment that would make balance negative', method: 'POST', url: `{{baseUrl}}/api/v1/loyalty/users/${seed.passengerUserId}/adjustments`, expected: 422, layer: L1, module, input: 'Fixed invalid', auth: 'adminToken', body: { type: 'REDEEM', points: 999999, reason: 'Negative balance guard', referenceId: '{{$randomUUID}}' } })
  ];
  const voucher = [
    makeRequest({ name: 'List available vouchers', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers?page=1&pageSize=20', expected: 200, layer: L1, module, auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Validate seeded available voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/validate', expected: 200, layer: L1, module, input: 'Fixed seed', auth: 'passengerToken', body: { code: 'WELCOME10', bookingId: seed.pendingBookingId, orderAmount: '1000000.00' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Reject expired voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/validate', expected: 422, layer: L1, module, input: 'Fixed seed invalid', auth: 'passengerToken', body: { code: 'EXPIREDVOUCHER', bookingId: seed.pendingBookingId, orderAmount: '1000000.00' } }),
    makeRequest({ name: 'Redeem of unknown voucher returns not found', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/ffffffff-ffff-4fff-8fff-ffffffffffff/redeem', expected: 404, layer: L1, module, input: 'Fixed missing', auth: 'passengerToken', body: { points: 500 } }),
    makeRequest({ name: 'Public caller cannot restore a voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/ffffffff-ffff-4fff-8fff-ffffffffffff/restore', expected: 401, layer: L1, module, input: 'Missing internal authentication' }),
    makeRequest({ name: 'Admin creates dynamic catalog voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', expected: 201, layer: L1, module, input: 'Pre-request', auth: 'adminToken', pre: ['pm.collectionVariables.set("dynamicVoucherCode", `AUTO${String(Date.now()).slice(-10)}`); pm.collectionVariables.set("voucherExpiry", new Date(Date.now()+30*86400000).toISOString());'], body: { code: '{{dynamicVoucherCode}}', discountType: 'PERCENT', discountValue: '10.00', expiresAt: '{{voucherExpiry}}' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("createdVoucherId", pm.response.json().data.id);'] }),
    makeRequest({ name: 'Reject duplicate catalog voucher code', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', expected: 409, expectedError: 'RESOURCE_CONFLICT', layer: L1, module, input: 'Reused dynamic', auth: 'adminToken', body: { code: '{{dynamicVoucherCode}}', discountType: 'PERCENT', discountValue: '10.00', expiresAt: '{{voucherExpiry}}' } }),
    makeRequest({ name: 'Get dynamic voucher detail', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers/{{createdVoucherId}}', expected: 200, layer: L1, module, input: 'Extracted', auth: 'passengerToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Status change of unknown member voucher returns not found', method: 'PATCH', url: '{{baseUrl}}/api/v1/vouchers/ffffffff-ffff-4fff-8fff-ffffffffffff/status', expected: 404, layer: L1, module, input: 'Fixed missing', auth: 'adminToken', body: { status: 'CANCELLED', reason: 'Automation negative test' } }),
    makeRequest({ name: 'Admin soft deletes dynamic voucher', method: 'DELETE', url: '{{baseUrl}}/api/v1/vouchers/{{createdVoucherId}}', expected: 204, layer: L1, module, input: 'Extracted', auth: 'adminToken' }),
    makeRequest({ name: 'Bulk issue vouchers from documented contract', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/bulk', expected: 202, layer: L1, module, input: 'Pre-request', auth: 'adminToken', pre: ['pm.collectionVariables.set("bulkPrefix", `B${String(Date.now()).slice(-8)}`);'], body: { quantity: 2, prefix: '{{bulkPrefix}}', discountType: 'FIXED', discountValue: '100000.00', ownerUserId: null, expiresAt: '{{voucherExpiry}}' }, tests: envelopeAssertions() })
  ];
  const tier = [
    makeRequest({ name: 'List active tier rules', method: 'GET', url: '{{baseUrl}}/api/v1/tier-rules', expected: 200, layer: L1, module, tests: envelopeAssertions() }),
    makeRequest({ name: 'Reject duplicate active Gold tier rule', method: 'POST', url: '{{baseUrl}}/api/v1/tier-rules', expected: 409, expectedError: 'RESOURCE_CONFLICT', layer: L1, module, input: 'Fixed duplicate', auth: 'adminToken', body: { tier: 'GOLD', minimumPoints: 1000, minimumFlightMiles: 5000 } }),
    makeRequest({ name: 'Admin updates seeded Gold thresholds idempotently', method: 'PATCH', url: `{{baseUrl}}/api/v1/tier-rules/${seed.tierRuleId}`, expected: 200, layer: L1, module, input: 'Fixed seed', auth: 'adminToken', body: { minimumPoints: 1000, minimumFlightMiles: 5000 }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin keeps seeded Gold tier active', method: 'PATCH', url: `{{baseUrl}}/api/v1/tier-rules/${seed.tierRuleId}/status`, expected: 200, layer: L1, module, input: 'Fixed seed / idempotent', auth: 'adminToken', body: { status: 'ACTIVE', reason: 'Automation idempotent status test' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Passenger cannot update tier policy', method: 'PATCH', url: `{{baseUrl}}/api/v1/tier-rules/${seed.tierRuleId}`, expected: 403, layer: L1, module, input: 'RBAC', auth: 'passengerToken', body: { minimumPoints: 1, minimumFlightMiles: 1 } }),
    makeRequest({ name: 'Delete of unknown tier rule returns not found', method: 'DELETE', url: '{{baseUrl}}/api/v1/tier-rules/ffffffff-ffff-4fff-8fff-ffffffffffff', expected: 404, layer: L1, module, input: 'Fixed missing', auth: 'adminToken' })
  ];
  writeJson('1-isolated-service/05_Loyalty_Voucher_Tier.postman_collection.json', collection('05. Isolated — Loyalty, Voucher & Tier', 'SRS 3.5; APIs.md sections 7 and 12.4.', [bootstrap(L1, module, ['admin', 'passenger']), folder('01 - Loyalty and RBAC', loyalty), folder('02 - Voucher lifecycle', voucher), folder('03 - Tier policies', tier)]));
}

// ---------------------------------------------------------------------------
// Layer 1.6 — Analytics and reporting
// ---------------------------------------------------------------------------
{
  const module = 'Analytics/Reporting';
  const items = [
    makeRequest({ name: 'Admin gets dashboard preset', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?preset=TODAY', expected: 200, layer: L1, module, auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin gets revenue by airline', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from={{reportFrom}}&to={{reportTo}}&groupBy=airline', expected: 200, layer: L1, module, input: 'Pre-request', auth: 'adminToken', pre: ['pm.collectionVariables.set("reportTo", new Date().toISOString()); pm.collectionVariables.set("reportFrom", new Date(Date.now()-7*86400000).toISOString());'], tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin gets flight load factor', method: 'GET', url: `{{baseUrl}}/api/v1/reports/load-factor?from={{reportFrom}}&to={{reportTo}}&flightId=${seed.flightId}`, expected: 200, layer: L1, module, input: 'Pre-request + seed', auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin lists snapshots', method: 'GET', url: '{{baseUrl}}/api/v1/reports/snapshots?snapshotType=DAILY&from={{reportFrom}}&to={{reportTo}}', expected: 200, layer: L1, module, input: 'Pre-request', auth: 'adminToken', tests: envelopeAssertions() }),
    makeRequest({ name: 'Admin queues snapshot rebuild', method: 'POST', url: '{{baseUrl}}/api/v1/reports/snapshots/rebuild', expected: 202, layer: L1, module, input: 'Pre-request', auth: 'adminToken', body: { snapshotType: 'DAILY', from: '{{reportFrom}}', to: '{{reportTo}}' }, tests: envelopeAssertions() }),
    makeRequest({ name: 'Passenger cannot access dashboard', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?preset=TODAY', expected: 403, layer: L1, module, input: 'RBAC', auth: 'passengerToken' }),
    makeRequest({ name: 'Dashboard without token', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?preset=TODAY', expected: 401, layer: L1, module, input: 'Missing auth' })
  ];
  writeJson('1-isolated-service/06_Analytics_Reporting.postman_collection.json', collection('06. Isolated — Analytics & Reporting', 'SRS 3.8; APIs.md sections 9 and 12.5.', [bootstrap(L1, module, ['admin', 'passenger']), folder('01 - Reports and RBAC', items)]));
}

// ---------------------------------------------------------------------------
// Layer 2 — Cross-service response contract validation
// ---------------------------------------------------------------------------
{
  const module = 'Cross-service contracts';
  const uuidSchema = { type: 'string', pattern: '^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$' };
  const isoDateTimeSchema = { type: 'string', format: 'date-time' };
  const moneySchema = { type: 'string', pattern: '^\\d+\\.\\d{2}$' };
  const strictObject = (required, properties) => ({ type: 'object', required, properties, additionalProperties: false });
  const baseEnvelopeSchema = {
    type: 'object',
    required: ['success', 'message', 'data', 'error', 'timestamp', 'requestId'],
    properties: {
      success: { enum: [true] },
      message: { type: 'string' },
      error: { type: 'null' },
      timestamp: isoDateTimeSchema,
      requestId: uuidSchema
    },
    additionalProperties: false
  };
  const schemaTest = (dataSchema, label) => {
    const schema = JSON.parse(JSON.stringify(baseEnvelopeSchema));
    schema.properties.data = dataSchema;
    return [
      `const expectedSchema = ${JSON.stringify(schema, null, 2)};`,
      `pm.test(${JSON.stringify(`Contract schema: ${label}`)}, function () { pm.response.to.have.jsonSchema(expectedSchema); });`
    ];
  };
  const items = [
    login('Contract bootstrap admin login', 'admin@aero.test', 'adminToken', L2, module, true),
    login('Contract bootstrap passenger login', 'passenger1@aero.test', 'passengerToken', L2, module),
    makeRequest({ name: 'Gateway health envelope', method: 'GET', url: '{{baseUrl}}/health', expected: 200, layer: L2, module, tests: schemaTest(strictObject(['status'], { status: { enum: ['UP'] } }), 'gateway health') }),
    makeRequest({ name: 'User profile schema', method: 'GET', url: '{{baseUrl}}/api/v1/users/me', expected: 200, layer: L2, module, auth: 'passengerToken', tests: schemaTest(strictObject(
      ['id', 'email', 'fullName', 'phone', 'dateOfBirth', 'role', 'status', 'createdAt', 'updatedAt'],
      { id: uuidSchema, email: { type: 'string', format: 'email' }, fullName: { type: 'string' }, phone: { type: 'string' }, dateOfBirth: { type: 'string', format: 'date' }, role: { enum: ['PASSENGER', 'ADMIN'] }, status: { enum: ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'INACTIVE'] }, createdAt: isoDateTimeSchema, updatedAt: isoDateTimeSchema }
    ), 'identity profile') }),
    makeRequest({ name: 'Flight search schema', method: 'GET', url: '{{baseUrl}}/api/v1/flights/search?departureAirport=HAN&arrivalAirport=SGN&departureDate={{contractSearchDate}}', expected: 200, layer: L2, module, input: 'Pre-request', pre: ['pm.collectionVariables.set("contractSearchDate", new Date(Date.now()+2*86400000).toISOString().slice(0,10));'], tests: schemaTest(strictObject(
      ['items', 'page', 'pageSize', 'totalItems', 'totalPages'],
      {
        items: { type: 'array', items: strictObject(['id', 'flightNumber', 'airline', 'departure', 'arrival', 'status', 'prices'], {
          id: uuidSchema,
          flightNumber: { type: 'string' },
          airline: strictObject(['id', 'code', 'name'], { id: uuidSchema, code: { type: 'string' }, name: { type: 'string' } }),
          departure: strictObject(['airportId', 'iataCode', 'time'], { airportId: uuidSchema, iataCode: { type: 'string', pattern: '^[A-Z]{3}$' }, time: isoDateTimeSchema }),
          arrival: strictObject(['airportId', 'iataCode', 'time'], { airportId: uuidSchema, iataCode: { type: 'string', pattern: '^[A-Z]{3}$' }, time: isoDateTimeSchema }),
          status: { enum: ['SCHEDULED', 'DELAYED'] },
          prices: strictObject(['economy', 'business'], { economy: moneySchema, business: moneySchema })
        }) },
        page: { type: 'integer', minimum: 1 }, pageSize: { type: 'integer', minimum: 1 }, totalItems: { type: 'integer', minimum: 0 }, totalPages: { type: 'integer', minimum: 0 }
      }
    ), 'flight search page') }),
    makeRequest({ name: 'Airport detail schema', method: 'GET', url: `{{baseUrl}}/api/v1/airports/${seed.departureAirportId}`, expected: 200, layer: L2, module, input: 'Fixed seed', auth: 'adminToken', tests: schemaTest(strictObject(
      ['id', 'iataCode', 'icaoCode', 'name', 'city', 'country', 'timezone', 'status', 'createdAt', 'updatedAt'],
      { id: uuidSchema, iataCode: { type: 'string', pattern: '^[A-Z]{3}$' }, icaoCode: { type: 'string', pattern: '^[A-Z]{4}$' }, name: { type: 'string' }, city: { type: 'string' }, country: { type: 'string' }, timezone: { type: 'string' }, status: { enum: ['ACTIVE', 'UNDER_MAINTENANCE', 'INACTIVE'] }, createdAt: isoDateTimeSchema, updatedAt: isoDateTimeSchema }
    ), 'airport') }),
    makeRequest({ name: 'Seat map schema', method: 'GET', url: `{{baseUrl}}/api/v1/flights/${seed.flightId}/seats`, expected: 200, layer: L2, module, input: 'Fixed seed', tests: schemaTest(strictObject(['flightId', 'items'], {
      flightId: uuidSchema,
      items: { type: 'array', items: strictObject(['id', 'seatNumber', 'cabinClass', 'status', 'temporarilyLocked'], { id: uuidSchema, seatNumber: { type: 'string' }, cabinClass: { enum: ['ECONOMY', 'BUSINESS'] }, status: { enum: ['AVAILABLE', 'LOCKED', 'SOLD'] }, temporarilyLocked: { type: 'boolean' } }) }
    }), 'seat map') }),
    makeRequest({ name: 'Booking detail schema', method: 'GET', url: `{{baseUrl}}/api/v1/bookings/${seed.bookingId}`, expected: 200, layer: L2, module, input: 'Fixed seed', auth: 'passengerToken', tests: schemaTest(strictObject(
      ['id', 'flightId', 'userId', 'status', 'subtotalAmount', 'discountAmount', 'totalAmount', 'sagaId', 'tickets'],
      { id: uuidSchema, flightId: uuidSchema, userId: uuidSchema, status: { enum: ['PENDING_PAYMENT', 'CONFIRMED', 'PAYMENT_FAILED', 'EXPIRED', 'CANCELLED'] }, subtotalAmount: moneySchema, discountAmount: moneySchema, totalAmount: moneySchema, expiresAt: { type: ['string', 'null'], format: 'date-time' }, paymentDeadline: { type: ['string', 'null'], format: 'date-time' }, sagaId: uuidSchema, tickets: { type: 'array' } }
    ), 'booking detail') }),
    makeRequest({ name: 'Ticket detail schema', method: 'GET', url: `{{baseUrl}}/api/v1/tickets/${seed.ticketId}`, expected: 200, layer: L2, module, input: 'Fixed seed', auth: 'passengerToken', tests: schemaTest(strictObject(
      ['id', 'bookingId', 'seatNumber', 'cabinClass', 'pnrCode', 'status', 'qrCode', 'issuedAt'],
      { id: uuidSchema, bookingId: uuidSchema, seatNumber: { type: 'string' }, cabinClass: { enum: ['ECONOMY', 'BUSINESS'] }, pnrCode: { type: 'string' }, status: { enum: ['LOCKED', 'ISSUED', 'VOIDED', 'USED'] }, qrCode: { type: ['string', 'null'] }, issuedAt: { type: ['string', 'null'], format: 'date-time' }, usedAt: { type: ['string', 'null'], format: 'date-time' } }
    ), 'ticket detail') }),
    makeRequest({ name: 'Payment detail schema', method: 'GET', url: `{{baseUrl}}/api/v1/payments/${seed.paymentId}`, expected: 200, layer: L2, module, input: 'Fixed seed', auth: 'passengerToken', tests: schemaTest(strictObject(
      ['paymentId', 'bookingId', 'amount', 'method', 'status', 'providerTransactionId', 'expiresAt'],
      { paymentId: uuidSchema, bookingId: uuidSchema, amount: moneySchema, method: { enum: ['MOMO', 'STRIPE'] }, status: { enum: ['PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REFUNDED'] }, providerTransactionId: { type: ['string', 'null'] }, expiresAt: isoDateTimeSchema }
    ), 'payment detail') }),
    makeRequest({ name: 'Loyalty member schema', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/me', expected: 200, layer: L2, module, auth: 'passengerToken', tests: schemaTest(strictObject(
      ['userId', 'tier', 'pointsBalance', 'flightMiles', 'updatedAt'],
      { userId: uuidSchema, tier: { enum: ['SILVER', 'GOLD', 'DIAMOND'] }, pointsBalance: { type: 'integer', minimum: 0 }, flightMiles: { type: 'integer', minimum: 0 }, updatedAt: isoDateTimeSchema }
    ), 'loyalty member') }),
    makeRequest({ name: 'Voucher validation schema', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/validate', expected: 200, layer: L2, module, input: 'Fixed seed', auth: 'passengerToken', body: { code: 'WELCOME10', bookingId: seed.pendingBookingId, orderAmount: '1000000.00' }, tests: schemaTest(strictObject(
      ['voucherId', 'code', 'discountType', 'discountValue', 'discountAmount', 'finalEstimatedAmount', 'expiresAt'],
      { voucherId: uuidSchema, code: { type: 'string' }, discountType: { enum: ['PERCENT', 'FIXED'] }, discountValue: moneySchema, discountAmount: moneySchema, finalEstimatedAmount: moneySchema, expiresAt: isoDateTimeSchema }
    ), 'voucher validation') }),
    makeRequest({ name: 'Tier rules schema', method: 'GET', url: '{{baseUrl}}/api/v1/tier-rules', expected: 200, layer: L2, module, tests: schemaTest(strictObject(['items'], {
      items: { type: 'array', items: strictObject(['id', 'tier', 'minimumPoints', 'minimumFlightMiles', 'status'], { id: uuidSchema, tier: { enum: ['SILVER', 'GOLD', 'DIAMOND'] }, minimumPoints: { type: 'integer', minimum: 0 }, minimumFlightMiles: { type: 'integer', minimum: 0 }, status: { enum: ['ACTIVE', 'INACTIVE'] } }) }
    }), 'tier rules') }),
    makeRequest({ name: 'Notification list schema', method: 'GET', url: '{{baseUrl}}/api/v1/notifications?page=1&pageSize=20', expected: 200, layer: L2, module, auth: 'passengerToken', tests: schemaTest(strictObject(
      ['items', 'page', 'pageSize', 'totalItems', 'totalPages'],
      { items: { type: 'array', items: strictObject(['id', 'channel', 'template', 'status', 'timestamp'], { id: { type: 'string' }, channel: { enum: ['EMAIL', 'SMS', 'PUSH'] }, template: { type: 'string' }, status: { enum: ['SENT', 'FAILED', 'RETRYING'] }, timestamp: isoDateTimeSchema, providerResponse: { type: ['object', 'null'] } }) }, page: { type: 'integer', minimum: 1 }, pageSize: { type: 'integer', minimum: 1 }, totalItems: { type: 'integer', minimum: 0 }, totalPages: { type: 'integer', minimum: 0 } }
    ), 'notification list') }),
    makeRequest({ name: 'Dashboard schema', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?preset=TODAY', expected: 200, layer: L2, module, auth: 'adminToken', tests: schemaTest(strictObject(['period', 'metrics'], {
      period: strictObject(['from', 'to'], { from: isoDateTimeSchema, to: isoDateTimeSchema }),
      metrics: strictObject(['totalRevenue', 'successfulBookings', 'soldSeats', 'totalSeats', 'loadFactor'], { totalRevenue: moneySchema, successfulBookings: { type: 'integer', minimum: 0 }, soldSeats: { type: 'integer', minimum: 0 }, totalSeats: { type: 'integer', minimum: 0 }, loadFactor: { type: 'number', minimum: 0, maximum: 1 } })
    }), 'analytics dashboard') })
  ];
  writeJson('2-contract/01_Contract_Schema_Validation.postman_collection.json', collection('Layer 2 — Contract & Schema Validation', 'Representative consumer-facing contracts for every bounded context. Schemas follow APIs.md, not current implementation shortcuts.', [folder('01 - Cross-service schemas', items)]));
}

// ---------------------------------------------------------------------------
// Layer 3 — Cross-service Saga happy path and compensation
// ---------------------------------------------------------------------------
{
  const module = 'Booking Saga';
  const pollingScript = (expectedStatuses, retryVar, pendingStatuses, finalLabel) => [
    'const jsonData = pm.response.json();',
    `let retryCount = Number(pm.environment.get(${JSON.stringify(retryVar)}) || 0);`,
    'const maxRetries = 4;',
    'const pollInterval = 1000;',
    'const bookingStatus = jsonData.data.bookingStatus || jsonData.data.status;',
    `if (${JSON.stringify(pendingStatuses)}.includes(bookingStatus) && retryCount < maxRetries) {`,
    `  pm.environment.set(${JSON.stringify(retryVar)}, retryCount + 1);`,
    '  const setNext = pm.execution && pm.execution.setNextRequest ? pm.execution.setNextRequest.bind(pm.execution) : postman.setNextRequest;',
    '  setTimeout(function () { setNext(pm.info.requestName); }, pollInterval);',
    '} else {',
    `  pm.environment.unset(${JSON.stringify(retryVar)});`,
    `  pm.test(${JSON.stringify(finalLabel)}, function () { pm.expect(bookingStatus).to.be.oneOf(${JSON.stringify(expectedStatuses)}); });`,
    '}'
  ];
  const selectSeats = makeRequest({
    name: 'Discover two currently available seats', method: 'GET', url: `{{baseUrl}}/api/v1/flights/${seed.flightId}/seats?includeTemporaryLocks=true`, expected: 200, layer: L3, module, input: 'Fixed seed + response-derived',
    tests: [
      ...envelopeAssertions(),
      'if (pm.response.code === 200) {',
      '  const available = pm.response.json().data.items.filter(s => s.status === "AVAILABLE" && !s.temporarilyLocked);',
      '  pm.test("At least two seats are available for Saga tests", () => pm.expect(available.length).to.be.at.least(2));',
      '  if (available.length >= 2) { pm.environment.set("happySeat", available[0].seatNumber); pm.environment.set("compSeat", available[1].seatNumber); }',
      '}'
    ]
  });
  const happy = [
    makeRequest({ name: 'Happy — lock selected seat', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', expected: 201, layer: L3, module, input: 'Response-derived + dynamic', auth: 'passengerToken', body: { flightId: seed.flightId, seatNumbers: ['{{happySeat}}'], sessionId: '{{$randomUUID}}' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("happyLockId", pm.response.json().data.lockId);'] }),
    makeRequest({ name: 'Happy — create pending booking', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', expected: 201, layer: L3, module, input: 'Extracted + pre-request', auth: 'passengerToken', pre: ['pm.collectionVariables.set("happyCitizenId", `079${String(Date.now()).slice(-9)}`);'], body: { flightId: seed.flightId, seatLockId: '{{happyLockId}}', passengers: [{ fullName: 'Saga Happy Passenger', identityDocument: '{{happyCitizenId}}' }] }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("happyBookingId", pm.response.json().data.id || pm.response.json().data.bookingId);'] }),
    makeRequest({ name: 'Happy — initiate payment idempotently', method: 'POST', url: '{{baseUrl}}/api/v1/payments', expected: 201, layer: L3, module, input: 'Extracted + pre-request', auth: 'passengerToken', pre: ['pm.collectionVariables.set("happyIdempotencyKey", pm.variables.replaceIn("{{$randomUUID}}"));'], headers: [{ key: 'Idempotency-Key', value: '{{happyIdempotencyKey}}', type: 'text' }], body: { bookingId: '{{happyBookingId}}', method: 'MOMO' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("happyPaymentId", pm.response.json().data.paymentId);'] }),
    makeRequest({ name: 'Happy — local payment simulator returns success', method: 'POST', url: '{{baseUrl}}/api/v1/payments/mock-simulate', expected: 200, layer: L3, module, input: 'Local/testing only', body: { paymentId: '{{happyPaymentId}}', action: 'SUCCESS' } }),
    makeRequest({ name: 'Happy — poll booking Saga status', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{happyBookingId}}/status', expected: 200, layer: L3, module, input: 'Extracted / polling', auth: 'passengerToken', tests: pollingScript(['CONFIRMED'], 'happy_saga_retry_count', ['PENDING_PAYMENT'], 'Happy Saga reaches CONFIRMED') }),
    makeRequest({ name: 'Happy — ticket is eventually issued', method: 'GET', url: '{{baseUrl}}/api/v1/tickets?page=1&pageSize=100&flightId={{flightId}}', expected: 200, layer: L3, module, input: 'Seed + eventual state', auth: 'passengerToken', tests: [...envelopeAssertions(), 'if (pm.response.code === 200) pm.test("Issued ticket exists for Saga booking", function () { const items=pm.response.json().data.items; pm.expect(items.some(t => (t.bookingId === pm.environment.get("happyBookingId")) && t.status === "ISSUED")).to.eql(true); });'] })
  ];
  const compensate = [
    makeRequest({ name: 'Compensation — lock second selected seat', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', expected: 201, layer: L3, module, input: 'Response-derived + dynamic', auth: 'passengerToken', body: { flightId: seed.flightId, seatNumbers: ['{{compSeat}}'], sessionId: '{{$randomUUID}}' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("compLockId", pm.response.json().data.lockId);'] }),
    makeRequest({ name: 'Compensation — create valid pending booking', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', expected: 201, layer: L3, module, input: 'Extracted + pre-request', auth: 'passengerToken', pre: ['pm.collectionVariables.set("compCitizenId", `079${String(Date.now()).slice(-9)}`);'], body: { flightId: seed.flightId, seatLockId: '{{compLockId}}', passengers: [{ fullName: 'Saga Compensation Passenger', identityDocument: '{{compCitizenId}}' }] }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("compBookingId", pm.response.json().data.id || pm.response.json().data.bookingId);'] }),
    makeRequest({ name: 'Compensation — initiate payment', method: 'POST', url: '{{baseUrl}}/api/v1/payments', expected: 201, layer: L3, module, input: 'Extracted + pre-request', auth: 'passengerToken', pre: ['pm.collectionVariables.set("compIdempotencyKey", pm.variables.replaceIn("{{$randomUUID}}"));'], headers: [{ key: 'Idempotency-Key', value: '{{compIdempotencyKey}}', type: 'text' }], body: { bookingId: '{{compBookingId}}', method: 'MOMO' }, tests: [...envelopeAssertions(), 'if (pm.response.code === 201) pm.environment.set("compPaymentId", pm.response.json().data.paymentId);'] }),
    makeRequest({ name: 'Compensation — local payment simulator returns failure', method: 'POST', url: '{{baseUrl}}/api/v1/payments/mock-simulate', expected: 200, layer: L3, module, input: 'Local/testing only', body: { paymentId: '{{compPaymentId}}', action: 'FAIL' } }),
    makeRequest({ name: 'Compensation — poll failed booking status', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{compBookingId}}/status', expected: 200, layer: L3, module, input: 'Extracted / polling', auth: 'passengerToken', tests: pollingScript(['PAYMENT_FAILED', 'CANCELLED'], 'comp_saga_retry_count', ['PENDING_PAYMENT'], 'Compensating Saga reaches PAYMENT_FAILED or CANCELLED') }),
    makeRequest({ name: 'Compensation — seat becomes available again', method: 'GET', url: `{{baseUrl}}/api/v1/flights/${seed.flightId}/seats?includeTemporaryLocks=true`, expected: 200, layer: L3, module, input: 'Eventual state', tests: [...envelopeAssertions(), 'if (pm.response.code === 200) pm.test("Compensated seat is AVAILABLE", function () { const seat=pm.response.json().data.items.find(s => s.seatNumber === pm.environment.get("compSeat")); pm.expect(seat).to.exist; pm.expect(seat.status).to.eql("AVAILABLE"); pm.expect(seat.temporarilyLocked).to.eql(false); });'] })
  ];
  const cleanup = [
    makeRequest({ name: 'Cleanup — cancel happy-path booking', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/{{happyBookingId}}/cancel', expected: 202, layer: L3, module, input: 'Extracted', auth: 'passengerToken', body: { reason: 'Postman repeatability cleanup' }, tests: envelopeAssertions() })
  ];
  writeJson('3-end-to-end/01_Saga_Cross_Service_Flows.postman_collection.json', collection('Layer 3 — Cross-Service Booking Saga', 'Happy path and payment-failure compensation with bounded eventual-consistency polling (4 retries x 1 second). Requires Payment APP_ENV=local/testing for mock-simulate; this endpoint is disabled in production.', [bootstrap(L3, module, ['passenger']), folder('01 - Test data discovery', [selectSeats]), folder('02 - Happy path', happy), folder('03 - Payment failure compensation', compensate), folder('99 - Repeatability cleanup', cleanup)]));
}

// Environment with fixed values sourced from init-db seed files.
const envValues = [
  ['baseUrl', 'http://localhost'],
  ['mockServerUrl', 'http://localhost:1080'],
  ['token', ''], ['adminToken', ''], ['passengerToken', ''], ['passenger2Token', ''],
  ['seedPassword', ''],
  ...Object.entries(seed),
  ['registeredUserId', ''], ['createdAirportId', ''], ['createdAirlineId', ''], ['createdPlaneId', ''], ['createdFlightId', ''],
  ['seatLockId', ''], ['bookingSeatLockId', ''], ['createdBookingId', ''], ['createdPaymentId', ''], ['createdVoucherId', ''], ['campaignId', ''],
  ['happySeat', ''], ['happyLockId', ''], ['happyBookingId', ''], ['happyPaymentId', ''], ['compSeat', ''], ['compLockId', ''], ['compBookingId', ''], ['compPaymentId', ''],
  ['happy_saga_retry_count', '0'], ['comp_saga_retry_count', '0'],
  ...['googleAuthorizationCode', 'emailVerificationToken', 'emailChangeOtp', 'seedPasswordPlaintext',
    'createdDepartureAirportId', 'createdArrivalAirportId', 'unexpectedAirportId', 'unexpectedAirlineId',
    'unexpectedPlaneTotalId', 'unexpectedPlaneDuplicateId', 'unexpectedPlaneClassId', 'seedPnrCode',
    'seedLockedPnrCode', 'lockedTicketId', 'issuedTicketQrCode', 'issuedTicketPnr', 'availableSeatA',
    'availableSeatB', 'availableSeatC', 'availableSeatD', 'availableSeatE', 'multiSeatLockId',
    'ownershipSeatLockId', 'createdBookingTicketId', 'createdBookingPnr', 'initiateBookingId',
    'initiateLockId', 'unexpectedAdminLockId', 'unexpectedOwnershipBookingId',
    'unexpectedProtectedBookingId', 'departedTicketId', 'fullBusinessFlightTicketId',
    'createdCancelPaymentId', 'createdCallbackPaymentId', 'minKeyPaymentId', 'maxKeyPaymentId',
    'unexpectedProtectedPaymentId', 'unexpectedAdminPaymentId', 'usedVoucherId', 'silverTierRuleId',
    'statusVoucherId', 'ownerVoucherId', 'boundaryVoucherId', 'unexpectedProtectedVoucherId',
    'createdTierRuleId', 'reportJobId', 'upgradePaymentReference'].map((key) => [key, ''])
].map(([key, value]) => ({ key, value, type: key.toLowerCase().includes('password') || key.toLowerCase().includes('token') ? 'secret' : 'default', enabled: true }));

writeJson('AERO_SOA.postman_environment.json', {
  id: 'e1b2c3d4-0000-0000-0000-000000000000',
  name: 'AERO_SOA_Environment',
  values: envValues,
  _postman_variable_scope: 'environment',
  _postman_exported_at: new Date().toISOString(),
  _postman_exported_using: 'AERO_SOA test/scripts/generate-postman.js'
});

const matrixHeader = [
  '# AERO_SOA — Test Matrix Summary',
  '',
  `Tổng cộng **${rows.length} kịch bản**. Nguồn: \`shared/docs/SRS.md\`, \`shared/docs/APIs.md\`, \`shared/docs/Saga_Transaction_Flow.md\` và schema/seed trong \`infrastructure/init-db\` + \`infrastructure/seed-data\`.`,
  '',
  '| STT | Tầng kiểm thử | Tên Kịch bản (Test Scenario) | Target Endpoint | Input Data Type | Expected Code & Assertion |',
  '| ---: | --- | --- | --- | --- | --- |'
];
const escapeCell = (value) => String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const matrixRows = rows.map((r) => `| ${r.stt} | ${escapeCell(r.layer)} | ${escapeCell(r.scenario)} | \`${escapeCell(r.endpoint)}\` | ${escapeCell(r.input)} | ${escapeCell(r.expected)} |`);
fs.writeFileSync(path.join(ROOT, 'TEST_MATRIX.md'), `${[...matrixHeader, ...matrixRows].join('\n')}\n`, 'utf8');

console.log(`Generated ${rows.length} scenarios across 8 Postman collections.`);
