const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const collection = JSON.parse(fs.readFileSync(path.join(root, 'L1_isolated', '06_Analytics_Reporting.postman_collection.json'), 'utf8'));
const environment = JSON.parse(fs.readFileSync(path.join(root, 'AERO_SOA.postman_environment.json'), 'utf8'));
const failures = [];
function flatten(nodes, output = []) { for (const node of nodes || []) node.item ? flatten(node.item, output) : output.push(node); return output; }
function compile(events, label) { for (const current of events || []) { try { new Function((current.script?.exec || []).join('\n')); } catch (error) { failures.push(`${label}: invalid ${current.listen} JavaScript: ${error.message}`); } } }

if (collection.info?.schema !== 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json') failures.push('Collection is not Postman v2.1');
if (collection.item?.[0]?.name !== '00 - Health check and run initialization') failures.push('Health folder must be first');
if (collection.item?.[1]?.name !== '01 - Bootstrap authentication') failures.push('Authentication bootstrap must follow health');
compile(collection.event, 'collection');
const requests = flatten(collection.item); const endpointKinds = new Map(); const assigned=new Set(); const referenced=new Set();
for (const item of requests) {
  if (!/^\[(NORMAL|BOUNDARY|ABNORMAL)\]\[\d{3}\]/.test(item.name)) failures.push(`${item.name}: missing labels`);
  if (!item.request?.method || !item.request?.url) failures.push(`${item.name}: missing method/url`);
  if (item.request.method === 'GET' && item.request.body) failures.push(`${item.name}: GET must not have a body`);
  compile(item.event, item.name);
  const scripts=(item.event||[]).flatMap((entry)=>entry.script?.exec||[]).join('\n');
  for (const match of scripts.matchAll(/pm\.(?:environment|collectionVariables)\.set\(\s*["']([^"']+)["']/g)) assigned.add(match[1]);
  for (const match of JSON.stringify(item).matchAll(/\{\{([^{}]+)\}\}/g)) if (!match[1].startsWith('$')) referenced.add(match[1]);
  if (!['{{baseUrl}}/health','{{baseUrl}}/api/v1/auth/login'].includes(item.request.url)) { const key=`${item.request.method} ${item.request.url.replace('{{baseUrl}}','').split('?')[0]}`; const kinds=endpointKinds.get(key)||new Set(); kinds.add(item.name.match(/^\[([^\]]+)\]/)[1]); endpointKinds.set(key,kinds); }
  if (item.name.startsWith('[NORMAL]') && item.request.method === 'POST' && item.request.url.endsWith('/reports/snapshots/rebuild')) { const body=item.request.body?.raw||''; if (/"(?:jobId|status)"\s*:/.test(body)) failures.push(`${item.name}: normal rebuild sends server-managed field`); }
}
const expected = new Set(['GET /api/v1/reports/dashboard','GET /api/v1/reports/revenue','GET /api/v1/reports/load-factor','GET /api/v1/reports/snapshots','POST /api/v1/reports/snapshots/rebuild']);
if (endpointKinds.size !== 5) failures.push(`Expected 5 endpoints, found ${endpointKinds.size}`);
for (const endpoint of expected) if (!endpointKinds.has(endpoint)) failures.push(`Missing endpoint: ${endpoint}`);
for (const endpoint of endpointKinds.keys()) if (!expected.has(endpoint)) failures.push(`Unexpected endpoint: ${endpoint}`);
for (const [endpoint,kinds] of endpointKinds) if (!kinds.has('NORMAL')) failures.push(`${endpoint}: missing NORMAL scenario`);
const allScripts=JSON.stringify(collection.event)+requests.map((item)=>JSON.stringify(item.event||[])).join('');
if (allScripts.includes('throw new Error')) failures.push('Postman scripts must not throw');
if (!allScripts.includes('pm.execution.skipRequest()')) failures.push('Missing prerequisite skip logic');
if (!allScripts.includes('pm.variables.replaceIn')) failures.push('Missing dynamic run UUID generation');
const environmentKeys=new Set((environment.values||[]).map((entry)=>entry.key)); const collectionKeys=new Set((collection.variable||[]).map((entry)=>entry.key));
for (const key of ['baseUrl','seedPasswordPlaintext','adminToken','passengerToken','adminUserId','passengerUserId','flightId','reportJobId']) if (!environmentKeys.has(key)) failures.push(`Environment is missing ${key}`);
for (const variable of referenced) if (!environmentKeys.has(variable)&&!collectionKeys.has(variable)&&!assigned.has(variable)) failures.push(`Referenced variable is never defined: ${variable}`);
if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
const counts=requests.reduce((result,item)=>{const kind=item.name.match(/^\[([^\]]+)\]/)[1]; result[kind]=(result[kind]||0)+1; return result;},{});
console.log(`Validated Analytics collection: ${requests.length} scenarios, ${endpointKinds.size} business endpoints.`);
console.log(`Scenario counts: ${JSON.stringify(counts)}`);
console.log(`Endpoint list: ${[...endpointKinds.keys()].sort().join(' | ')}`);

