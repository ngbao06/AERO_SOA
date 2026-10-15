const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const folders = [];
const event = (listen, exec) => ({ listen, script: { type: 'text/javascript', exec } });

function request({ kind, status, error, name, method, url, token, body, requires = [], pre = [], tests = [] }) {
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
  const headers = [{ key: 'Accept', value: 'application/json', type: 'text' }];
  if (token) headers.push({ key: 'Authorization', value: `Bearer {{${token}}}`, type: 'text' });
  if (body !== undefined) headers.push({ key: 'Content-Type', value: 'application/json', type: 'text' });
  const item = {
    name: `[${kind}][${status}]${error ? `[ERR:${error}]` : ''} ${name}`,
    request: { method, header: headers, ...(body !== undefined ? { body: { mode: 'raw', raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } } : {}), url }
  };
  if (prerequisites.length || pre.length || tests.length) item.event = [
    ...((prerequisites.length || pre.length) ? [event('prerequest', [...prerequisites, ...pre])] : []),
    ...(tests.length ? [event('test', tests)] : [])
  ];
  return item;
}

const folder = (name, item) => folders.push({ name, item });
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
    kind: 'NORMAL', status: 200, name: 'Gateway health before Analytics tests', method: 'GET', url: '{{baseUrl}}/health',
    pre: [
      'pm.collectionVariables.set("analyticsRunUuid", pm.variables.replaceIn("{{$guid}}"));',
      'const now = new Date();',
      'const from = new Date(now.getTime() - 7 * 86400000);',
      'const longFrom = new Date(now.getTime() - 365 * 86400000);',
      'const same = new Date(now.getTime() - 86400000);',
      'pm.collectionVariables.set("reportFrom", from.toISOString());',
      'pm.collectionVariables.set("reportTo", now.toISOString());',
      'pm.collectionVariables.set("reportLongFrom", longFrom.toISOString());',
      'pm.collectionVariables.set("reportSame", same.toISOString());',
      'pm.collectionVariables.set("reportReversedFrom", now.toISOString());',
      'pm.collectionVariables.set("reportReversedTo", from.toISOString());',
      'pm.environment.unset("reportJobId");',
      '["adminToken","passengerToken"].forEach((name) => pm.environment.unset(name));'
    ],
    tests: ['if (pm.response.code === 200) pm.test("Gateway reports UP", () => pm.expect(pm.response.json().data).to.deep.eql({ status: "UP" }));']
  })
]);

folder('01 - Bootstrap authentication', [
  request({ kind: 'NORMAL', status: 200, name: 'Login admin and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('adminToken', 'ADMIN', 'adminUserId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Login passenger for RBAC tests', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger1@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('passengerToken', 'PASSENGER', 'passengerUserId') }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject wrong admin password', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: 'WrongPassword!123' } })
]);

