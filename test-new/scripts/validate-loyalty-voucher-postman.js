const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const collection = JSON.parse(fs.readFileSync(path.join(root, 'L1_isolated', '05_Loyalty_Voucher.postman_collection.json'), 'utf8'));
const environment = JSON.parse(fs.readFileSync(path.join(root, 'AERO_SOA.postman_environment.json'), 'utf8'));
const failures = [];

function flatten(nodes, output = []) { for (const node of nodes || []) node.item ? flatten(node.item, output) : output.push(node); return output; }
function compile(events, label) { for (const current of events || []) { try { new Function((current.script?.exec || []).join('\n')); } catch (error) { failures.push(`${label}: invalid ${current.listen} JavaScript: ${error.message}`); } } }
function signature(item) {
  let route = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  route = route.replace(/\/api\/v1\/loyalty\/users\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/loyalty/users/{userId}');
  route = route.replace(/\/api\/v1\/vouchers\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/vouchers/{voucherId}');
  route = route.replace(/\/api\/v1\/tier-rules\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/tier-rules/{ruleId}');
  return `${item.request.method} ${route}`;
}

if (collection.info?.schema !== 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json') failures.push('Collection is not Postman v2.1');
if (collection.item?.[0]?.name !== '00 - Health check and run initialization') failures.push('Health folder must be first');
if (collection.item?.[1]?.name !== '01 - Bootstrap authentication') failures.push('Authentication bootstrap must follow health');
compile(collection.event, 'collection');

const requests = flatten(collection.item);
const endpointKinds = new Map();
const assigned = new Set();
const referenced = new Set();
for (const item of requests) {
  if (!/^\[(NORMAL|BOUNDARY|ABNORMAL)\](?:\[INTERNAL\])?\[\d{3}\]/.test(item.name)) failures.push(`${item.name}: missing labels`);
  if (!item.request?.method || !item.request?.url) failures.push(`${item.name}: missing method/url`);
  if (['GET','DELETE'].includes(item.request.method) && item.request.body) failures.push(`${item.name}: ${item.request.method} must not have a body`);
  compile(item.event, item.name);
  const scripts = (item.event || []).flatMap((entry) => entry.script?.exec || []).join('\n');
  for (const match of scripts.matchAll(/pm\.(?:environment|collectionVariables)\.set\(\s*["']([^"']+)["']/g)) assigned.add(match[1]);
  for (const match of JSON.stringify(item).matchAll(/\{\{([^{}]+)\}\}/g)) if (!match[1].startsWith('$')) referenced.add(match[1]);

  const route = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  if (item.name.startsWith('[NORMAL]') && item.request.method === 'POST' && route === '/api/v1/vouchers') {
    const body = item.request.body?.raw || '';
    if (/"(?:id|status|createdAt|updatedAt|deletedAt)"\s*:/.test(body)) failures.push(`${item.name}: normal create sends server-managed field`);
    if (!body.includes('{{') && !scripts.includes('pm.variables.replaceIn')) failures.push(`${item.name}: create data is not dynamic`);
  }
  if (!['{{baseUrl}}/health','{{baseUrl}}/api/v1/auth/login'].includes(item.request.url)) {
    const key = signature(item); const kinds = endpointKinds.get(key) || new Set(); kinds.add(item.name.match(/^\[([^\]]+)\]/)[1]); endpointKinds.set(key, kinds);
  }
}

const expected = new Set([
  'GET /api/v1/loyalty/me','GET /api/v1/loyalty/me/history','GET /api/v1/loyalty/users/{userId}','POST /api/v1/loyalty/users/{userId}/adjustments',
  'GET /api/v1/vouchers','GET /api/v1/vouchers/{voucherId}','POST /api/v1/vouchers/validate','POST /api/v1/vouchers/{voucherId}/redeem','POST /api/v1/vouchers/{voucherId}/restore','POST /api/v1/vouchers','POST /api/v1/vouchers/bulk','PATCH /api/v1/vouchers/{voucherId}/status','DELETE /api/v1/vouchers/{voucherId}',
  'GET /api/v1/tier-rules','POST /api/v1/tier-rules','PATCH /api/v1/tier-rules/{ruleId}','PATCH /api/v1/tier-rules/{ruleId}/status','DELETE /api/v1/tier-rules/{ruleId}'
]);
if (endpointKinds.size !== 18) failures.push(`Expected 18 endpoints, found ${endpointKinds.size}: ${[...endpointKinds.keys()].join(', ')}`);
for (const endpoint of expected) if (!endpointKinds.has(endpoint)) failures.push(`Missing endpoint: ${endpoint}`);
for (const endpoint of endpointKinds.keys()) if (!expected.has(endpoint)) failures.push(`Unexpected endpoint: ${endpoint}`);
for (const [endpoint, kinds] of endpointKinds) if (!kinds.has('NORMAL')) failures.push(`${endpoint}: missing NORMAL scenario`);

const allScripts = JSON.stringify(collection.event) + requests.map((item) => JSON.stringify(item.event || [])).join('');
if (allScripts.includes('throw new Error')) failures.push('Postman scripts must not throw');
if (!allScripts.includes('pm.execution.skipRequest()')) failures.push('Missing prerequisite skip logic');
if (!allScripts.includes('pm.variables.replaceIn')) failures.push('Missing dynamic UUID generation');

const environmentKeys = new Set((environment.values || []).map((entry) => entry.key));
const collectionKeys = new Set((collection.variable || []).map((entry) => entry.key));
for (const key of ['baseUrl','seedPasswordPlaintext','adminToken','passengerToken','passenger2Token','adminUserId','passengerUserId','passenger2UserId','bookingId','voucherId','expiredVoucherId','usedVoucherId','tierRuleId','silverTierRuleId','createdVoucherId','campaignId','createdTierRuleId']) if (!environmentKeys.has(key)) failures.push(`Environment is missing ${key}`);
for (const variable of referenced) if (!environmentKeys.has(variable) && !collectionKeys.has(variable) && !assigned.has(variable)) failures.push(`Referenced variable is never defined: ${variable}`);

if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
const counts = requests.reduce((result, item) => { const kind=item.name.match(/^\[([^\]]+)\]/)[1]; result[kind]=(result[kind]||0)+1; return result; }, {});
console.log(`Validated Loyalty-Voucher collection: ${requests.length} scenarios, ${endpointKinds.size} business endpoints.`);
console.log(`Scenario counts: ${JSON.stringify(counts)}`);
console.log(`Endpoint list: ${[...endpointKinds.keys()].sort().join(' | ')}`);

