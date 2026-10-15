const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const folders = [];

function event(listen, exec) {
  return { listen, script: { type: 'text/javascript', exec } };
}

function auth(token) {
  return { key: 'Authorization', value: `Bearer {{${token}}}`, type: 'text' };
}

function request({ kind, status, error, name, method, url, token, body, pre = [], tests = [], description = '' }) {
  const headers = [{ key: 'Accept', value: 'application/json', type: 'text' }];
  if (token) headers.push(auth(token));
  if (body !== undefined) headers.push({ key: 'Content-Type', value: 'application/json', type: 'text' });
  return {
    name: `[${kind}][${status}]${error ? `[ERR:${error}]` : ''} ${name}`,
    ...(pre.length || tests.length ? { event: [
      ...(pre.length ? [event('prerequest', pre)] : []),
      ...(tests.length ? [event('test', tests)] : [])
    ] } : {}),
    request: {
      method,
      header: headers,
      ...(body !== undefined ? { body: { mode: 'raw', raw: typeof body === 'string' ? body : JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } } } : {}),
      url,
      description
    }
  };
}

function folder(name, item) {
  folders.push({ name, item });
}

function requireVariables(...names) {
  return [
    `const requiredNames = ${JSON.stringify(names)};`,
    'const missingNames = requiredNames.filter((name) => !pm.environment.get(name) && !pm.collectionVariables.get(name));',
    'if (missingNames.length) {',
    '  const reason = `PREREQUISITE MISSING: ${missingNames.join(", ")}; this request is skipped and the collection will continue`;',
    '  console.error(reason);',
    '  pm.collectionVariables.set("lastSkippedPrerequisite", reason);',
    '  pm.execution.skipRequest();',
    '}'
  ];
}

function saveId(variable) {
  return [
    'if (pm.response.code === 201) {',
    '  const data = pm.response.json().data;',
    `  pm.environment.set("${variable}", data.id);`,
    `  pm.test("${variable} is a UUID", function () { pm.expect(data.id).to.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i); });`,
    '}'
  ];
}

function saveUnexpectedId(variable) {
  return [
    'if (pm.response.code === 201) {',
    `  pm.environment.set("${variable}", pm.response.json().data.id);`,
    `  console.warn("Implementation accepted an invalid request; saved ${variable} for cleanup");`,
    '}'
  ];
}

function tokenTests(tokenName, role, userIdName) {
  return [
    'if (pm.response.code === 200) {',
    '  const data = pm.response.json().data;',
    `  pm.environment.set("${tokenName}", data.accessToken);`,
    `  pm.environment.set("${userIdName}", data.user.id);`,
    '  pm.environment.set("token", data.accessToken);',
    '  pm.test("Login returns the expected role and token pair", function () {',
    '    pm.expect(data.accessToken).to.be.a("string").and.not.empty;',
    '    pm.expect(data.refreshToken).to.be.a("string").and.not.empty;',
    `    pm.expect(data.user.role).to.eql("${role}");`,
    '  });',
    '}'
  ];
}

const validLayout = {
  rows: [
    { row: 1, seats: [
      { number: '1A', cabinClass: 'BUSINESS' },
      { number: '1B', cabinClass: 'ECONOMY' }
    ] }
  ]
};

folder('00 - Health check', [
  request({ kind: 'NORMAL', status: 200, name: 'Gateway health before Flight tests', method: 'GET', url: '{{baseUrl}}/health', tests: [
    'if (pm.response.code === 200) pm.test("Gateway reports UP", () => pm.expect(pm.response.json().data).to.deep.eql({ status: "UP" }));'
  ] })
]);

folder('01 - Bootstrap authentication', [
  request({ kind: 'NORMAL', status: 200, name: 'Login admin and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('adminToken', 'ADMIN', 'adminUserId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Login passenger for RBAC tests', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger1@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('passengerToken', 'PASSENGER', 'passengerUserId') }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject wrong admin password', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: 'WrongPassword!123' } })
]);

