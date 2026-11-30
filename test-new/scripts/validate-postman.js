const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const expectedSchema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const failures = [];
let requestCount = 0;
let collectionCount = 0;
const referencedVariables = new Set();
const assignedVariables = new Set();

function fail(message) { failures.push(message); }

function walk(dir) {
  if (!fs.existsSync(dir)) { fail(`Missing Postman artifact directory: ${path.relative(root, dir)}`); return []; }
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function compileEvents(events, label) {
  for (const e of events || []) {
    const source = (e.script && e.script.exec || []).join('\n');
    try { new Function(source); } catch (error) { fail(`${label}: invalid ${e.listen} script: ${error.message}`); }
  }
}

function inspectItems(items, file, names = new Set()) {
  for (const item of items || []) {
    if (!item.name) fail(`${file}: item without name`);
    const scriptSource = (item.event || []).flatMap((e) => e.script && e.script.exec || []).join('\n');
    for (const match of scriptSource.matchAll(/pm\.(?:environment|collectionVariables)\.set\(\s*["']([^"']+)["']/g)) assignedVariables.add(match[1]);
    if (item.request) {
      requestCount += 1;
      const scoped = `${file}: ${item.name}`;
      if (names.has(item.name)) fail(`${scoped}: duplicate request name in collection`);
      names.add(item.name);
      if (!item.request.method || !item.request.url) fail(`${scoped}: missing method/url`);
      const url = typeof item.request.url === 'string' ? item.request.url : item.request.url.raw;
      const method = item.request.method.toUpperCase();
      if (['GET', 'DELETE'].includes(method) && item.request.body) fail(`${scoped}: ${method} request must not have a body`);
      const tests = (item.event || []).filter((e) => e.listen === 'test').flatMap((e) => e.script.exec || []).join('\n');
      if (!tests.includes('pm.response')) fail(`${scoped}: missing response assertion`);
      if (!tests.includes('Status code is')) fail(`${scoped}: missing expected status assertion`);
      const statusMatch = tests.match(/Status code is (\d+)/);
      if (!statusMatch) fail(`${scoped}: expected status must be one exact HTTP code`);
      const expectedStatus = statusMatch ? Number(statusMatch[1]) : 0;
      if (url.startsWith('{{baseUrl}}') && !url.endsWith('/api/v1/payments/momo-ipn')) {
        if (expectedStatus === 204) {
          if (!tests.includes('204 response has no body')) fail(`${scoped}: missing empty-body assertion for 204`);
        } else if (expectedStatus >= 200 && expectedStatus < 300) {
          if (!tests.includes('documented success envelope')) fail(`${scoped}: missing success envelope assertion`);
          if (!tests.includes('Content-Type is JSON')) fail(`${scoped}: missing JSON content-type assertion`);
        } else if (expectedStatus >= 400) {
          if (!tests.includes('documented error envelope and code')) fail(`${scoped}: missing error envelope/code assertion`);
          if (!tests.includes('payload.error.code')) fail(`${scoped}: missing error code assertion`);
        }
      }
      if (method === 'POST' && url.replace('{{baseUrl}}', '').split('?')[0] === '/api/v1/payments') {
        const headerKeys = new Set((item.request.header || []).map((header) => header.key.toLowerCase()));
        const intentionalMissingHeaderTest = item.name === 'Reject payment without idempotency key' && expectedStatus === 400;
        if (!headerKeys.has('idempotency-key') && !intentionalMissingHeaderTest) fail(`${scoped}: payment creation is missing Idempotency-Key`);
      }
      compileEvents(item.event, scoped);
    }
    inspectItems(item.item, file, names);
  }
}

const files = ['1-isolated-service', '2-contract', '3-end-to-end']
  .flatMap((directory) => walk(path.join(root, directory)))
  .filter((file) => file.endsWith('.postman_collection.json')).sort();
const requiredCollections = [
  '1-isolated-service/01_Identity_Auth_Notification.postman_collection.json',
  '1-isolated-service/02_Flight_Catalog.postman_collection.json',
  '1-isolated-service/03_Booking_Seat_Ticket.postman_collection.json',
  '1-isolated-service/04_Payment.postman_collection.json',
  '1-isolated-service/05_Loyalty_Voucher_Tier.postman_collection.json',
  '1-isolated-service/06_Analytics_Reporting.postman_collection.json',
  '2-contract/01_Contract_Schema_Validation.postman_collection.json',
  '3-end-to-end/01_Saga_Cross_Service_Flows.postman_collection.json'
];
for (const relative of requiredCollections) {
  if (!fs.existsSync(path.join(root, relative))) fail(`Missing Postman artifact: ${relative}`);
}
for (const file of files) {
  collectionCount += 1;
  let json;
  try { json = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { fail(`${file}: invalid JSON: ${error.message}`); continue; }
  if (!json.info || json.info.schema !== expectedSchema) fail(`${file}: not Postman Collection v2.1.0`);
  if (!Array.isArray(json.item) || json.item.length === 0) fail(`${file}: empty item list`);
  const serialized = JSON.stringify(json);
  for (const match of serialized.matchAll(/\{\{([^{}]+)\}\}/g)) {
    if (!match[1].startsWith('$')) referencedVariables.add(match[1]);
  }
  const collectionTests = (json.event || []).flatMap((e) => e.script && e.script.exec || []).join('\n');
  if (!collectionTests.includes('responseTime') || !collectionTests.includes('1500')) fail(`${file}: missing collection response-time assertion`);
  compileEvents(json.event, file);
  inspectItems(json.item, path.relative(root, file));
}

let environment;
try { environment = JSON.parse(fs.readFileSync(path.join(root, 'AERO_SOA.postman_environment.json'), 'utf8')); } catch (error) { fail(`Environment JSON invalid: ${error.message}`); }
if (environment) {
  const keys = new Set((environment.values || []).map((v) => v.key));
  for (const key of ['baseUrl', 'token', 'mockServerUrl', 'adminToken', 'passengerToken']) {
    if (!keys.has(key)) fail(`Environment missing ${key}`);
  }
  for (const variable of referencedVariables) {
    if (!keys.has(variable) && !assignedVariables.has(variable)) fail(`Referenced variable is never defined: ${variable}`);
  }
}

const matrixPath = path.join(root, 'TEST_MATRIX.md');
const matrix = fs.existsSync(matrixPath) ? fs.readFileSync(matrixPath, 'utf8') : null;
if (matrix === null) fail('Missing Postman artifact: TEST_MATRIX.md');
else {
  const declared = Number((matrix.match(/Tổng cộng \*\*(\d+) kịch bản/) || [])[1]);
  if (declared !== requestCount) fail(`Matrix declares ${declared}, collections contain ${requestCount}`);
  const matrixRows = matrix.split(/\r?\n/).filter((line) => /^\| \d+ \|/.test(line));
  if (matrixRows.length !== requestCount) fail(`Matrix contains ${matrixRows.length} scenario rows, collections contain ${requestCount}`);
}
if (collectionCount !== 8) fail(`Expected 8 collections, found ${collectionCount}`);

const sagaPath = path.join(root, '3-end-to-end', '01_Saga_Cross_Service_Flows.postman_collection.json');
if (!fs.existsSync(sagaPath)) fail('Missing Postman artifact: 3-end-to-end/01_Saga_Cross_Service_Flows.postman_collection.json');
else {
  const saga = fs.readFileSync(sagaPath, 'utf8');
  if (!saga.includes('setTimeout(function () { setNext(pm.info.requestName); }, pollInterval)')) fail('Saga polling does not delay the next retry');
  if (!saga.includes('const maxRetries = 4')) fail('Saga polling must use exactly 4 retries');
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`Validated ${collectionCount} Postman v2.1 collections, ${requestCount} requests, environment and matrix.`);
