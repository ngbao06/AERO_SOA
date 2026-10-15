const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const collection = JSON.parse(fs.readFileSync(path.join(root, 'L1_isolated', '02_Flight_Catalog.postman_collection.json'), 'utf8'));
const environment = JSON.parse(fs.readFileSync(path.join(root, 'AERO_SOA.postman_environment.json'), 'utf8'));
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
  route = route.replace(/\/api\/v1\/(airports|airlines|planes|flights)\/(?:\{\{[A-Za-z0-9_]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/$1/{id}');
  return `${item.request.method} ${route}`;
}

if (collection.info?.schema !== 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json') failures.push('Collection is not Postman v2.1');
if (collection.item?.[0]?.name !== '00 - Health check') failures.push('Health check must be the first folder');
if (collection.item?.[1]?.name !== '01 - Bootstrap authentication') failures.push('Authentication bootstrap must follow health check');
compile(collection.event, 'collection');

const requests = flatten(collection.item);
if (requests.length !== 83) failures.push(`Expected 83 scenarios, found ${requests.length}`);

const endpointKinds = new Map();
const assignedVariables = new Set();
const referencedVariables = new Set();
for (const item of requests) {
  if (!/^\[(NORMAL|BOUNDARY|ABNORMAL)\]\[\d{3}\]/.test(item.name)) failures.push(`${item.name}: missing scenario/status labels`);
  if (!item.request?.method || !item.request?.url) failures.push(`${item.name}: missing method/url`);
  if (['GET', 'DELETE'].includes(item.request.method) && item.request.body) failures.push(`${item.name}: ${item.request.method} must not have a body`);
  compile(item.event, item.name);

  const scripts = (item.event || []).flatMap((entry) => entry.script?.exec || []).join('\n');
  for (const match of scripts.matchAll(/pm\.(?:environment|collectionVariables)\.set\(\s*["']([^"']+)["']/g)) assignedVariables.add(match[1]);
  const serialized = JSON.stringify(item);
  for (const match of serialized.matchAll(/\{\{([^{}]+)\}\}/g)) if (!match[1].startsWith('$')) referencedVariables.add(match[1]);

  if (item.name.startsWith('[NORMAL][201]') && item.request.method === 'POST') {
    const body = item.request.body?.raw || '';
    if (/"(?:id|status|createdAt|updatedAt|deletedAt)"\s*:/.test(body)) failures.push(`${item.name}: normal create sends a server-managed field`);
  }

  if (!['{{baseUrl}}/health', '{{baseUrl}}/api/v1/auth/login'].includes(item.request.url)) {
    const key = signature(item);
    const kinds = endpointKinds.get(key) || new Set();
    kinds.add(item.name.match(/^\[([^\]]+)\]/)[1]);
    endpointKinds.set(key, kinds);
  }
}

if (endpointKinds.size !== 26) failures.push(`Expected 26 Flight endpoints, found ${endpointKinds.size}`);
for (const [endpoint, kinds] of endpointKinds) if (!kinds.has('NORMAL')) failures.push(`${endpoint}: missing NORMAL scenario`);

const allScripts = JSON.stringify(collection.event) + requests.map((item) => JSON.stringify(item.event || [])).join('');
if (allScripts.includes('throw new Error')) failures.push('Scripts must skip prerequisites instead of throwing');
if (!allScripts.includes('pm.execution.skipRequest()')) failures.push('Missing non-blocking prerequisite skip logic');
if (!allScripts.includes('pm.variables.replaceIn')) failures.push('Dynamic create data must use pm.variables.replaceIn');

const environmentKeys = new Set((environment.values || []).map((entry) => entry.key));
for (const key of ['baseUrl', 'seedPassword', 'seedPasswordPlaintext', 'adminToken', 'passengerToken', 'flightId', 'departedFlightId', 'createdDepartureAirportId', 'createdArrivalAirportId']) {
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
console.log(`Validated Flight collection: ${requests.length} scenarios, ${endpointKinds.size} business endpoints.`);
console.log(`Scenario counts: ${JSON.stringify(counts)}`);