folder('02 - Public flight API', [
  request({ kind: 'NORMAL', status: 200, name: 'Search scheduled flights', method: 'GET', url: '{{baseUrl}}/api/v1/flights/search?departureAirport=HAN&arrivalAirport=SGN&departureDate={{seedSearchDate}}&passengers=1&cabinClass=ECONOMY&page=1&pageSize=20', pre: [
    'const date = new Date(Date.now() + 2 * 86400000);',
    'pm.collectionVariables.set("seedSearchDate", date.toISOString().slice(0, 10));'
  ], tests: ['if (pm.response.code === 200) pm.test("Search response is paginated", () => { const d=pm.response.json().data; pm.expect(d.items).to.be.an("array"); pm.expect(d.page).to.eql(1); });'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject search without departure date', method: 'GET', url: '{{baseUrl}}/api/v1/flights/search?departureAirport=HAN&arrivalAirport=SGN' }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject search with identical airports', method: 'GET', url: '{{baseUrl}}/api/v1/flights/search?departureAirport=HAN&arrivalAirport=HAN&departureDate={{seedSearchDate}}' }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Clamp public search pagination', method: 'GET', url: '{{baseUrl}}/api/v1/flights/search?departureAirport=HAN&arrivalAirport=SGN&departureDate={{seedSearchDate}}&page=0&pageSize=101' }),
  request({ kind: 'NORMAL', status: 200, name: 'Get seeded flight detail', method: 'GET', url: '{{baseUrl}}/api/v1/flights/{{flightId}}', tests: ['if (pm.response.code === 200) pm.test("Seed flight is returned", () => pm.expect(pm.response.json().data.id).to.eql(pm.environment.get("flightId")));'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Get unknown flight', method: 'GET', url: '{{baseUrl}}/api/v1/flights/ffffffff-ffff-4fff-8fff-ffffffffffff' }),
  request({ kind: 'NORMAL', status: 200, name: 'Get seeded flight availability', method: 'GET', url: '{{baseUrl}}/api/v1/flights/{{flightId}}/availability', tests: ['if (pm.response.code === 200) pm.test("Availability has seat totals", () => { const d=pm.response.json().data; pm.expect(d.totalSeats).to.be.above(0); pm.expect(d.availableSeats).to.be.at.most(d.totalSeats); });'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed flight UUID', method: 'GET', url: '{{baseUrl}}/api/v1/flights/not-a-uuid' })
]);

folder('03 - Airport lifecycle', [
  request({ kind: 'NORMAL', status: 200, name: 'List airports', method: 'GET', url: '{{baseUrl}}/api/v1/airports?page=1&pageSize=20&status=ACTIVE', token: 'adminToken', tests: ['if (pm.response.code === 200) pm.test("Airport list is paginated", () => pm.expect(pm.response.json().data.items).to.be.an("array"));'] }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Clamp airport pagination', method: 'GET', url: '{{baseUrl}}/api/v1/airports?page=0&pageSize=101', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 403, error: 'ROLE_REQUIRED', name: 'Reject passenger listing airports', method: 'GET', url: '{{baseUrl}}/api/v1/airports', token: 'passengerToken' }),
  request({ kind: 'NORMAL', status: 201, name: 'Create departure airport with random codes', method: 'POST', url: '{{baseUrl}}/api/v1/airports', token: 'adminToken', pre: [
    'const createUuid = pm.variables.replaceIn("{{$guid}}");',
    'const hex = createUuid.replace(/-/g, "").toUpperCase();',
    'const letters = [...hex].map((c) => String.fromCharCode(65 + parseInt(c, 16))).join("");',
    'pm.collectionVariables.set("flightRunUuid", createUuid);',
    'pm.collectionVariables.set("departureIata", letters.slice(0, 3));',
    'pm.collectionVariables.set("departureIcao", letters.slice(3, 7));',
    'pm.collectionVariables.set("arrivalIata", letters.slice(7, 10));',
    'pm.collectionVariables.set("arrivalIcao", letters.slice(10, 14));',
    'pm.collectionVariables.set("airlineCode", letters.slice(14, 16));',
    'pm.collectionVariables.set("injectedIata", letters.slice(16, 19));',
    'pm.collectionVariables.set("injectedIcao", letters.slice(19, 23));',
    'pm.collectionVariables.set("injectedAirlineCode", letters.slice(23, 25));',
    'pm.collectionVariables.set("registrationCode", `TST-${hex.slice(0, 6)}`);',
    'pm.collectionVariables.set("flightNumber", `T${hex.slice(0, 7)}`);',
    'pm.collectionVariables.set("sameFlightNumber", `S${hex.slice(1, 8)}`);',
    'pm.collectionVariables.set("timeFlightNumber", `M${hex.slice(2, 9)}`);',
    'pm.collectionVariables.set("priceFlightNumber", `P${hex.slice(3, 10)}`);',
    'const departure = new Date(Date.now() + 10 * 86400000);',
    'const arrival = new Date(departure.getTime() + 2 * 3600000);',
    'pm.collectionVariables.set("dynamicDepartureTime", departure.toISOString());',
    'pm.collectionVariables.set("dynamicArrivalTime", arrival.toISOString());'
  ], body: { iataCode: '{{departureIata}}', icaoCode: '{{departureIcao}}', name: 'Automated Departure Airport', city: 'Test Departure City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' }, tests: saveId('createdDepartureAirportId') }),
  request({ kind: 'NORMAL', status: 201, name: 'Create arrival airport with random codes', method: 'POST', url: '{{baseUrl}}/api/v1/airports', token: 'adminToken', pre: requireVariables('arrivalIata', 'arrivalIcao'), body: { iataCode: '{{arrivalIata}}', icaoCode: '{{arrivalIcao}}', name: 'Automated Arrival Airport', city: 'Test Arrival City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' }, tests: saveId('createdArrivalAirportId') }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject duplicate airport codes', method: 'POST', url: '{{baseUrl}}/api/v1/airports', token: 'adminToken', pre: requireVariables('departureIata'), body: { iataCode: '{{departureIata}}', icaoCode: '{{departureIcao}}', name: 'Duplicate Airport', city: 'Duplicate City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject lowercase and short airport codes', method: 'POST', url: '{{baseUrl}}/api/v1/airports', token: 'adminToken', body: { iataCode: 'ab', icaoCode: 'abcd', name: 'Invalid Airport', city: 'City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject server-managed airport ID', method: 'POST', url: '{{baseUrl}}/api/v1/airports', token: 'adminToken', pre: requireVariables('injectedIata', 'injectedIcao'), body: { id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', iataCode: '{{injectedIata}}', icaoCode: '{{injectedIcao}}', name: 'Injected Airport', city: 'City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' }, tests: saveUnexpectedId('unexpectedAirportId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Get created airport', method: 'GET', url: '{{baseUrl}}/api/v1/airports/{{createdDepartureAirportId}}', token: 'adminToken', pre: requireVariables('createdDepartureAirportId') }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Get unknown airport', method: 'GET', url: '{{baseUrl}}/api/v1/airports/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'adminToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Update created airport', method: 'PATCH', url: '{{baseUrl}}/api/v1/airports/{{createdDepartureAirportId}}', token: 'adminToken', pre: requireVariables('createdDepartureAirportId'), body: { name: 'Updated Automated Departure Airport', city: 'Updated City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject protected airport code update', method: 'PATCH', url: '{{baseUrl}}/api/v1/airports/{{createdDepartureAirportId}}', token: 'adminToken', pre: requireVariables('createdDepartureAirportId'), body: { name: 'Protected Field Test', city: 'City', country: 'Vietnam', timezone: 'Asia/Ho_Chi_Minh', iataCode: 'BAD' } }),
  request({ kind: 'NORMAL', status: 200, name: 'Set departure airport under maintenance', method: 'PATCH', url: '{{baseUrl}}/api/v1/airports/{{createdDepartureAirportId}}/status', token: 'adminToken', pre: requireVariables('createdDepartureAirportId'), body: { status: 'UNDER_MAINTENANCE', reason: 'Automated dependency test' } }),
  request({ kind: 'NORMAL', status: 200, name: 'Reactivate departure airport', method: 'PATCH', url: '{{baseUrl}}/api/v1/airports/{{createdDepartureAirportId}}/status', token: 'adminToken', pre: requireVariables('createdDepartureAirportId'), body: { status: 'ACTIVE', reason: 'Restore for flight creation' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown airport status', method: 'PATCH', url: '{{baseUrl}}/api/v1/airports/{{createdDepartureAirportId}}/status', token: 'adminToken', pre: requireVariables('createdDepartureAirportId'), body: { status: 'CLOSED', reason: 'Invalid enum test' } })
]);

folder('04 - Airline lifecycle', [
  request({ kind: 'NORMAL', status: 200, name: 'List airlines', method: 'GET', url: '{{baseUrl}}/api/v1/airlines?page=1&pageSize=20', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject airline list without token', method: 'GET', url: '{{baseUrl}}/api/v1/airlines' }),
  request({ kind: 'NORMAL', status: 201, name: 'Create airline with random code', method: 'POST', url: '{{baseUrl}}/api/v1/airlines', token: 'adminToken', pre: requireVariables('airlineCode'), body: { code: '{{airlineCode}}', name: 'Automated Test Airline', country: 'Vietnam' }, tests: saveId('createdAirlineId') }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject duplicate airline code', method: 'POST', url: '{{baseUrl}}/api/v1/airlines', token: 'adminToken', pre: requireVariables('airlineCode'), body: { code: '{{airlineCode}}', name: 'Duplicate Test Airline', country: 'Vietnam' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject server-managed airline status', method: 'POST', url: '{{baseUrl}}/api/v1/airlines', token: 'adminToken', pre: requireVariables('injectedAirlineCode'), body: { code: '{{injectedAirlineCode}}', name: 'Status Injection Airline', country: 'Vietnam', status: 'ACTIVE' }, tests: saveUnexpectedId('unexpectedAirlineId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Get created airline', method: 'GET', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}', token: 'adminToken', pre: requireVariables('createdAirlineId') }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed airline UUID', method: 'GET', url: '{{baseUrl}}/api/v1/airlines/not-a-uuid', token: 'adminToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Update created airline', method: 'PATCH', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}', token: 'adminToken', pre: requireVariables('createdAirlineId'), body: { name: 'Updated Automated Airline', country: 'Vietnam' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject protected airline code update', method: 'PATCH', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}', token: 'adminToken', pre: requireVariables('createdAirlineId'), body: { name: 'Protected Code Update', country: 'Vietnam', code: 'YY' } }),
  request({ kind: 'NORMAL', status: 200, name: 'Set airline inactive', method: 'PATCH', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}/status', token: 'adminToken', pre: requireVariables('createdAirlineId'), body: { status: 'INACTIVE', reason: 'Automated dependency test' } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject plane for inactive airline', method: 'POST', url: '{{baseUrl}}/api/v1/planes', token: 'adminToken', pre: requireVariables('createdAirlineId', 'registrationCode'), body: { airlineId: '{{createdAirlineId}}', registrationCode: '{{registrationCode}}-X', maxSeats: 2, cabinLayout: validLayout } }),
  request({ kind: 'NORMAL', status: 200, name: 'Reactivate airline', method: 'PATCH', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}/status', token: 'adminToken', pre: requireVariables('createdAirlineId'), body: { status: 'ACTIVE', reason: 'Restore for plane creation' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown airline status', method: 'PATCH', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}/status', token: 'adminToken', pre: requireVariables('createdAirlineId'), body: { status: 'SUSPENDED', reason: 'Invalid enum test' } })
]);

folder('05 - Plane lifecycle', [
  request({ kind: 'NORMAL', status: 200, name: 'List planes', method: 'GET', url: '{{baseUrl}}/api/v1/planes?page=1&pageSize=20', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 403, error: 'ROLE_REQUIRED', name: 'Reject passenger listing planes', method: 'GET', url: '{{baseUrl}}/api/v1/planes', token: 'passengerToken' }),
  request({ kind: 'NORMAL', status: 201, name: 'Create plane with valid cabin layout', method: 'POST', url: '{{baseUrl}}/api/v1/planes', token: 'adminToken', pre: requireVariables('createdAirlineId', 'registrationCode'), body: { airlineId: '{{createdAirlineId}}', registrationCode: '{{registrationCode}}', maxSeats: 2, cabinLayout: validLayout }, tests: saveId('createdPlaneId') }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject duplicate plane registration', method: 'POST', url: '{{baseUrl}}/api/v1/planes', token: 'adminToken', pre: requireVariables('createdAirlineId', 'registrationCode'), body: { airlineId: '{{createdAirlineId}}', registrationCode: '{{registrationCode}}', maxSeats: 2, cabinLayout: validLayout } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject layout whose seat total differs from maxSeats', method: 'POST', url: '{{baseUrl}}/api/v1/planes', token: 'adminToken', pre: requireVariables('createdAirlineId', 'registrationCode'), body: { airlineId: '{{createdAirlineId}}', registrationCode: 'BT-{{registrationCode}}', maxSeats: 3, cabinLayout: validLayout }, tests: saveUnexpectedId('unexpectedPlaneTotalId') }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject duplicate seat numbers', method: 'POST', url: '{{baseUrl}}/api/v1/planes', token: 'adminToken', pre: requireVariables('createdAirlineId', 'registrationCode'), body: { airlineId: '{{createdAirlineId}}', registrationCode: 'BD-{{registrationCode}}', maxSeats: 2, cabinLayout: { rows: [{ row: 1, seats: [{ number: '1A', cabinClass: 'ECONOMY' }, { number: '1A', cabinClass: 'BUSINESS' }] }] } }, tests: saveUnexpectedId('unexpectedPlaneDuplicateId') }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown cabin class', method: 'POST', url: '{{baseUrl}}/api/v1/planes', token: 'adminToken', pre: requireVariables('createdAirlineId', 'registrationCode'), body: { airlineId: '{{createdAirlineId}}', registrationCode: 'BC-{{registrationCode}}', maxSeats: 1, cabinLayout: { rows: [{ row: 1, seats: [{ number: '1A', cabinClass: 'FIRST' }] }] } }, tests: saveUnexpectedId('unexpectedPlaneClassId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Get created plane', method: 'GET', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}', token: 'adminToken', pre: requireVariables('createdPlaneId') }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Get unknown plane', method: 'GET', url: '{{baseUrl}}/api/v1/planes/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'adminToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Update created plane', method: 'PATCH', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}', token: 'adminToken', pre: requireVariables('createdPlaneId', 'createdAirlineId'), body: { airlineId: '{{createdAirlineId}}', registrationCode: '{{registrationCode}}', maxSeats: 2, cabinLayout: validLayout } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject plane update with zero seats', method: 'PATCH', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}', token: 'adminToken', pre: requireVariables('createdPlaneId', 'createdAirlineId'), body: { airlineId: '{{createdAirlineId}}', registrationCode: '{{registrationCode}}', maxSeats: 0, cabinLayout: { rows: [] } } }),
  request({ kind: 'NORMAL', status: 200, name: 'Set plane to maintenance', method: 'PATCH', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}/status', token: 'adminToken', pre: requireVariables('createdPlaneId'), body: { status: 'MAINTENANCE', reason: 'Automated dependency test' } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject flight using maintenance plane', method: 'POST', url: '{{baseUrl}}/api/v1/flights', token: 'adminToken', pre: requireVariables('createdAirlineId', 'createdPlaneId', 'createdDepartureAirportId', 'createdArrivalAirportId'), body: { flightNumber: '{{flightNumber}}', airlineId: '{{createdAirlineId}}', planeId: '{{createdPlaneId}}', departureAirportId: '{{createdDepartureAirportId}}', arrivalAirportId: '{{createdArrivalAirportId}}', departureTime: '{{dynamicDepartureTime}}', arrivalTime: '{{dynamicArrivalTime}}', basePriceEconomy: '1200000.00', basePriceBusiness: '3000000.00' } }),
  request({ kind: 'NORMAL', status: 200, name: 'Reactivate plane', method: 'PATCH', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}/status', token: 'adminToken', pre: requireVariables('createdPlaneId'), body: { status: 'ACTIVE', reason: 'Restore for flight creation' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown plane status', method: 'PATCH', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}/status', token: 'adminToken', pre: requireVariables('createdPlaneId'), body: { status: 'BROKEN', reason: 'Invalid enum test' } })
]);

folder('06 - Flight administration', [
  request({ kind: 'NORMAL', status: 200, name: 'List flights as admin', method: 'GET', url: '{{baseUrl}}/api/v1/flights?page=1&pageSize=20&status=SCHEDULED', token: 'adminToken' }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Clamp admin flight pagination', method: 'GET', url: '{{baseUrl}}/api/v1/flights?page=0&pageSize=101', token: 'adminToken' }),
  request({ kind: 'ABNORMAL', status: 403, error: 'ROLE_REQUIRED', name: 'Reject passenger admin flight list', method: 'GET', url: '{{baseUrl}}/api/v1/flights', token: 'passengerToken' }),
  request({ kind: 'NORMAL', status: 201, name: 'Create flight from dynamic catalog', method: 'POST', url: '{{baseUrl}}/api/v1/flights', token: 'adminToken', pre: requireVariables('createdAirlineId', 'createdPlaneId', 'createdDepartureAirportId', 'createdArrivalAirportId', 'flightNumber'), body: { flightNumber: '{{flightNumber}}', airlineId: '{{createdAirlineId}}', planeId: '{{createdPlaneId}}', departureAirportId: '{{createdDepartureAirportId}}', arrivalAirportId: '{{createdArrivalAirportId}}', departureTime: '{{dynamicDepartureTime}}', arrivalTime: '{{dynamicArrivalTime}}', basePriceEconomy: '1200000.00', basePriceBusiness: '3000000.00' }, tests: saveId('createdFlightId') }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject duplicate flight number', method: 'POST', url: '{{baseUrl}}/api/v1/flights', token: 'adminToken', pre: requireVariables('createdFlightId'), body: { flightNumber: '{{flightNumber}}', airlineId: '{{createdAirlineId}}', planeId: '{{createdPlaneId}}', departureAirportId: '{{createdDepartureAirportId}}', arrivalAirportId: '{{createdArrivalAirportId}}', departureTime: '{{dynamicDepartureTime}}', arrivalTime: '{{dynamicArrivalTime}}', basePriceEconomy: '1200000.00', basePriceBusiness: '3000000.00' } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject identical departure and arrival airports', method: 'POST', url: '{{baseUrl}}/api/v1/flights', token: 'adminToken', pre: requireVariables('createdAirlineId', 'createdPlaneId', 'createdDepartureAirportId', 'sameFlightNumber'), body: { flightNumber: '{{sameFlightNumber}}', airlineId: '{{createdAirlineId}}', planeId: '{{createdPlaneId}}', departureAirportId: '{{createdDepartureAirportId}}', arrivalAirportId: '{{createdDepartureAirportId}}', departureTime: '{{dynamicDepartureTime}}', arrivalTime: '{{dynamicArrivalTime}}', basePriceEconomy: '1200000.00', basePriceBusiness: '3000000.00' } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject arrival before departure', method: 'POST', url: '{{baseUrl}}/api/v1/flights', token: 'adminToken', pre: requireVariables('createdAirlineId', 'createdPlaneId', 'createdDepartureAirportId', 'createdArrivalAirportId', 'timeFlightNumber'), body: { flightNumber: '{{timeFlightNumber}}', airlineId: '{{createdAirlineId}}', planeId: '{{createdPlaneId}}', departureAirportId: '{{createdDepartureAirportId}}', arrivalAirportId: '{{createdArrivalAirportId}}', departureTime: '{{dynamicArrivalTime}}', arrivalTime: '{{dynamicDepartureTime}}', basePriceEconomy: '1200000.00', basePriceBusiness: '3000000.00' } }),
  request({ kind: 'BOUNDARY', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject negative flight price', method: 'POST', url: '{{baseUrl}}/api/v1/flights', token: 'adminToken', pre: requireVariables('createdAirlineId', 'createdPlaneId', 'createdDepartureAirportId', 'createdArrivalAirportId', 'priceFlightNumber'), body: { flightNumber: '{{priceFlightNumber}}', airlineId: '{{createdAirlineId}}', planeId: '{{createdPlaneId}}', departureAirportId: '{{createdDepartureAirportId}}', arrivalAirportId: '{{createdArrivalAirportId}}', departureTime: '{{dynamicDepartureTime}}', arrivalTime: '{{dynamicArrivalTime}}', basePriceEconomy: '-1.00', basePriceBusiness: '3000000.00' } }),
  request({ kind: 'NORMAL', status: 200, name: 'Update dynamic flight schedule and prices', method: 'PATCH', url: '{{baseUrl}}/api/v1/flights/{{createdFlightId}}', token: 'adminToken', pre: [
    ...requireVariables('createdFlightId'),
    'const departure = new Date(Date.now() + 11 * 86400000);',
    'const arrival = new Date(departure.getTime() + 2 * 3600000);',
    'pm.collectionVariables.set("updatedDepartureTime", departure.toISOString());',
    'pm.collectionVariables.set("updatedArrivalTime", arrival.toISOString());'
  ], body: { departureTime: '{{updatedDepartureTime}}', arrivalTime: '{{updatedArrivalTime}}', basePriceEconomy: '1250000.00', basePriceBusiness: '3200000.00' } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject negative price update', method: 'PATCH', url: '{{baseUrl}}/api/v1/flights/{{createdFlightId}}', token: 'adminToken', pre: requireVariables('createdFlightId'), body: { basePriceEconomy: '-1.00' } }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject update of departed flight', method: 'PATCH', url: '{{baseUrl}}/api/v1/flights/{{departedFlightId}}', token: 'adminToken', body: { basePriceEconomy: '1300000.00' } }),
  request({ kind: 'NORMAL', status: 200, name: 'Delay dynamic flight', method: 'PATCH', url: '{{baseUrl}}/api/v1/flights/{{createdFlightId}}/status', token: 'adminToken', pre: requireVariables('createdFlightId'), body: { status: 'DELAYED', reason: 'Automated weather scenario' } }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject transition from delayed back to scheduled', method: 'PATCH', url: '{{baseUrl}}/api/v1/flights/{{createdFlightId}}/status', token: 'adminToken', pre: requireVariables('createdFlightId'), body: { status: 'SCHEDULED', reason: 'Invalid reverse transition' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown flight status', method: 'PATCH', url: '{{baseUrl}}/api/v1/flights/{{createdFlightId}}/status', token: 'adminToken', pre: requireVariables('createdFlightId'), body: { status: 'UNKNOWN', reason: 'Invalid enum test' } })
]);

folder('07 - Dependency conflicts and cleanup', [
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject deleting plane referenced by active flight', method: 'DELETE', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}', token: 'adminToken', pre: requireVariables('createdPlaneId', 'createdFlightId') }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject deleting airline referenced by active resources', method: 'DELETE', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}', token: 'adminToken', pre: requireVariables('createdAirlineId', 'createdFlightId') }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject deleting airport referenced by active flight', method: 'DELETE', url: '{{baseUrl}}/api/v1/airports/{{createdDepartureAirportId}}', token: 'adminToken', pre: requireVariables('createdDepartureAirportId', 'createdFlightId') }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject deleting departed seed flight', method: 'DELETE', url: '{{baseUrl}}/api/v1/flights/{{departedFlightId}}', token: 'adminToken' }),
  request({ kind: 'NORMAL', status: 204, name: 'Delete dynamic flight', method: 'DELETE', url: '{{baseUrl}}/api/v1/flights/{{createdFlightId}}', token: 'adminToken', pre: requireVariables('createdFlightId') }),
  request({ kind: 'NORMAL', status: 204, name: 'Cleanup unexpectedly accepted invalid total plane', method: 'DELETE', url: '{{baseUrl}}/api/v1/planes/{{unexpectedPlaneTotalId}}', token: 'adminToken', pre: requireVariables('unexpectedPlaneTotalId') }),
  request({ kind: 'NORMAL', status: 204, name: 'Cleanup unexpectedly accepted duplicate-seat plane', method: 'DELETE', url: '{{baseUrl}}/api/v1/planes/{{unexpectedPlaneDuplicateId}}', token: 'adminToken', pre: requireVariables('unexpectedPlaneDuplicateId') }),
  request({ kind: 'NORMAL', status: 204, name: 'Cleanup unexpectedly accepted cabin-class plane', method: 'DELETE', url: '{{baseUrl}}/api/v1/planes/{{unexpectedPlaneClassId}}', token: 'adminToken', pre: requireVariables('unexpectedPlaneClassId') }),
  request({ kind: 'NORMAL', status: 204, name: 'Delete dynamic plane', method: 'DELETE', url: '{{baseUrl}}/api/v1/planes/{{createdPlaneId}}', token: 'adminToken', pre: requireVariables('createdPlaneId') }),
  request({ kind: 'NORMAL', status: 204, name: 'Delete dynamic airline', method: 'DELETE', url: '{{baseUrl}}/api/v1/airlines/{{createdAirlineId}}', token: 'adminToken', pre: requireVariables('createdAirlineId') }),
  request({ kind: 'NORMAL', status: 204, name: 'Cleanup unexpectedly accepted airline', method: 'DELETE', url: '{{baseUrl}}/api/v1/airlines/{{unexpectedAirlineId}}', token: 'adminToken', pre: requireVariables('unexpectedAirlineId') }),
  request({ kind: 'NORMAL', status: 204, name: 'Delete dynamic departure airport', method: 'DELETE', url: '{{baseUrl}}/api/v1/airports/{{createdDepartureAirportId}}', token: 'adminToken', pre: requireVariables('createdDepartureAirportId') }),
  request({ kind: 'NORMAL', status: 204, name: 'Delete dynamic arrival airport', method: 'DELETE', url: '{{baseUrl}}/api/v1/airports/{{createdArrivalAirportId}}', token: 'adminToken', pre: requireVariables('createdArrivalAirportId') }),
  request({ kind: 'NORMAL', status: 204, name: 'Cleanup unexpectedly accepted airport', method: 'DELETE', url: '{{baseUrl}}/api/v1/airports/{{unexpectedAirportId}}', token: 'adminToken', pre: requireVariables('unexpectedAirportId') })
]);

const collectionEvents = [
  event('prerequest', [
    'if (!pm.collectionVariables.get("flightSuiteStartedAt")) pm.collectionVariables.set("flightSuiteStartedAt", new Date().toISOString());'
  ]),
  event('test', [
    'const match = pm.info.requestName.match(/^\\[(NORMAL|BOUNDARY|ABNORMAL)\\]\\[(\\d{3})\\](?:\\[ERR:([A-Z0-9_]+)\\])?/);',
    'pm.test("Request name declares expected status", function () { pm.expect(match).to.not.eql(null); });',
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
    '        pm.expect(Number.isNaN(Date.parse(payload.timestamp))).to.eql(false);',
    '        pm.expect(payload.requestId).to.match(/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i);',
    '      });',
    '      if (expected >= 200 && expected < 300) {',
    '        pm.test("Success envelope is consistent", function () { pm.expect(payload.success).to.eql(true); pm.expect(payload.data).to.not.eql(null); pm.expect(payload.error).to.eql(null); });',
    '      } else {',
    '        pm.test("Error envelope is consistent", function () {',
    '          pm.expect(payload.success).to.eql(false); pm.expect(payload.data).to.eql(null); pm.expect(payload.error).to.be.an("object");',
    '          pm.expect(payload.error).to.have.all.keys("code", "details"); pm.expect(payload.error.details).to.be.an("array");',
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
    _postman_id: '7a61644e-bc7e-45ce-9b57-f11200000002',
    name: 'AERO_SOA Sprint 4 - Flight Catalog Isolated',
    description: 'Isolated contract tests for all 26 Flight Catalog endpoints. Health and Identity login bootstrap requests are excluded from the endpoint count. Run on freshly seeded data.',
    schema
  },
  event: collectionEvents,
  variable: [
    { key: 'flightSuiteStartedAt', value: '' },
    { key: 'flightRunUuid', value: '' },
    { key: 'departureIata', value: '' },
    { key: 'departureIcao', value: '' },
    { key: 'arrivalIata', value: '' },
    { key: 'arrivalIcao', value: '' },
    { key: 'airlineCode', value: '' },
    { key: 'injectedIata', value: '' },
    { key: 'injectedIcao', value: '' },
    { key: 'injectedAirlineCode', value: '' },
    { key: 'registrationCode', value: '' },
    { key: 'flightNumber', value: '' },
    { key: 'sameFlightNumber', value: '' },
    { key: 'timeFlightNumber', value: '' },
    { key: 'priceFlightNumber', value: '' },
    { key: 'dynamicDepartureTime', value: '' },
    { key: 'dynamicArrivalTime', value: '' },
    { key: 'updatedDepartureTime', value: '' },
    { key: 'updatedArrivalTime', value: '' },
    { key: 'seedSearchDate', value: '' },
    { key: 'lastSkippedPrerequisite', value: '' }
  ],
  item: folders
};

function flatten(nodes, output = []) {
  for (const node of nodes) node.item ? flatten(node.item, output) : output.push(node);
  return output;
}

function signature(item) {
  let route = item.request.url.replace('{{baseUrl}}', '').split('?')[0];
  route = route.replace(/\/api\/v1\/(airports|airlines|planes|flights)\/(?:\{\{[A-Za-z0-9_]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/$1/{id}');
  return `${item.request.method} ${route}`;
}

const allRequests = flatten(collection.item);
const businessRequests = allRequests.filter((item) => !['{{baseUrl}}/health', '{{baseUrl}}/api/v1/auth/login'].includes(item.request.url));
const signatures = new Set(businessRequests.map(signature));
if (signatures.size !== 26) throw new Error(`Expected 26 Flight endpoints, generated ${signatures.size}: ${[...signatures].join(', ')}`);

const isolatedRoot = path.join(root, 'L1_isolated');
fs.mkdirSync(isolatedRoot, { recursive: true });
fs.writeFileSync(path.join(isolatedRoot, '02_Flight_Catalog.postman_collection.json'), `${JSON.stringify(collection, null, 2)}\n`, 'utf8');
const environmentPath = path.join(root, 'AERO_SOA.postman_environment.json');
const environment = JSON.parse(fs.readFileSync(environmentPath, 'utf8'));
const flightRuntimeVariables = [
  'createdDepartureAirportId',
  'createdArrivalAirportId',
  'unexpectedAirportId',
  'unexpectedAirlineId',
  'unexpectedPlaneTotalId',
  'unexpectedPlaneDuplicateId',
  'unexpectedPlaneClassId'
];
const environmentKeys = new Set((environment.values || []).map((entry) => entry.key));
for (const key of flightRuntimeVariables) {
  if (!environmentKeys.has(key)) environment.values.push({ key, value: '', type: 'default', enabled: true });
}
fs.writeFileSync(environmentPath, `${JSON.stringify(environment, null, 2)}\n`, 'utf8');
console.log(`Generated Flight collection: ${allRequests.length} requests; ${signatures.size} business endpoints.`);