folder('02 - Dashboard report', [
  request({ kind: 'NORMAL', status: 200, name: 'Get dashboard for today preset', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?preset=TODAY', token: 'adminToken', tests: ['if (pm.response.code === 200) pm.test("Dashboard contains period and metrics", () => { const d=pm.response.json().data; pm.expect(d.period).to.include.all.keys("from","to"); pm.expect(d.metrics).to.be.an("object"); });'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Get dashboard for explicit date range', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?from={{reportFrom}}&to={{reportTo}}', token: 'adminToken', requires: ['reportFrom','reportTo'] }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Get dashboard for zero-length date range', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?from={{reportSame}}&to={{reportSame}}', token: 'adminToken', requires: ['reportSame'] }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Get dashboard for last week preset', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?preset=LAST_WEEK', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject dashboard without range or preset', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown dashboard preset', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?preset=THIS_MONTH', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject reversed dashboard range', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?from={{reportReversedFrom}}&to={{reportReversedTo}}', token: 'adminToken', requires: ['reportReversedFrom','reportReversedTo'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed dashboard date', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?from=not-a-date&to={{reportTo}}', token: 'adminToken', requires: ['reportTo'] }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject dashboard without bearer token', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?preset=TODAY' }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger dashboard access', method: 'GET', url: '{{baseUrl}}/api/v1/reports/dashboard?preset=TODAY', token: 'passengerToken' })
]);

const revenueTests = ['if (pm.response.code === 200) pm.test("Revenue report has safe aggregate shape", () => { const d=pm.response.json().data; pm.expect(d.items).to.be.an("array"); pm.expect(d).to.include.all.keys("groupBy","from","to"); d.items.forEach((item) => { pm.expect(item).to.have.all.keys("key","revenue","bookingCount"); pm.expect(Number(item.revenue)).to.be.at.least(0); }); });'];
folder('03 - Revenue report', [
  request({ kind: 'NORMAL', status: 200, name: 'Get revenue grouped by day', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from={{reportFrom}}&to={{reportTo}}&groupBy=day', token: 'adminToken', requires: ['reportFrom','reportTo'], tests: revenueTests }),
  request({ kind: 'NORMAL', status: 200, name: 'Get revenue grouped by airline', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from={{reportFrom}}&to={{reportTo}}&groupBy=airline', token: 'adminToken', requires: ['reportFrom','reportTo'], tests: revenueTests }),
  request({ kind: 'NORMAL', status: 200, name: 'Get revenue grouped by route', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from={{reportFrom}}&to={{reportTo}}&groupBy=route', token: 'adminToken', requires: ['reportFrom','reportTo'], tests: revenueTests }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Get one-year revenue range', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from={{reportLongFrom}}&to={{reportTo}}&groupBy=day', token: 'adminToken', requires: ['reportLongFrom','reportTo'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject revenue without from date', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?to={{reportTo}}&groupBy=day', token: 'adminToken', requires: ['reportTo'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown revenue grouping', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from={{reportFrom}}&to={{reportTo}}&groupBy=month', token: 'adminToken', requires: ['reportFrom','reportTo'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject reversed revenue range', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from={{reportReversedFrom}}&to={{reportReversedTo}}&groupBy=day', token: 'adminToken', requires: ['reportReversedFrom','reportReversedTo'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed revenue date', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from=2026-99-99&to={{reportTo}}', token: 'adminToken', requires: ['reportTo'] }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject revenue without bearer token', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from={{reportFrom}}&to={{reportTo}}', requires: ['reportFrom','reportTo'] }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger revenue access', method: 'GET', url: '{{baseUrl}}/api/v1/reports/revenue?from={{reportFrom}}&to={{reportTo}}', token: 'passengerToken', requires: ['reportFrom','reportTo'] })
]);

folder('04 - Load factor report', [
  request({ kind: 'NORMAL', status: 200, name: 'Get aggregate load factor', method: 'GET', url: '{{baseUrl}}/api/v1/reports/load-factor?from={{reportFrom}}&to={{reportTo}}', token: 'adminToken', requires: ['reportFrom','reportTo'], tests: ['if (pm.response.code === 200) pm.test("Load factor is bounded", () => { const d=pm.response.json().data; pm.expect(d.soldSeats).to.be.at.least(0); pm.expect(d.totalSeats).to.be.at.least(0); pm.expect(d.loadFactor).to.be.within(0,1); });'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Get load factor for one flight', method: 'GET', url: '{{baseUrl}}/api/v1/reports/load-factor?from={{reportFrom}}&to={{reportTo}}&flightId={{flightId}}', token: 'adminToken', requires: ['reportFrom','reportTo','flightId'], tests: ['if (pm.response.code === 200) pm.test("Flight filter is echoed", () => pm.expect(pm.response.json().data.flightId).to.eql(pm.environment.get("flightId")));'] }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Get load factor for unknown valid flight UUID', method: 'GET', url: '{{baseUrl}}/api/v1/reports/load-factor?from={{reportFrom}}&to={{reportTo}}&flightId=ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'adminToken', requires: ['reportFrom','reportTo'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed load-factor flight UUID', method: 'GET', url: '{{baseUrl}}/api/v1/reports/load-factor?from={{reportFrom}}&to={{reportTo}}&flightId=not-a-uuid', token: 'adminToken', requires: ['reportFrom','reportTo'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject load factor without to date', method: 'GET', url: '{{baseUrl}}/api/v1/reports/load-factor?from={{reportFrom}}', token: 'adminToken', requires: ['reportFrom'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject reversed load-factor range', method: 'GET', url: '{{baseUrl}}/api/v1/reports/load-factor?from={{reportReversedFrom}}&to={{reportReversedTo}}', token: 'adminToken', requires: ['reportReversedFrom','reportReversedTo'] }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject load factor without bearer token', method: 'GET', url: '{{baseUrl}}/api/v1/reports/load-factor?from={{reportFrom}}&to={{reportTo}}', requires: ['reportFrom','reportTo'] }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger load-factor access', method: 'GET', url: '{{baseUrl}}/api/v1/reports/load-factor?from={{reportFrom}}&to={{reportTo}}', token: 'passengerToken', requires: ['reportFrom','reportTo'] })
]);

folder('05 - Report snapshots', [
  request({ kind: 'NORMAL', status: 200, name: 'Get daily report snapshots', method: 'GET', url: '{{baseUrl}}/api/v1/reports/snapshots?snapshotType=DAILY&from={{reportFrom}}&to={{reportTo}}', token: 'adminToken', requires: ['reportFrom','reportTo'], tests: ['if (pm.response.code === 200) pm.test("Snapshots expose aggregate data only", () => { const items=pm.response.json().data.items; pm.expect(items).to.be.an("array"); items.forEach((s) => pm.expect(s).to.have.all.keys("snapshotType","periodStart","periodEnd","generatedAt","metrics")); });'] }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Get snapshots for zero-length range', method: 'GET', url: '{{baseUrl}}/api/v1/reports/snapshots?snapshotType=DAILY&from={{reportSame}}&to={{reportSame}}', token: 'adminToken', requires: ['reportSame'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown snapshot type', method: 'GET', url: '{{baseUrl}}/api/v1/reports/snapshots?snapshotType=RAW&from={{reportFrom}}&to={{reportTo}}', token: 'adminToken', requires: ['reportFrom','reportTo'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject reversed snapshot range', method: 'GET', url: '{{baseUrl}}/api/v1/reports/snapshots?snapshotType=DAILY&from={{reportReversedFrom}}&to={{reportReversedTo}}', token: 'adminToken', requires: ['reportReversedFrom','reportReversedTo'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject snapshots without snapshot type', method: 'GET', url: '{{baseUrl}}/api/v1/reports/snapshots?from={{reportFrom}}&to={{reportTo}}', token: 'adminToken', requires: ['reportFrom','reportTo'] }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject snapshots without bearer token', method: 'GET', url: '{{baseUrl}}/api/v1/reports/snapshots?snapshotType=DAILY&from={{reportFrom}}&to={{reportTo}}', requires: ['reportFrom','reportTo'] }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger snapshot access', method: 'GET', url: '{{baseUrl}}/api/v1/reports/snapshots?snapshotType=DAILY&from={{reportFrom}}&to={{reportTo}}', token: 'passengerToken', requires: ['reportFrom','reportTo'] })
]);

folder('06 - Snapshot rebuild', [
  request({ kind: 'NORMAL', status: 202, name: 'Queue daily snapshot rebuild', method: 'POST', url: '{{baseUrl}}/api/v1/reports/snapshots/rebuild', token: 'adminToken', requires: ['reportFrom','reportTo'], body: { snapshotType: 'DAILY', from: '{{reportFrom}}', to: '{{reportTo}}' }, tests: ['if (pm.response.code === 202) { const d=pm.response.json().data; pm.environment.set("reportJobId", d.jobId); pm.test("Rebuild is queued with UUID", () => { pm.expect(d.jobId).to.match(/^[0-9a-f-]{36}$/i); pm.expect(d.status).to.eql("QUEUED"); }); }'] }),
  request({ kind: 'BOUNDARY', status: 202, name: 'Queue rebuild for zero-length range', method: 'POST', url: '{{baseUrl}}/api/v1/reports/snapshots/rebuild', token: 'adminToken', requires: ['reportSame'], body: { snapshotType: 'DAILY', from: '{{reportSame}}', to: '{{reportSame}}' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject rebuild with unknown snapshot type', method: 'POST', url: '{{baseUrl}}/api/v1/reports/snapshots/rebuild', token: 'adminToken', requires: ['reportFrom','reportTo'], body: { snapshotType: 'RAW', from: '{{reportFrom}}', to: '{{reportTo}}' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject rebuild with reversed range', method: 'POST', url: '{{baseUrl}}/api/v1/reports/snapshots/rebuild', token: 'adminToken', requires: ['reportReversedFrom','reportReversedTo'], body: { snapshotType: 'DAILY', from: '{{reportReversedFrom}}', to: '{{reportReversedTo}}' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject rebuild without from date', method: 'POST', url: '{{baseUrl}}/api/v1/reports/snapshots/rebuild', token: 'adminToken', requires: ['reportTo'], body: { snapshotType: 'DAILY', to: '{{reportTo}}' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject server-managed rebuild fields', method: 'POST', url: '{{baseUrl}}/api/v1/reports/snapshots/rebuild', token: 'adminToken', requires: ['reportFrom','reportTo'], body: { snapshotType: 'DAILY', from: '{{reportFrom}}', to: '{{reportTo}}', jobId: 'ffffffff-ffff-4fff-8fff-ffffffffffff', status: 'COMPLETED' } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject passenger snapshot rebuild', method: 'POST', url: '{{baseUrl}}/api/v1/reports/snapshots/rebuild', token: 'passengerToken', requires: ['reportFrom','reportTo'], body: { snapshotType: 'DAILY', from: '{{reportFrom}}', to: '{{reportTo}}' } }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject snapshot rebuild without bearer token', method: 'POST', url: '{{baseUrl}}/api/v1/reports/snapshots/rebuild', requires: ['reportFrom','reportTo'], body: { snapshotType: 'DAILY', from: '{{reportFrom}}', to: '{{reportTo}}' } })
]);

const collectionEvents = [
  event('prerequest', ['if (!pm.collectionVariables.get("analyticsSuiteStartedAt")) pm.collectionVariables.set("analyticsSuiteStartedAt", new Date().toISOString());']),
  event('test', [
    'const match = pm.info.requestName.match(/^\\[(NORMAL|BOUNDARY|ABNORMAL)\\]\\[(\\d{3})\\](?:\\[ERR:([A-Z0-9_]+)\\])?/);',
    'pm.test("Request name declares expected status", () => pm.expect(match).to.not.eql(null));',
    'if (match) {',
    '  const expected=Number(match[2]); const expectedError=match[3]; console.log(`[HTTP] ${pm.info.requestName} | expected=${expected} actual=${pm.response.code}`);',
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
  info: { _postman_id: '7a61644e-bc7e-45ce-9b57-f11200000006', name: 'AERO_SOA Sprint 4 - Analytics Reporting Isolated', description: 'Strict APIs.md tests for all 5 Analytics and Reporting endpoints through the API Gateway. Empty read models are valid when the response schema is correct.', schema },
  event: collectionEvents,
  variable: [
    { key: 'analyticsSuiteStartedAt', value: '' }, { key: 'analyticsRunUuid', value: '' }, { key: 'reportFrom', value: '' }, { key: 'reportTo', value: '' }, { key: 'reportLongFrom', value: '' }, { key: 'reportSame', value: '' }, { key: 'reportReversedFrom', value: '' }, { key: 'reportReversedTo', value: '' }, { key: 'lastSkippedPrerequisite', value: '' }
  ],
  item: folders
};

function flatten(nodes, output = []) { for (const node of nodes || []) node.item ? flatten(node.item, output) : output.push(node); return output; }
const requests = flatten(collection.item);
const business = requests.filter((item) => !['{{baseUrl}}/health','{{baseUrl}}/api/v1/auth/login'].includes(item.request.url));
const endpoints = new Set(business.map((item) => `${item.request.method} ${item.request.url.replace('{{baseUrl}}','').split('?')[0]}`));
if (endpoints.size !== 5) throw new Error(`Expected 5 Analytics endpoints, generated ${endpoints.size}: ${[...endpoints].join(', ')}`);
const outputDir = path.join(root, 'L1_isolated'); fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(path.join(outputDir, '06_Analytics_Reporting.postman_collection.json'), `${JSON.stringify(collection, null, 2)}\n`, 'utf8');
const environmentPath = path.join(root, 'AERO_SOA.postman_environment.json');
const environment = JSON.parse(fs.readFileSync(environmentPath, 'utf8'));
if (!(environment.values || []).some((entry) => entry.key === 'reportJobId')) environment.values.push({ key: 'reportJobId', value: '', type: 'default', enabled: true });
environment._postman_exported_at = new Date().toISOString(); environment._postman_exported_using = 'AERO_SOA test-new/scripts/generate-analytics-reporting-postman.js';
fs.writeFileSync(environmentPath, `${JSON.stringify(environment, null, 2)}\n`, 'utf8');
console.log(`Generated Analytics collection: ${requests.length} scenarios; ${endpoints.size} business endpoints.`);

