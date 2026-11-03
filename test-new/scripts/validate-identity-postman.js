const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const collectionPath = path.join(root, 'L1_isolated', '01_Identity_Auth.postman_collection.json');
const environmentPath = path.join(root, 'AERO_SOA.postman_environment.json');
const expectedSchema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';

const collection = JSON.parse(fs.readFileSync(collectionPath, 'utf8'));
const environment = JSON.parse(fs.readFileSync(environmentPath, 'utf8'));
const failures = [];

function flatten(nodes, output = []) {
  for (const node of nodes || []) node.item ? flatten(node.item, output) : output.push(node);
  return output;
}

function routeSignature(item) {
  let route = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  route = route.replace(/\/api\/v1\/users\/(?:\{\{[A-Za-z0-9_]*UserId\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/users/{userId}');
  return `${item.request.method} ${route}`;
}

function compile(events, label) {
  for (const current of events || []) {
    try {
      new Function((current.script.exec || []).join('\n'));
    } catch (error) {
      failures.push(`${label}: invalid ${current.listen} JavaScript: ${error.message}`);
    }
  }
}

if (collection.info?.schema !== expectedSchema) failures.push('Collection is not Postman v2.1');
compile(collection.event, 'collection');

const requests = flatten(collection.item);
if (requests.length !== 56) failures.push(`Expected 56 requests including health check, found ${requests.length}`);

const registration = requests.find((item) => item.request?.method === 'POST' && item.request?.url === '{{baseUrl}}/api/v1/auth/register' && item.name.startsWith('[NORMAL]'));
const registrationPreRequest = (registration?.event || []).filter((entry) => entry.listen === 'prerequest').flatMap((entry) => entry.script.exec || []).join('\n');
const registrationBody = registration?.request?.body?.raw || '';
if (!registrationPreRequest.includes('pm.variables.replaceIn("{{$guid}}")')) failures.push('Normal registration must generate a fresh Postman UUID with replaceIn');
if (/"(?:userId|id)"\s*:/.test(registrationBody)) failures.push('Registration must not send a server-managed ID');

const allPreRequestScripts = requests.flatMap((item) => (item.event || []).filter((entry) => entry.listen === 'prerequest').flatMap((entry) => entry.script.exec || [])).join('\n');
if (allPreRequestScripts.includes('throw new Error')) failures.push('Pre-request scripts must skip unmet prerequisites instead of throwing and interrupting a run');
if (!allPreRequestScripts.includes('pm.execution.skipRequest()')) failures.push('Fixture-dependent requests must use pm.execution.skipRequest()');

const endpointKinds = new Map();
for (const item of requests) {
  if (!/^\[(NORMAL|BOUNDARY|ABNORMAL)\]\[\d{3}\]/.test(item.name)) failures.push(`${item.name}: missing scenario/status labels`);
  if (!item.request?.method || !item.request?.url) failures.push(`${item.name}: missing method/url`);
  if (['GET', 'DELETE'].includes(item.request.method) && item.request.body) failures.push(`${item.name}: ${item.request.method} must not have a body`);
  compile(item.event, item.name);
  if (item.request.url === '{{baseUrl}}/health') continue;
  const signature = routeSignature(item);
  const kinds = endpointKinds.get(signature) || new Set();
  kinds.add((item.name.match(/^\[([^\]]+)\]/) || [])[1]);
  endpointKinds.set(signature, kinds);
}

if (endpointKinds.size !== 16) failures.push(`Expected 16 endpoints, found ${endpointKinds.size}`);
for (const [endpoint, kinds] of endpointKinds) {
  if (!kinds.has('NORMAL')) failures.push(`${endpoint}: missing NORMAL scenario`);
}

const environmentKeys = new Set((environment.values || []).map((entry) => entry.key));
for (const key of ['baseUrl', 'seedPassword', 'seedPasswordPlaintext', 'adminToken', 'passengerToken', 'googleAuthorizationCode', 'emailVerificationToken', 'emailChangeOtp']) {
  if (!environmentKeys.has(key)) failures.push(`Environment is missing ${key}`);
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

console.log(`Validated Postman v2.1 collection: ${requests.length} requests, ${endpointKinds.size} endpoints.`);
console.log(`Scenario counts: ${JSON.stringify(counts)}`);
