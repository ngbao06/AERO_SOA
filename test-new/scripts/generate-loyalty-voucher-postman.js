const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const folders = [];
const event = (listen, exec) => ({ listen, script: { type: 'text/javascript', exec } });

function request({ kind, status, error, internal = false, name, method, url, token, body, headers = [], requires = [], pre = [], tests = [] }) {
  const needed = [...new Set([...(token ? [token] : []), ...requires])];
  const prerequisites = needed.length ? [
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
  if (prerequisites.length || pre.length || tests.length) item.event = [
    ...((prerequisites.length || pre.length) ? [event('prerequest', [...prerequisites, ...pre])] : []),
    ...(tests.length ? [event('test', tests)] : [])
  ];
  return item;
}

const folder = (name, item) => folders.push({ name, item });
const saveId = (variable, expression = 'data.id') => [
  'if ([200,201,202].includes(pm.response.code)) {',
  '  const data = pm.response.json().data;',
  `  const value = ${expression};`,
  `  if (value) pm.environment.set("${variable}", value);`,
  '}'
];
const tokenTests = (tokenName, role, userIdName) => [
  'if (pm.response.code === 200) {',
  '  const data = pm.response.json().data;',
  `  pm.environment.set("${tokenName}", data.accessToken);`,
  `  pm.environment.set("${userIdName}", data.user.id);`,
  '  pm.environment.set("token", data.accessToken);',
  `  pm.test("Login returns ${role}", () => { pm.expect(data.accessToken).to.be.a("string").and.not.empty; pm.expect(data.user.role).to.eql("${role}"); });`,
  '}'
];

folder('00 - Health check and run initialization', [
  request({
    kind: 'NORMAL', status: 200, name: 'Gateway health before Loyalty and Voucher tests', method: 'GET', url: '{{baseUrl}}/health',
    pre: [
      'const runUuid = pm.variables.replaceIn("{{$guid}}");',
      'const compact = runUuid.replace(/-/g, "").toUpperCase();',
      'pm.collectionVariables.set("loyaltyRunUuid", runUuid);',
      'pm.collectionVariables.set("voucherCode", `PM${compact.slice(0, 20)}`);',
      'pm.collectionVariables.set("statusVoucherCode", `ST${compact.slice(0, 20)}`);',
      'pm.collectionVariables.set("ownerVoucherCode", `OW${compact.slice(0, 20)}`);',
      'pm.collectionVariables.set("boundaryVoucherCode", `PC${compact.slice(0, 20)}`);',
      'pm.collectionVariables.set("bulkPrefix", `B${compact.slice(0, 8)}`);',
      'pm.collectionVariables.set("referenceId", pm.variables.replaceIn("{{$guid}}"));',
      'pm.collectionVariables.set("futureExpiry", new Date(Date.now() + 30 * 86400000).toISOString());',
      'pm.collectionVariables.set("pastExpiry", new Date(Date.now() - 86400000).toISOString());',
      'const volatile = ["adminToken","passengerToken","passenger2Token","createdVoucherId","statusVoucherId","ownerVoucherId","boundaryVoucherId","unexpectedProtectedVoucherId","createdTierRuleId","campaignId"];',
      'volatile.forEach((name) => pm.environment.unset(name));'
    ],
    tests: ['if (pm.response.code === 200) pm.test("Gateway reports UP", () => pm.expect(pm.response.json().data).to.deep.eql({ status: "UP" }));']
  })
]);

folder('01 - Bootstrap authentication', [
  request({ kind: 'NORMAL', status: 200, name: 'Login admin and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('adminToken', 'ADMIN', 'adminUserId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Login passenger and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger1@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('passengerToken', 'PASSENGER', 'passengerUserId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Login second passenger and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger2@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('passenger2Token', 'PASSENGER', 'passenger2UserId') }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject wrong admin password', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: 'WrongPassword!123' } })
]);

folder('02 - Loyalty profile and history', [
  request({ kind: 'NORMAL', status: 200, name: 'Passenger gets own loyalty summary', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/me', token: 'passengerToken', tests: ['if (pm.response.code === 200) pm.test("Loyalty summary belongs to caller", () => { const d=pm.response.json().data; pm.expect(d.userId).to.eql(pm.environment.get("passengerUserId")); pm.expect(d.pointsBalance).to.be.at.least(0); pm.expect(["SILVER","GOLD","DIAMOND"]).to.include(d.tier); });'] }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject loyalty summary without token', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/me' }),
  request({ kind: 'NORMAL', status: 200, name: 'Passenger gets loyalty history', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/me/history?page=1&pageSize=20', token: 'passengerToken', tests: ['if (pm.response.code === 200) pm.test("History is paginated", () => { const d=pm.response.json().data; pm.expect(d.items).to.be.an("array"); pm.expect(d.page).to.eql(1); pm.expect(d.pageSize).to.eql(20); });'] }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Accept maximum loyalty history page size', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/me/history?page=1&pageSize=100', token: 'passengerToken' }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject loyalty history page zero', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/me/history?page=0&pageSize=20', token: 'passengerToken' }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject loyalty history page size above 100', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/me/history?page=1&pageSize=101', token: 'passengerToken' })
]);

folder('03 - Loyalty administration', [
  request({ kind: 'NORMAL', status: 200, name: 'Admin gets loyalty member', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/users/{{passengerUserId}}', token: 'adminToken', requires: ['passengerUserId'] }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger reading another loyalty member', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/users/{{passenger2UserId}}', token: 'passengerToken', requires: ['passenger2UserId'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed loyalty user UUID', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/users/not-a-uuid', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Return not found for unknown loyalty member', method: 'GET', url: '{{baseUrl}}/api/v1/loyalty/users/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'adminToken' }),
  request({ kind: 'NORMAL', status: 201, name: 'Admin earns points for passenger', method: 'POST', url: '{{baseUrl}}/api/v1/loyalty/users/{{passenger2UserId}}/adjustments', token: 'adminToken', requires: ['passenger2UserId', 'referenceId'], body: { type: 'EARN', points: 25, reason: 'Postman isolated earn adjustment', referenceId: '{{referenceId}}' }, tests: ['if (pm.response.code === 201) pm.test("Earn adjustment is recorded", () => { const d=pm.response.json().data; pm.expect(d.type).to.eql("EARN"); pm.expect(d.points).to.eql(25); pm.expect(d.balanceAfter).to.be.at.least(25); });'] }),
  request({ kind: 'NORMAL', status: 201, name: 'Admin redeems earned points', method: 'POST', url: '{{baseUrl}}/api/v1/loyalty/users/{{passenger2UserId}}/adjustments', token: 'adminToken', requires: ['passenger2UserId'], body: { type: 'REDEEM', points: 25, reason: 'Postman isolated redeem adjustment' } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject zero adjustment points', method: 'POST', url: '{{baseUrl}}/api/v1/loyalty/users/{{passenger2UserId}}/adjustments', token: 'adminToken', requires: ['passenger2UserId'], body: { type: 'EARN', points: 0, reason: 'Zero points boundary' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject negative adjustment points', method: 'POST', url: '{{baseUrl}}/api/v1/loyalty/users/{{passenger2UserId}}/adjustments', token: 'adminToken', requires: ['passenger2UserId'], body: { type: 'EARN', points: -1, reason: 'Negative points test' } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject adjustment that makes balance negative', method: 'POST', url: '{{baseUrl}}/api/v1/loyalty/users/{{passengerUserId}}/adjustments', token: 'adminToken', requires: ['passengerUserId'], body: { type: 'REDEEM', points: 999999, reason: 'Insufficient balance test' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown adjustment type', method: 'POST', url: '{{baseUrl}}/api/v1/loyalty/users/{{passengerUserId}}/adjustments', token: 'adminToken', requires: ['passengerUserId'], body: { type: 'TRANSFER', points: 10, reason: 'Unknown adjustment type' } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject two-character adjustment reason', method: 'POST', url: '{{baseUrl}}/api/v1/loyalty/users/{{passengerUserId}}/adjustments', token: 'adminToken', requires: ['passengerUserId'], body: { type: 'EARN', points: 10, reason: 'No' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed adjustment reference UUID', method: 'POST', url: '{{baseUrl}}/api/v1/loyalty/users/{{passengerUserId}}/adjustments', token: 'adminToken', requires: ['passengerUserId'], body: { type: 'EARN', points: 10, reason: 'Malformed reference', referenceId: 'not-a-uuid' } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger loyalty adjustment', method: 'POST', url: '{{baseUrl}}/api/v1/loyalty/users/{{passengerUserId}}/adjustments', token: 'passengerToken', requires: ['passengerUserId'], body: { type: 'EARN', points: 10, reason: 'Unauthorized adjustment' } })
]);

folder('04 - Voucher discovery and validation', [
  request({ kind: 'NORMAL', status: 200, name: 'List available vouchers for passenger', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers?page=1&pageSize=20', token: 'passengerToken', tests: ['if (pm.response.code === 200) pm.test("Voucher list is paginated", () => { const d=pm.response.json().data; pm.expect(d.items).to.be.an("array"); pm.expect(d.page).to.eql(1); });'] }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Accept maximum voucher page size', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers?page=1&pageSize=100', token: 'passengerToken' }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject voucher page size above 100', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers?page=1&pageSize=101', token: 'passengerToken' }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject voucher list without token', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers' }),
  request({ kind: 'NORMAL', status: 200, name: 'Passenger gets public voucher detail', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers/{{voucherId}}', token: 'passengerToken', requires: ['voucherId'], tests: ['if (pm.response.code === 200) pm.test("Voucher detail matches requested ID", () => pm.expect(pm.response.json().data.id).to.eql(pm.environment.get("voucherId")));'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin gets voucher detail', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers/{{voucherId}}', token: 'adminToken', requires: ['voucherId'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed voucher UUID', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers/not-a-uuid', token: 'passengerToken' }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Return not found for unknown voucher', method: 'GET', url: '{{baseUrl}}/api/v1/vouchers/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'adminToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Validate available voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/validate', token: 'passengerToken', requires: ['bookingId'], body: { code: 'WELCOME10', bookingId: '{{bookingId}}' }, tests: ['if (pm.response.code === 200) pm.test("Validation returns WELCOME10", () => pm.expect(pm.response.json().data.code).to.eql("WELCOME10"));'] }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject expired voucher validation', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/validate', token: 'passengerToken', requires: ['bookingId'], body: { code: 'EXPIREDVOUCHER', bookingId: '{{bookingId}}' } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject used voucher validation', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/validate', token: 'passengerToken', requires: ['bookingId'], body: { code: 'USEDVOUCHER', bookingId: '{{bookingId}}' } }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject unknown voucher code', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/validate', token: 'passengerToken', requires: ['bookingId'], body: { code: 'NOTFOUND', bookingId: '{{bookingId}}' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed booking UUID in voucher validation', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/validate', token: 'passengerToken', body: { code: 'WELCOME10', bookingId: 'not-a-uuid' } }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject voucher validation without token', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/validate', requires: ['bookingId'], body: { code: 'WELCOME10', bookingId: '{{bookingId}}' } })
]);

const voucherBody = (code, owner = '{{passengerUserId}}', type = 'FIXED', value = '50000.00') => ({ code, discountType: type, discountValue: value, ownerUserId: owner, expiresAt: '{{futureExpiry}}' });

folder('05 - Voucher administration and bulk issuance', [
  request({ kind: 'NORMAL', status: 201, name: 'Admin creates dynamic voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'adminToken', requires: ['voucherCode', 'futureExpiry', 'passengerUserId'], body: voucherBody('{{voucherCode}}'), tests: saveId('createdVoucherId') }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject duplicate voucher code', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'adminToken', requires: ['voucherCode', 'futureExpiry', 'passengerUserId', 'createdVoucherId'], body: voucherBody('{{voucherCode}}') }),
  request({ kind: 'BOUNDARY', status: 201, name: 'Accept 100 percent voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'adminToken', requires: ['boundaryVoucherCode', 'futureExpiry'], body: voucherBody('{{boundaryVoucherCode}}', null, 'PERCENT', '100.00'), tests: saveId('boundaryVoucherId') }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject percent voucher above 100', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'adminToken', requires: ['futureExpiry'], body: voucherBody('OVER100', null, 'PERCENT', '100.01') }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject negative voucher value', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'adminToken', requires: ['futureExpiry'], body: voucherBody('NEGATIVE', null, 'FIXED', '-1.00') }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject voucher expiry in the past', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'adminToken', requires: ['pastExpiry'], body: { code: 'PASTEXP', discountType: 'FIXED', discountValue: '1000.00', ownerUserId: null, expiresAt: '{{pastExpiry}}' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown voucher discount type', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'adminToken', requires: ['futureExpiry'], body: voucherBody('BADTYPE', null, 'CASH', '10.00') }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject server-managed voucher fields', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'adminToken', requires: ['futureExpiry'], body: { ...voucherBody(`PF{{loyaltyRunUuid}}`, null), id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', status: 'USED', createdAt: '{{pastExpiry}}' }, tests: saveId('unexpectedProtectedVoucherId') }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger creating voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'passengerToken', requires: ['futureExpiry'], body: voucherBody('PASSENGERCREATE', null) }),
  request({ kind: 'NORMAL', status: 202, name: 'Admin queues bulk voucher issuance', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/bulk', token: 'adminToken', requires: ['bulkPrefix', 'futureExpiry'], body: { quantity: 1, prefix: '{{bulkPrefix}}', discountType: 'FIXED', discountValue: '100000.00', ownerUserId: null, expiresAt: '{{futureExpiry}}' }, tests: saveId('campaignId', 'data.campaignId') }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject bulk quantity zero', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/bulk', token: 'adminToken', requires: ['bulkPrefix', 'futureExpiry'], body: { quantity: 0, prefix: '{{bulkPrefix}}', discountType: 'FIXED', discountValue: '100000.00', ownerUserId: null, expiresAt: '{{futureExpiry}}' } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject bulk quantity above 1000', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/bulk', token: 'adminToken', requires: ['bulkPrefix', 'futureExpiry'], body: { quantity: 1001, prefix: '{{bulkPrefix}}', discountType: 'FIXED', discountValue: '100000.00', ownerUserId: null, expiresAt: '{{futureExpiry}}' } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger bulk issuance', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/bulk', token: 'passengerToken', requires: ['bulkPrefix', 'futureExpiry'], body: { quantity: 1, prefix: '{{bulkPrefix}}', discountType: 'FIXED', discountValue: '100000.00', ownerUserId: null, expiresAt: '{{futureExpiry}}' } }),
  request({ kind: 'NORMAL', status: 201, name: 'Create voucher for status lifecycle', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers', token: 'adminToken', requires: ['statusVoucherCode', 'futureExpiry'], body: voucherBody('{{statusVoucherCode}}', null), tests: saveId('statusVoucherId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Cancel dynamic voucher', method: 'PATCH', url: '{{baseUrl}}/api/v1/vouchers/{{statusVoucherId}}/status', token: 'adminToken', requires: ['statusVoucherId'], body: { status: 'CANCELLED', reason: 'Campaign withdrawn' }, tests: ['if (pm.response.code === 200) pm.test("Voucher is cancelled", () => pm.expect(pm.response.json().data.status).to.eql("CANCELLED"));'] }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject repeated voucher status transition', method: 'PATCH', url: '{{baseUrl}}/api/v1/vouchers/{{statusVoucherId}}/status', token: 'adminToken', requires: ['statusVoucherId'], body: { status: 'CANCELLED', reason: 'Repeated cancellation' } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject restoring cancelled voucher through admin status', method: 'PATCH', url: '{{baseUrl}}/api/v1/vouchers/{{statusVoucherId}}/status', token: 'adminToken', requires: ['statusVoucherId'], body: { status: 'AVAILABLE', reason: 'Invalid reverse transition' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown voucher status', method: 'PATCH', url: '{{baseUrl}}/api/v1/vouchers/{{statusVoucherId}}/status', token: 'adminToken', requires: ['statusVoucherId'], body: { status: 'ARCHIVED', reason: 'Unknown status' } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger voucher status update', method: 'PATCH', url: '{{baseUrl}}/api/v1/vouchers/{{statusVoucherId}}/status', token: 'passengerToken', requires: ['statusVoucherId'], body: { status: 'CANCELLED', reason: 'Unauthorized update' } }),
  request({ kind: 'NORMAL', status: 204, name: 'Delete status lifecycle voucher', method: 'DELETE', url: '{{baseUrl}}/api/v1/vouchers/{{statusVoucherId}}', token: 'adminToken', requires: ['statusVoucherId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject deleting unknown voucher', method: 'DELETE', url: '{{baseUrl}}/api/v1/vouchers/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger deleting voucher', method: 'DELETE', url: '{{baseUrl}}/api/v1/vouchers/{{voucherId}}', token: 'passengerToken', requires: ['voucherId'] })
]);

folder('06 - Voucher redemption and internal restore', [
  request({ kind: 'NORMAL', status: 201, name: 'Passenger redeems owned dynamic voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/{{createdVoucherId}}/redeem', token: 'passengerToken', requires: ['createdVoucherId'], body: { points: 50 }, tests: ['if (pm.response.code === 201) pm.test("Redemption deducts points", () => { const d=pm.response.json().data; pm.expect(d.voucherId).to.eql(pm.environment.get("createdVoucherId")); pm.expect(d.pointsSpent).to.eql(50); pm.expect(d.remainingPoints).to.be.at.least(0); });'] }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject repeated voucher redemption', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/{{createdVoucherId}}/redeem', token: 'passengerToken', requires: ['createdVoucherId'], body: { points: 50 } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject zero points voucher redemption', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/{{voucherId}}/redeem', token: 'passengerToken', requires: ['voucherId'], body: { points: 0 } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject voucher redemption with insufficient points', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/{{voucherId}}/redeem', token: 'passengerToken', requires: ['voucherId'], body: { points: 999999 } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject expired voucher redemption', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/{{expiredVoucherId}}/redeem', token: 'passengerToken', requires: ['expiredVoucherId'], body: { points: 10 } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject internal restore without internal marker', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/{{usedVoucherId}}/restore', token: 'adminToken', requires: ['usedVoucherId'] }),
  request({ kind: 'NORMAL', internal: true, status: 200, name: 'Restore used voucher through Saga credential', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/{{usedVoucherId}}/restore', token: 'adminToken', requires: ['usedVoucherId'], headers: [{ key: 'X-Internal-Service', value: 'true', type: 'text' }], tests: ['if (pm.response.code === 200) pm.test("Restore response permits null payload", () => { const p=pm.response.json(); pm.expect(p.success).to.eql(true); pm.expect(p.data).to.eql(null); });'] }),
  request({ kind: 'ABNORMAL', internal: true, status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject restoring unknown voucher', method: 'POST', url: '{{baseUrl}}/api/v1/vouchers/ffffffff-ffff-4fff-8fff-ffffffffffff/restore', token: 'adminToken', headers: [{ key: 'X-Internal-Service', value: 'true', type: 'text' }] })
]);

folder('07 - Tier rule lifecycle', [
  request({ kind: 'NORMAL', status: 200, name: 'Public lists active tier rules without bearer token', method: 'GET', url: '{{baseUrl}}/api/v1/tier-rules', tests: ['if (pm.response.code === 200) pm.test("Tier list contains items", () => pm.expect(pm.response.json().data.items).to.be.an("array"));'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin lists active tier rules as Gateway fallback', method: 'GET', url: '{{baseUrl}}/api/v1/tier-rules', token: 'adminToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin updates Gold tier thresholds', method: 'PATCH', url: '{{baseUrl}}/api/v1/tier-rules/{{tierRuleId}}', token: 'adminToken', requires: ['tierRuleId'], body: { minimumPoints: 1100, minimumFlightMiles: 5100 } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject negative tier threshold', method: 'PATCH', url: '{{baseUrl}}/api/v1/tier-rules/{{tierRuleId}}', token: 'adminToken', requires: ['tierRuleId'], body: { minimumPoints: -1 } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject protected tier update fields', method: 'PATCH', url: '{{baseUrl}}/api/v1/tier-rules/{{tierRuleId}}', token: 'adminToken', requires: ['tierRuleId'], body: { tier: 'DIAMOND', status: 'INACTIVE', minimumPoints: 1200 } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger updating tier rule', method: 'PATCH', url: '{{baseUrl}}/api/v1/tier-rules/{{tierRuleId}}', token: 'passengerToken', requires: ['tierRuleId'], body: { minimumPoints: 1200 } }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin inactivates tier rule according to contract', method: 'PATCH', url: '{{baseUrl}}/api/v1/tier-rules/{{tierRuleId}}/status', token: 'adminToken', requires: ['tierRuleId'], body: { status: 'INACTIVE', reason: 'Policy revision' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown tier status', method: 'PATCH', url: '{{baseUrl}}/api/v1/tier-rules/{{tierRuleId}}/status', token: 'adminToken', requires: ['tierRuleId'], body: { status: 'ARCHIVED', reason: 'Unknown status' } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger changing tier status', method: 'PATCH', url: '{{baseUrl}}/api/v1/tier-rules/{{tierRuleId}}/status', token: 'passengerToken', requires: ['tierRuleId'], body: { status: 'INACTIVE', reason: 'Unauthorized' } }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject duplicate active Gold tier', method: 'POST', url: '{{baseUrl}}/api/v1/tier-rules', token: 'adminToken', body: { tier: 'GOLD', minimumPoints: 10000, minimumFlightMiles: 5000 } }),
  request({ kind: 'NORMAL', status: 204, name: 'Delete Silver seed rule before replacement', method: 'DELETE', url: '{{baseUrl}}/api/v1/tier-rules/{{silverTierRuleId}}', token: 'adminToken', requires: ['silverTierRuleId'] }),
  request({ kind: 'NORMAL', status: 201, name: 'Create replacement Silver tier rule', method: 'POST', url: '{{baseUrl}}/api/v1/tier-rules', token: 'adminToken', body: { tier: 'SILVER', minimumPoints: 0, minimumFlightMiles: 0 }, tests: saveId('createdTierRuleId') }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject duplicate replacement Silver tier', method: 'POST', url: '{{baseUrl}}/api/v1/tier-rules', token: 'adminToken', body: { tier: 'SILVER', minimumPoints: 0, minimumFlightMiles: 0 } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown tier enum', method: 'POST', url: '{{baseUrl}}/api/v1/tier-rules', token: 'adminToken', body: { tier: 'PLATINUM', minimumPoints: 20000, minimumFlightMiles: 50000 } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger creating tier rule', method: 'POST', url: '{{baseUrl}}/api/v1/tier-rules', token: 'passengerToken', body: { tier: 'SILVER', minimumPoints: 0, minimumFlightMiles: 0 } }),
  request({ kind: 'NORMAL', status: 204, name: 'Delete replacement Silver tier rule', method: 'DELETE', url: '{{baseUrl}}/api/v1/tier-rules/{{createdTierRuleId}}', token: 'adminToken', requires: ['createdTierRuleId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject deleting unknown tier rule', method: 'DELETE', url: '{{baseUrl}}/api/v1/tier-rules/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger deleting tier rule', method: 'DELETE', url: '{{baseUrl}}/api/v1/tier-rules/{{tierRuleId}}', token: 'passengerToken', requires: ['tierRuleId'] })
]);

folder('08 - Voucher cleanup', [
  ...['createdVoucherId','boundaryVoucherId','unexpectedProtectedVoucherId'].map((variable) => request({ kind: 'NORMAL', status: 204, name: `Delete ${variable} when created`, method: 'DELETE', url: `{{baseUrl}}/api/v1/vouchers/{{${variable}}}`, token: 'adminToken', requires: [variable] }))
]);

const collectionEvents = [
  event('prerequest', ['if (!pm.collectionVariables.get("loyaltySuiteStartedAt")) pm.collectionVariables.set("loyaltySuiteStartedAt", new Date().toISOString());']),
  event('test', [
    'const match = pm.info.requestName.match(/^\\[(NORMAL|BOUNDARY|ABNORMAL)\\](?:\\[INTERNAL\\])?\\[(\\d{3})\\](?:\\[ERR:([A-Z0-9_]+)\\])?/);',
    'pm.test("Request name declares expected status", () => pm.expect(match).to.not.eql(null));',
    'if (match) {',
    '  const expected = Number(match[2]); const expectedError = match[3];',
    '  console.log(`[HTTP] ${pm.info.requestName} | expected=${expected} actual=${pm.response.code}`);',
    '  pm.test(`HTTP status: expected ${expected}, actual ${pm.response.code}`, () => pm.expect(pm.response.code).to.eql(expected));',
    '  pm.test("Response time is below 1500 ms", () => pm.expect(pm.response.responseTime).to.be.below(1500));',
    '  if (expected === 204) pm.test("204 response body is empty", () => pm.expect(pm.response.text()).to.eql(""));',
    '  else {',
    '    pm.test("Content-Type is JSON", () => pm.expect(pm.response.headers.get("Content-Type") || "").to.match(/^application\\/json(?:;|$)/i));',
    '    let payload; pm.test("Response is valid JSON", () => { payload=pm.response.json(); pm.expect(payload).to.be.an("object"); });',
    '    if (payload) {',
    '      pm.test("Response envelope follows APIs.md", () => { pm.expect(payload).to.have.all.keys("success","message","data","error","timestamp","requestId"); pm.expect(payload.message).to.be.a("string").and.not.empty; pm.expect(Number.isNaN(Date.parse(payload.timestamp))).to.eql(false); pm.expect(payload.requestId).to.match(/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i); });',
    '      if (expected >= 200 && expected < 300) pm.test("Success envelope is consistent", () => { pm.expect(payload.success).to.eql(true); pm.expect(payload).to.have.property("data"); pm.expect(payload.error).to.eql(null); });',
    '      else pm.test("Error envelope is consistent", () => { pm.expect(payload.success).to.eql(false); pm.expect(payload.data).to.eql(null); pm.expect(payload.error).to.be.an("object"); pm.expect(payload.error).to.have.all.keys("code","details"); pm.expect(payload.error.details).to.be.an("array"); if (expectedError) pm.expect(payload.error.code).to.eql(expectedError); });',
    '    }',
    '  }',
    '}'
  ])
];

const collection = {
  info: { _postman_id: '7a61644e-bc7e-45ce-9b57-f11200000005', name: 'AERO_SOA Sprint 4 - Loyalty Voucher Isolated', description: 'Strict APIs.md tests for all 18 Loyalty, Voucher and Tier Rule endpoints through the API Gateway. Run on freshly reset/reseeded data.', schema },
  event: collectionEvents,
  variable: [
    { key: 'loyaltySuiteStartedAt', value: '' }, { key: 'loyaltyRunUuid', value: '' }, { key: 'voucherCode', value: '' }, { key: 'statusVoucherCode', value: '' }, { key: 'ownerVoucherCode', value: '' }, { key: 'boundaryVoucherCode', value: '' }, { key: 'bulkPrefix', value: '' }, { key: 'referenceId', value: '' }, { key: 'futureExpiry', value: '' }, { key: 'pastExpiry', value: '' }, { key: 'lastSkippedPrerequisite', value: '' }
  ],
  item: folders
};

function flatten(nodes, output = []) { for (const node of nodes || []) node.item ? flatten(node.item, output) : output.push(node); return output; }
function signature(item) {
  let route = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  route = route.replace(/\/api\/v1\/loyalty\/users\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/loyalty/users/{userId}');
  route = route.replace(/\/api\/v1\/vouchers\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/vouchers/{voucherId}');
  route = route.replace(/\/api\/v1\/tier-rules\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/tier-rules/{ruleId}');
  return `${item.request.method} ${route}`;
}
const requests = flatten(collection.item);
const business = requests.filter((item) => !['{{baseUrl}}/health','{{baseUrl}}/api/v1/auth/login'].includes(item.request.url));
const endpoints = new Set(business.map(signature));
if (endpoints.size !== 18) throw new Error(`Expected 18 endpoints, generated ${endpoints.size}: ${[...endpoints].join(', ')}`);

const outputDir = path.join(root, 'L1_isolated');
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(path.join(outputDir, '05_Loyalty_Voucher.postman_collection.json'), `${JSON.stringify(collection, null, 2)}\n`, 'utf8');
const environmentPath = path.join(root, 'AERO_SOA.postman_environment.json');
const environment = JSON.parse(fs.readFileSync(environmentPath, 'utf8'));
const runtimeVariables = ['usedVoucherId','silverTierRuleId','statusVoucherId','ownerVoucherId','boundaryVoucherId','unexpectedProtectedVoucherId','createdTierRuleId'];
const defaults = { usedVoucherId: 'ec000000-0000-0000-0000-000000000006', silverTierRuleId: 'ea000000-0000-0000-0000-000000000001' };
const keys = new Set((environment.values || []).map((entry) => entry.key));
for (const key of runtimeVariables) if (!keys.has(key)) environment.values.push({ key, value: defaults[key] || '', type: 'default', enabled: true });
environment._postman_exported_at = new Date().toISOString();
environment._postman_exported_using = 'AERO_SOA test-new/scripts/generate-loyalty-voucher-postman.js';
fs.writeFileSync(environmentPath, `${JSON.stringify(environment, null, 2)}\n`, 'utf8');
console.log(`Generated Loyalty-Voucher collection: ${requests.length} scenarios; ${endpoints.size} business endpoints.`);

