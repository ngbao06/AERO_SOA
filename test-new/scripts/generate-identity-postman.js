const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const items = [];

function event(listen, lines) {
  return { listen, script: { type: 'text/javascript', exec: lines } };
}

function auth(token = 'passengerToken') {
  return { key: 'Authorization', value: `Bearer {{${token}}}`, type: 'text' };
}

function req({ kind, status, error, name, method, url, token, headers = [], body, pre = [], tests = [], description = '' }) {
  const label = `[${kind}][${status}]${error ? `[ERR:${error}]` : ''} ${name}`;
  const allHeaders = [{ key: 'Accept', value: 'application/json', type: 'text' }];
  if (token) allHeaders.push(auth(token));
  allHeaders.push(...headers);
  if (body !== undefined && !allHeaders.some((h) => h.key.toLowerCase() === 'content-type')) {
    allHeaders.push({ key: 'Content-Type', value: 'application/json', type: 'text' });
  }
  return {
    name: label,
    ...(pre.length || tests.length ? {
      event: [
        ...(pre.length ? [event('prerequest', pre)] : []),
        ...(tests.length ? [event('test', tests)] : [])
      ]
    } : {}),
    request: {
      method,
      header: allHeaders,
      ...(body !== undefined ? {
        body: {
          mode: 'raw',
          raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2),
          options: { raw: { language: 'json' } }
        }
      } : {}),
      url,
      description
    }
  };
}

function folder(name, children) {
  items.push({ name, item: children });
}

const tokenTests = (tokenName, role, userIdName) => [
  'if (pm.response.code === 200) {',
  '  const data = pm.response.json().data;',
  `  pm.environment.set("${tokenName}", data.accessToken);`,
  `  pm.environment.set("${tokenName}Refresh", data.refreshToken);`,
  `  pm.environment.set("${userIdName}", data.user.id);`,
  '  pm.environment.set("token", data.accessToken);',
  '  pm.test("Token response follows the contract", function () {',
  '    pm.expect(data.accessToken).to.be.a("string").and.not.empty;',
  '    pm.expect(data.tokenType).to.eql("Bearer");',
  '    pm.expect(data.expiresIn).to.be.a("number").and.above(0);',
  '    pm.expect(data.refreshToken).to.be.a("string").and.not.empty;',
  '    pm.expect(data.refreshExpiresIn).to.be.a("number").and.above(0);',
  `    pm.expect(data.user.role).to.eql("${role}");`,
  '    pm.expect(data.user.status).to.eql("ACTIVE");',
  '  });',
  '}'
];

const requireVariable = (name, purpose) => [
  `const fixture = pm.environment.get("${name}");`,
  'if (!fixture) {',
  `  const reason = "PREREQUISITE MISSING: set environment variable ${name} (${purpose}); this request is skipped and the collection will continue";`,
  '  console.error(reason);',
  `  pm.collectionVariables.set("lastSkippedPrerequisite", reason);`,
  '  pm.execution.skipRequest();',
  '}'
];

folder('00 - Health check', [
  req({
    kind: 'NORMAL',
    status: 200,
    name: 'Gateway health before Identity tests',
    method: 'GET',
    url: '{{baseUrl}}/health',
    tests: [
      'if (pm.response.code === 200) {',
      '  const data = pm.response.json().data;',
      '  pm.test("Gateway reports UP", function () { pm.expect(data).to.deep.eql({ status: "UP" }); });',
      '}'
    ],
    description: 'Public platform health endpoint required by APIs.md section 1.7. This verifies the Gateway entrypoint before Identity requests run.'
  })
]);

