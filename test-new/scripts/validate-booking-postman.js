const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const collectionPath = path.join(root, 'L1_isolated', '03_Booking_Seat_Ticket.postman_collection.json');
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
    try {
      new Function((current.script?.exec || []).join('\n'));
    } catch (error) {
      failures.push(`${label}: invalid ${current.listen} JavaScript: ${error.message}`);
    }
  }
}

function signature(item) {
  let route = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  route = route.replace(/\/api\/v1\/flights\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)\/seats$/i, '/api/v1/flights/{flightId}/seats');
  route = route.replace(/\/api\/v1\/seats\/locks\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36})$/i, '/api/v1/seats/locks/{lockId}');
  route = route.replace(/\/api\/v1\/bookings\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/bookings/{bookingId}');
  route = route.replace(/\/api\/v1\/tickets\/pnr\/(?:\{\{[^}]+\}\}|[^/]+)$/i, '/api/v1/tickets/pnr/{pnrCode}');
  route = route.replace(/\/api\/v1\/tickets\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/tickets/{ticketId}');
  return `${item.request.method} ${route}`;
}

if (collection.info?.schema !== 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json') failures.push('Collection is not Postman v2.1');
if (collection.item?.[0]?.name !== '00 - Health check and run initialization') failures.push('Health check must be the first folder');
if (collection.item?.[1]?.name !== '01 - Bootstrap authentication') failures.push('Authentication bootstrap must follow health check');
compile(collection.event, 'collection');

const requests = flatten(collection.item);
const endpointKinds = new Map();
const assignedVariables = new Set();
const referencedVariables = new Set();

for (const item of requests) {
  if (!/^\[(NORMAL|BOUNDARY|ABNORMAL)\](?:\[RUNTIME\])?\[\d{3}\]/.test(item.name)) failures.push(`${item.name}: missing scenario/status labels`);
  if (!item.request?.method || !item.request?.url) failures.push(`${item.name}: missing method/url`);
  if (['GET', 'DELETE'].includes(item.request.method) && item.request.body) failures.push(`${item.name}: ${item.request.method} must not have a body`);
  compile(item.event, item.name);

  const scripts = (item.event || []).flatMap((entry) => entry.script?.exec || []).join('\n');
  for (const match of scripts.matchAll(/pm\.(?:environment|collectionVariables)\.set\(\s*["']([^"']+)["']/g)) assignedVariables.add(match[1]);
  const serialized = JSON.stringify(item);
  for (const match of serialized.matchAll(/\{\{([^{}]+)\}\}/g)) if (!match[1].startsWith('$')) referencedVariables.add(match[1]);

  if (item.name.startsWith('[NORMAL]') && item.request.method === 'POST' && ['/api/v1/bookings', '/api/v1/bookings/initiate'].includes(item.request.url.replace('{{baseUrl}}', ''))) {
    const body = item.request.body?.raw || '';
    if (/"(?:id|userId|status|price|totalAmount|subtotalAmount|discountAmount)"\s*:/.test(body)) failures.push(`${item.name}: normal create sends a server-managed field`);
  }

  if (!['{{baseUrl}}/health', '{{baseUrl}}/api/v1/auth/login'].includes(item.request.url)) {
    const key = signature(item);
    const kinds = endpointKinds.get(key) || new Set();
    kinds.add(item.name.match(/^\[([^\]]+)\]/)[1]);
    endpointKinds.set(key, kinds);
  }
}

if (endpointKinds.size !== 16) failures.push(`Expected 16 Booking endpoints, found ${endpointKinds.size}: ${[...endpointKinds.keys()].join(', ')}`);
for (const [endpoint, kinds] of endpointKinds) if (!kinds.has('NORMAL')) failures.push(`${endpoint}: missing NORMAL scenario`);

const expectedEndpoints = new Set([
  'GET /api/v1/flights/{flightId}/seats',
  'POST /api/v1/seats/locks',
  'DELETE /api/v1/seats/locks/{lockId}',
  'POST /api/v1/bookings/initiate',
  'POST /api/v1/bookings',
  'GET /api/v1/bookings',
  'GET /api/v1/bookings/{bookingId}',
  'POST /api/v1/bookings/{bookingId}/cancel',
  'GET /api/v1/bookings/{bookingId}/status',
  'GET /api/v1/bookings/{bookingId}/payment',
  'GET /api/v1/tickets',
  'GET /api/v1/tickets/{ticketId}',
  'GET /api/v1/tickets/pnr/{pnrCode}',
  'POST /api/v1/tickets/verify',
  'POST /api/v1/tickets/{ticketId}/upgrade',
  'POST /api/v1/tickets/{ticketId}/use'
]);
for (const endpoint of expectedEndpoints) if (!endpointKinds.has(endpoint)) failures.push(`Missing endpoint: ${endpoint}`);
for (const endpoint of endpointKinds.keys()) if (!expectedEndpoints.has(endpoint)) failures.push(`Unexpected endpoint: ${endpoint}`);

const allScripts = JSON.stringify(collection.event) + requests.map((item) => JSON.stringify(item.event || [])).join('');
if (allScripts.includes('throw new Error')) failures.push('Postman scripts must skip prerequisites instead of throwing');
if (!allScripts.includes('pm.execution.skipRequest()')) failures.push('Missing non-blocking prerequisite skip logic');
if (!allScripts.includes('pm.variables.replaceIn')) failures.push('Dynamic run data must use pm.variables.replaceIn');

const environmentKeys = new Set((environment.values || []).map((entry) => entry.key));
for (const key of ['baseUrl', 'seedPassword', 'seedPasswordPlaintext', 'adminToken', 'passengerToken', 'passenger2Token', 'gateToken', 'adminUserId', 'passengerUserId', 'passenger2UserId', 'gateUserId', 'flightId', 'departedFlightId', 'e2eFlightId', 'bookingId', 'ticketId', 'paymentId', 'seedPnrCode', 'lockedTicketId']) {
  if (!environmentKeys.has(key)) failures.push(`Environment is missing ${key}`);
}
const collectionKeys = new Set((collection.variable || []).map((entry) => entry.key));
for (const variable of referencedVariables) {
  if (!environmentKeys.has(variable) && !collectionKeys.has(variable) && !assignedVariables.has(variable)) failures.push(`Referenced variable is never defined: ${variable}`);
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}

const counts = requests.reduce((result, item) => {
  const kind = item.name.match(/^\[([^\]]+)\]/)[1];
  result[kind] = (result[kind] || 0) + 1;
  return result;
}, {});
console.log(`Validated Booking collection: ${requests.length} scenarios, ${endpointKinds.size} business endpoints.`);
console.log(`Scenario counts: ${JSON.stringify(counts)}`);
console.log(`Endpoint list: ${[...endpointKinds.keys()].sort().join(' | ')}`);
