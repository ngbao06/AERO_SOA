const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const collectionPath = path.join(root, 'L1_isolated', '04_Payment.postman_collection.json');
const environmentPath = path.join(root, 'AERO_SOA.postman_environment.json');
const collection = JSON.parse(fs.readFileSync(collectionPath, 'utf8'));
const environment = JSON.parse(fs.readFileSync(environmentPath, 'utf8'));
const failures = [];

function flatten(nodes, output = []) {
  for (const node of nodes || []) node.item ? flatten(node.item, output) : output.push(node);
  return output;
}

function compile(events, label) {
  for (const current of events || []) {
    try { new Function((current.script?.exec || []).join('\n')); }
    catch (error) { failures.push(`${label}: invalid ${current.listen} JavaScript: ${error.message}`); }
  }
}

function signature(item) {
  let route = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  route = route.replace(/\/api\/v1\/payments\/providers\/[^/]+\/callback$/i, '/api/v1/payments/providers/{provider}/callback');
  route = route.replace(/\/api\/v1\/payments\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/payments/{paymentId}');
  route = route.replace(/\/api\/v1\/bookings\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)\/payment$/i, '/api/v1/bookings/{bookingId}/payment');
  return `${item.request.method} ${route}`;
}

if (collection.info?.schema !== 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json') failures.push('Collection is not Postman v2.1');
if (collection.item?.[0]?.name !== '00 - Health check and run initialization') failures.push('Health folder must be first');
if (collection.item?.[1]?.name !== '01 - Bootstrap authentication') failures.push('Bootstrap authentication must follow health');
compile(collection.event, 'collection');

const requests = flatten(collection.item);
const endpointKinds = new Map();
const assigned = new Set();
const referenced = new Set();

for (const item of requests) {
  if (!/^\[(NORMAL|BOUNDARY|ABNORMAL)\](?:\[INTERNAL\])?\[\d{3}\]/.test(item.name)) failures.push(`${item.name}: missing scenario/status labels`);
  if (!item.request?.method || !item.request?.url) failures.push(`${item.name}: missing method/url`);
  if (['GET', 'DELETE'].includes(item.request.method) && item.request.body) failures.push(`${item.name}: ${item.request.method} must not have a body`);
  compile(item.event, item.name);

  const scripts = (item.event || []).flatMap((entry) => entry.script?.exec || []).join('\n');
  for (const match of scripts.matchAll(/pm\.(?:environment|collectionVariables)\.set\(\s*["']([^"']+)["']/g)) assigned.add(match[1]);
  for (const match of JSON.stringify(item).matchAll(/\{\{([^{}]+)\}\}/g)) if (!match[1].startsWith('$')) referenced.add(match[1]);

  const pathOnly = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  if (item.name.startsWith('[NORMAL]') && item.request.method === 'POST' && pathOnly === '/api/v1/payments') {
    const body = item.request.body?.raw || '';
    if (/"(?:id|paymentId|userId|amount|status|providerTransactionId)"\s*:/.test(body)) failures.push(`${item.name}: normal create sends server-managed field`);
    const idempotencyHeader = (item.request.header || []).find((header) => header.key.toLowerCase() === 'idempotency-key');
    if (!idempotencyHeader) failures.push(`${item.name}: normal create is missing Idempotency-Key`);
  }

  if (!['{{baseUrl}}/health', '{{baseUrl}}/api/v1/auth/login'].includes(item.request.url)) {
    const key = signature(item);
    const kinds = endpointKinds.get(key) || new Set();
    kinds.add(item.name.match(/^\[([^\]]+)\]/)[1]);
    endpointKinds.set(key, kinds);
  }
}

const expected = new Set([
  'POST /api/v1/payments',
  'GET /api/v1/payments/{paymentId}',
  'GET /api/v1/bookings/{bookingId}/payment',
  'POST /api/v1/payments/{paymentId}/cancel',
  'POST /api/v1/payments/{paymentId}/refund',
  'POST /api/v1/payments/providers/{provider}/callback'
]);
if (endpointKinds.size !== 6) failures.push(`Expected 6 Payment endpoints, found ${endpointKinds.size}: ${[...endpointKinds.keys()].join(', ')}`);
for (const endpoint of expected) if (!endpointKinds.has(endpoint)) failures.push(`Missing endpoint: ${endpoint}`);
for (const endpoint of endpointKinds.keys()) if (!expected.has(endpoint)) failures.push(`Unexpected endpoint: ${endpoint}`);
for (const [endpoint, kinds] of endpointKinds) if (!kinds.has('NORMAL')) failures.push(`${endpoint}: missing NORMAL scenario`);

const serializedScripts = JSON.stringify(collection.event) + requests.map((item) => JSON.stringify(item.event || [])).join('');
if (serializedScripts.includes('throw new Error')) failures.push('Postman scripts must not throw');
if (!serializedScripts.includes('pm.execution.skipRequest()')) failures.push('Missing non-blocking prerequisite skip logic');
if (!serializedScripts.includes('pm.variables.replaceIn')) failures.push('Dynamic run data must use pm.variables.replaceIn');

const environmentKeys = new Set((environment.values || []).map((entry) => entry.key));
const collectionKeys = new Set((collection.variable || []).map((entry) => entry.key));
for (const key of ['baseUrl','seedPassword','seedPasswordPlaintext','adminToken','passengerToken','passenger2Token','adminUserId','passengerUserId','passenger2UserId','bookingId','pendingBookingId','paymentId','processingPaymentId','createdPaymentId','createdCancelPaymentId','createdCallbackPaymentId']) {
  if (!environmentKeys.has(key)) failures.push(`Environment is missing ${key}`);
}
for (const variable of referenced) if (!environmentKeys.has(variable) && !collectionKeys.has(variable) && !assigned.has(variable)) failures.push(`Referenced variable is never defined: ${variable}`);

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

const counts = requests.reduce((result, item) => {
  const kind = item.name.match(/^\[([^\]]+)\]/)[1];
  result[kind] = (result[kind] || 0) + 1;
  return result;
}, {});
console.log(`Validated Payment collection: ${requests.length} scenarios, ${endpointKinds.size} business endpoints.`);
console.log(`Scenario counts: ${JSON.stringify(counts)}`);
console.log(`Endpoint list: ${[...endpointKinds.keys()].sort().join(' | ')}`);