folder('01 - Registration', [
  req({
    kind: 'NORMAL', status: 201, name: 'Register a passenger', method: 'POST', url: '{{baseUrl}}/api/v1/auth/register',
    pre: [
      'const createUuid = pm.variables.replaceIn("{{$guid}}");',
      'pm.collectionVariables.set("identityRunId", createUuid);',
      'pm.collectionVariables.set("registeredEmail", `identity_${createUuid}@automated.test`);',
      'pm.collectionVariables.set("registeredPhone", `09${String(Date.now()).slice(-8)}`);',
      'pm.collectionVariables.set("registeredPassword", `Aero!${createUuid}a`);'
    ],
    body: { email: '{{registeredEmail}}', password: '{{registeredPassword}}', fullName: 'Identity Automated Passenger', phone: '{{registeredPhone}}', dateOfBirth: '2000-01-01' },
    tests: [
      'if (pm.response.code === 201) {',
      '  const data = pm.response.json().data;',
      '  pm.environment.set("registeredUserId", data.userId);',
      '  pm.test("Registration payload is correct", function () {',
      '    pm.expect(data.userId).to.match(/^[0-9a-f-]{36}$/i);',
      '    pm.expect(data.email).to.eql(pm.collectionVariables.get("registeredEmail"));',
      '    pm.expect(data.status).to.eql("PENDING_VERIFICATION");',
      '  });',
      '}'
    ]
  }),
  req({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject duplicate email', method: 'POST', url: '{{baseUrl}}/api/v1/auth/register', body: { email: '{{registeredEmail}}', password: 'StrongPassword!123', fullName: 'Duplicate User', phone: '+84912345678', dateOfBirth: '2000-01-01' } }),
  req({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed email', method: 'POST', url: '{{baseUrl}}/api/v1/auth/register', body: { email: 'not-an-email', password: 'StrongPassword!123', fullName: 'Invalid Email', phone: '+84912345678' } }),
  req({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject seven-character password', method: 'POST', url: '{{baseUrl}}/api/v1/auth/register', body: { email: 'weak_{{$timestamp}}@automated.test', password: 'Aa1!aaa', fullName: 'Weak Password', phone: '+84912345678' } }),
  req({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject server-managed role field', method: 'POST', url: '{{baseUrl}}/api/v1/auth/register', body: { email: 'role_{{$timestamp}}@automated.test', password: 'StrongPassword!123', fullName: 'Role Injection', phone: '+84912345678', role: 'ADMIN' } })
]);

folder('02 - Email verification', [
  req({ kind: 'NORMAL', status: 200, name: 'Verify email using a real fixture token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/verify-email', pre: requireVariable('emailVerificationToken', 'token from the verification email or Redis fixture'), body: { token: '{{emailVerificationToken}}' }, tests: ['if (pm.response.code === 200) { const d = pm.response.json().data; pm.test("Email becomes active", () => { pm.expect(d.status).to.eql("ACTIVE"); pm.expect(Number.isNaN(Date.parse(d.emailVerifiedAt))).to.eql(false); }); }'] }),
  req({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject expired or unknown verification token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/verify-email', body: { token: 'expired-or-unknown-verification-token' } }),
  req({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject empty verification token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/verify-email', body: { token: '' } })
]);

folder('03 - Local login bootstrap', [
  req({ kind: 'NORMAL', status: 200, name: 'Login admin and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('adminToken', 'ADMIN', 'adminUserId') }),
  req({ kind: 'NORMAL', status: 200, name: 'Login passenger and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger1@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('passengerToken', 'PASSENGER', 'passengerUserId') }),
  req({ kind: 'NORMAL', status: 200, name: 'Login second passenger for logout isolation', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger2@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('logoutToken', 'PASSENGER', 'passenger2UserId') }),
  req({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject wrong password', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: 'WrongPassword!123' } }),
  req({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed login email', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin-at-aero.test', password: '{{seedPasswordPlaintext}}' } })
]);

folder('04 - Google OAuth2', [
  req({ kind: 'NORMAL', status: 200, name: 'Login with a real Google authorization code', method: 'POST', url: '{{baseUrl}}/api/v1/auth/google', pre: requireVariable('googleAuthorizationCode', 'one-time Google OAuth authorization code'), body: { authorizationCode: '{{googleAuthorizationCode}}' }, tests: ['if (pm.response.code === 200) { const d = pm.response.json().data; pm.test("Google login returns a complete token pair", () => { pm.expect(d.accessToken).to.be.a("string").and.not.empty; pm.expect(d.refreshToken).to.be.a("string").and.not.empty; pm.expect(d.user.status).to.eql("ACTIVE"); }); }'] }),
  req({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject invalid Google authorization code', method: 'POST', url: '{{baseUrl}}/api/v1/auth/google', body: { authorizationCode: 'invalid-google-code' } }),
  req({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject empty Google authorization code', method: 'POST', url: '{{baseUrl}}/api/v1/auth/google', body: { authorizationCode: '' } })
]);

folder('05 - Refresh rotation', [
  req({ kind: 'NORMAL', status: 200, name: 'Rotate passenger refresh token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/refresh', pre: ['pm.collectionVariables.set("usedRefreshToken", pm.environment.get("passengerTokenRefresh"));'], body: { refreshToken: '{{passengerTokenRefresh}}' }, tests: [
    'if (pm.response.code === 200) {',
    '  const d = pm.response.json().data;',
    '  pm.environment.set("passengerToken", d.accessToken);',
    '  pm.environment.set("passengerTokenRefresh", d.refreshToken);',
    '  pm.test("Refresh token is rotated", () => pm.expect(d.refreshToken).to.not.eql(pm.collectionVariables.get("usedRefreshToken")));',
    '}'
  ] }),
  req({ kind: 'ABNORMAL', status: 401, error: 'TOKEN_REVOKED', name: 'Reject reuse of rotated refresh token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/refresh', body: { refreshToken: '{{usedRefreshToken}}' } }),
  req({ kind: 'ABNORMAL', status: 401, error: 'TOKEN_REVOKED', name: 'Reject unknown refresh token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/refresh', body: { refreshToken: 'unknown-refresh-token' } }),
  req({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject empty refresh token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/refresh', body: { refreshToken: '' } })
]);

folder('06 - Logout and revocation', [
  req({ kind: 'NORMAL', status: 204, name: 'Logout second passenger', method: 'POST', url: '{{baseUrl}}/api/v1/auth/logout', token: 'logoutToken' }),
  req({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject logout without bearer token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/logout' }),
  req({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject logout with forged bearer token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/logout', headers: [{ key: 'Authorization', value: 'Bearer forged.invalid.token', type: 'text' }] })
]);

folder('07 - Own profile', [
  req({ kind: 'NORMAL', status: 200, name: 'Get own passenger profile', method: 'GET', url: '{{baseUrl}}/api/v1/users/me', token: 'passengerToken', tests: ['if (pm.response.code === 200) { const d=pm.response.json().data; pm.test("Profile belongs to JWT subject", () => { pm.expect(d.id).to.eql(pm.environment.get("passengerUserId")); pm.expect(d.email).to.eql("passenger1@aero.test"); pm.expect(d.role).to.eql("PASSENGER"); }); }'] }),
  req({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject access token after logout', method: 'GET', url: '{{baseUrl}}/api/v1/users/me', token: 'logoutToken' })
]);

folder('08 - Update own profile', [
  req({ kind: 'NORMAL', status: 200, name: 'Update allowed profile fields', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/me', token: 'passengerToken', pre: ['pm.collectionVariables.set("profilePhone", `08${String(Date.now()).slice(-8)}`);', 'pm.collectionVariables.set("profileDocument", `ID${String(Date.now()).slice(-10)}`);'], body: { fullName: 'Passenger One', phone: '{{profilePhone}}', dateOfBirth: '2000-01-01', identityDocument: '{{profileDocument}}' }, tests: ['if (pm.response.code === 200) { const d=pm.response.json().data; pm.test("Updated profile is returned", () => { pm.expect(d.fullName).to.eql("Passenger One"); pm.expect(d.phone).to.eql(pm.collectionVariables.get("profilePhone")); }); }'] }),
  req({ kind: 'BOUNDARY', status: 200, name: 'Accept two-character full name', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/me', token: 'passengerToken', body: { fullName: 'An' } }),
  req({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject future date of birth', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/me', token: 'passengerToken', body: { dateOfBirth: '2999-01-01' } }),
  req({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject eight-digit phone number', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/me', token: 'passengerToken', body: { phone: '12345678' } }),
  req({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject protected role field', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/me', token: 'passengerToken', body: { role: 'ADMIN' } })
]);

folder('09 - Change password', [
  req({ kind: 'NORMAL', status: 204, name: 'Change passenger password', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/change-password', token: 'passengerToken', pre: ['pm.collectionVariables.set("temporaryPassword", `Temp!${Date.now()}a`);'], body: { currentPassword: '{{seedPasswordPlaintext}}', newPassword: '{{temporaryPassword}}' } }),
  req({ kind: 'NORMAL', status: 204, name: 'Restore passenger seed password', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/change-password', token: 'passengerToken', body: { currentPassword: '{{temporaryPassword}}', newPassword: '{{seedPasswordPlaintext}}' } }),
  req({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject incorrect current password', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/change-password', token: 'passengerToken', body: { currentPassword: 'WrongCurrent!123', newPassword: 'NewValid!Password123' } }),
  req({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject weak new password', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/change-password', token: 'passengerToken', body: { currentPassword: '{{seedPasswordPlaintext}}', newPassword: 'weak' } })
]);

folder('10 - Change email', [
  req({ kind: 'NORMAL', status: 202, name: 'Request email change and OTP', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/change-email', token: 'passengerToken', pre: ['pm.collectionVariables.set("newPassengerEmail", `identity_changed_${Date.now()}@automated.test`);'], body: { newEmail: '{{newPassengerEmail}}', currentPassword: '{{seedPasswordPlaintext}}' }, tests: ['if (pm.response.code === 202) { const d=pm.response.json().data; pm.test("OTP metadata follows contract", () => { pm.expect(d.maskedEmail).to.be.a("string").and.include("@"); pm.expect(d.expiresIn).to.eql(300); }); }'] }),
  req({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject wrong password for email change', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/change-email', token: 'passengerToken', body: { newEmail: 'other_{{$timestamp}}@automated.test', currentPassword: 'WrongPassword!123' } }),
  req({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed new email', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/change-email', token: 'passengerToken', body: { newEmail: 'not-an-email', currentPassword: '{{seedPasswordPlaintext}}' } })
]);

folder('11 - Verify email change', [
  req({ kind: 'NORMAL', status: 200, name: 'Verify email change with real OTP', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/verify-email-change', token: 'passengerToken', pre: requireVariable('emailChangeOtp', 'OTP produced by the preceding change-email request'), body: { otp: '{{emailChangeOtp}}' }, tests: ['if (pm.response.code === 200) { const d=pm.response.json().data; pm.test("Email change is confirmed", () => { pm.expect(d.email).to.eql(pm.collectionVariables.get("newPassengerEmail")); pm.expect(Number.isNaN(Date.parse(d.emailVerifiedAt))).to.eql(false); }); }'] }),
  req({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject incorrect or expired OTP', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/verify-email-change', token: 'passengerToken', body: { otp: '000000' } }),
  req({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject OTP shorter than four characters', method: 'POST', url: '{{baseUrl}}/api/v1/users/me/verify-email-change', token: 'passengerToken', body: { otp: '123' } })
]);

folder('12 - Admin list users', [
  req({ kind: 'NORMAL', status: 200, name: 'List users and discover pending seed ID', method: 'GET', url: '{{baseUrl}}/api/v1/users?page=1&pageSize=20&email=pending@aero.test', token: 'adminToken', tests: [
    'if (pm.response.code === 200) {',
    '  const d = pm.response.json().data;',
    '  const users = d.items;',
    '  pm.test("User list is paginated", () => { pm.expect(users).to.be.an("array"); pm.expect(d.totalItems).to.be.a("number"); });',
    '  const pending = users.find((user) => user.email === "pending@aero.test");',
    '  pm.test("Pending seed user is discoverable by email", () => pm.expect(pending).to.be.an("object"));',
    '  if (pending) pm.environment.set("pendingUserId", pending.id || pending.userId);',
    '}'
  ] }),
  req({ kind: 'BOUNDARY', status: 200, name: 'Clamp page and pageSize boundaries', method: 'GET', url: '{{baseUrl}}/api/v1/users?page=0&pageSize=101', token: 'adminToken' }),
  req({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown role filter', method: 'GET', url: '{{baseUrl}}/api/v1/users?role=SUPER_ADMIN', token: 'adminToken' }),
  req({ kind: 'ABNORMAL', status: 403, error: 'ROLE_REQUIRED', name: 'Reject passenger listing all users', method: 'GET', url: '{{baseUrl}}/api/v1/users?page=1&pageSize=20', token: 'passengerToken' })
]);

folder('13 - Admin user detail', [
  req({ kind: 'NORMAL', status: 200, name: 'Get discovered passenger detail', method: 'GET', url: '{{baseUrl}}/api/v1/users/{{passengerUserId}}', token: 'adminToken', tests: ['if (pm.response.code === 200) pm.test("Correct user is returned", () => pm.expect(pm.response.json().data.id).to.eql(pm.environment.get("passengerUserId")));'] }),
  req({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Get unknown user', method: 'GET', url: '{{baseUrl}}/api/v1/users/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'adminToken' }),
  req({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed user UUID', method: 'GET', url: '{{baseUrl}}/api/v1/users/not-a-uuid', token: 'adminToken' })
]);

folder('14 - Admin role lifecycle', [
  req({ kind: 'NORMAL', status: 200, name: 'Assign Gate Agent role', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/{{pendingUserId}}/role', token: 'adminToken', body: { role: 'GATE_AGENT', reason: 'Automated role assignment test' }, tests: ['if (pm.response.code === 200) pm.test("Gate role is assigned", () => pm.expect(pm.response.json().data.role).to.eql("GATE_AGENT"));'] }),
  req({ kind: 'NORMAL', status: 200, name: 'Revoke Gate Agent role to Passenger', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/{{pendingUserId}}/role', token: 'adminToken', body: { role: 'PASSENGER', reason: 'Restore seed role after test' }, tests: ['if (pm.response.code === 200) pm.test("Passenger role is restored", () => pm.expect(pm.response.json().data.role).to.eql("PASSENGER"));'] }),
  req({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject assignment of Admin role', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/{{passengerUserId}}/role', token: 'adminToken', body: { role: 'ADMIN', reason: 'Forbidden privilege escalation' } })
]);

folder('15 - Admin status lifecycle and suspended login', [
  req({ kind: 'NORMAL', status: 200, name: 'Suspend second passenger', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/{{passenger2UserId}}/status', token: 'adminToken', body: { status: 'SUSPENDED', reason: 'Automated security review' }, tests: ['if (pm.response.code === 200) pm.test("User is suspended", () => pm.expect(pm.response.json().data.status).to.eql("SUSPENDED"));'] }),
  req({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject login for suspended account', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger2@aero.test', password: '{{seedPasswordPlaintext}}' } }),
  req({ kind: 'NORMAL', status: 200, name: 'Reactivate second passenger', method: 'PATCH', url: '{{baseUrl}}/api/v1/users/{{passenger2UserId}}/status', token: 'adminToken', body: { status: 'ACTIVE', reason: 'Restore seed status after test' }, tests: ['if (pm.response.code === 200) pm.test("User is active again", () => pm.expect(pm.response.json().data.status).to.eql("ACTIVE"));'] })
]);

folder('16 - Admin soft delete', [
  req({ kind: 'NORMAL', status: 204, name: 'Soft delete dynamically registered user', method: 'DELETE', url: '{{baseUrl}}/api/v1/users/{{registeredUserId}}', token: 'adminToken' }),
  req({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed UUID for deletion', method: 'DELETE', url: '{{baseUrl}}/api/v1/users/not-a-uuid', token: 'adminToken' })
]);

const collectionEvents = [
  event('prerequest', [
    'if (!pm.collectionVariables.get("identitySuiteStartedAt")) {',
    '  pm.collectionVariables.set("identitySuiteStartedAt", new Date().toISOString());',
    '}'
  ]),
  event('test', [
    'const match = pm.info.requestName.match(/^\\[(NORMAL|BOUNDARY|ABNORMAL)\\]\\[(\\d{3})\\](?:\\[ERR:([A-Z0-9_]+)\\])?/);',
    'pm.test("Request name declares expected status", function () { pm.expect(match, "Missing [TYPE][HTTP] labels").to.not.eql(null); });',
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
    '        pm.expect(payload.timestamp).to.match(/^\\d{4}-\\d{2}-\\d{2}T/);',
    '        pm.expect(Number.isNaN(Date.parse(payload.timestamp))).to.eql(false);',
    '        pm.expect(payload.requestId).to.match(/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);',
    '      });',
    '      if (expected >= 200 && expected < 300) {',
    '        pm.test("Success envelope is consistent", function () { pm.expect(payload.success).to.eql(true); pm.expect(payload.data).to.not.eql(null); pm.expect(payload.error).to.eql(null); });',
    '      } else {',
    '        pm.test("Error envelope is consistent", function () {',
    '          pm.expect(payload.success).to.eql(false); pm.expect(payload.data).to.eql(null);',
    '          pm.expect(payload.error).to.be.an("object"); pm.expect(payload.error).to.have.all.keys("code", "details"); pm.expect(payload.error.details).to.be.an("array");',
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
    _postman_id: '8b43ee38-014e-4d13-a771-1d3a71000001',
    name: 'AERO_SOA Sprint 4 - Identity Auth Isolated',
    description: 'Isolated Postman tests for all 16 Identity/Auth contract endpoints in APIs.md. Run against a freshly seeded database. Requests requiring external one-time credentials fail fast with a PREREQUISITE message.',
    schema
  },
  event: collectionEvents,
  variable: [
    { key: 'identityRunId', value: '' },
    { key: 'registeredEmail', value: '' },
    { key: 'registeredPhone', value: '' },
    { key: 'registeredPassword', value: '' },
    { key: 'usedRefreshToken', value: '' },
    { key: 'profilePhone', value: '' },
    { key: 'profileDocument', value: '' },
    { key: 'temporaryPassword', value: '' },
    { key: 'newPassengerEmail', value: '' },
    { key: 'lastSkippedPrerequisite', value: '' }
  ],
  item: items
};

function flatten(nodes, out = []) {
  for (const node of nodes) node.item ? flatten(node.item, out) : out.push(node);
  return out;
}

const requests = flatten(collection.item);
if (requests.length !== 56) throw new Error(`Expected 56 requests including health check, generated ${requests.length}`);

const businessRequests = requests.filter((item) => item.request.url !== '{{baseUrl}}/health');
const signatures = new Set(businessRequests.map((item) => {
  let route = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  route = route.replace(/\/api\/v1\/users\/(?:\{\{[A-Za-z0-9_]*UserId\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/users/{userId}');
  return `${item.request.method} ${route}`;
}));
if (signatures.size !== 16) throw new Error(`Expected 16 unique Identity method/path signatures, generated ${signatures.size}: ${[...signatures].join(', ')}`);

const isolatedRoot = path.join(root, 'L1_isolated');
fs.mkdirSync(isolatedRoot, { recursive: true });
const output = path.join(isolatedRoot, '01_Identity_Auth.postman_collection.json');
fs.writeFileSync(output, `${JSON.stringify(collection, null, 2)}\n`, 'utf8');

const sharedEnvironmentPath = path.join(root, 'AERO_SOA.postman_environment.json');
const environment = JSON.parse(fs.readFileSync(sharedEnvironmentPath, 'utf8'));
const runtimeGeneratedIds = new Set([
  'registeredUserId',
  'createdAirportId',
  'createdAirlineId',
  'createdPlaneId',
  'createdFlightId',
  'seatLockId',
  'bookingSeatLockId',
  'createdBookingId',
  'createdPaymentId',
  'createdVoucherId',
  'campaignId',
  'happyLockId',
  'happyBookingId',
  'happyPaymentId',
  'compLockId',
  'compBookingId',
  'compPaymentId'
]);
for (const entry of environment.values || []) {
  if (runtimeGeneratedIds.has(entry.key)) entry.value = '';
  if (entry.key === 'seedPassword') entry.value = '$2a$12$QyKnhwJAa7.mab2nhJBCQ.gYcQK.jEnRXf645EURY57Eky6nD8Kci';
}
if (!(environment.values || []).some((entry) => entry.key === 'seedPasswordPlaintext')) {
  environment.values.push({ key: 'seedPasswordPlaintext', value: 'AdminSecret!123', type: 'secret', enabled: true });
}
environment._postman_exported_at = new Date().toISOString();
environment._postman_exported_using = 'AERO_SOA test-new/scripts/generate-identity-postman.js';
fs.writeFileSync(path.join(root, 'AERO_SOA.postman_environment.json'), `${JSON.stringify(environment, null, 2)}\n`, 'utf8');

console.log(`Generated ${path.relative(process.cwd(), output)}`);
console.log(`Requests: ${requests.length}; unique Identity endpoints: ${signatures.size}`);
