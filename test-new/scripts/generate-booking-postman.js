const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const schema = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json';
const folders = [];

function event(listen, exec) {
  return { listen, script: { type: 'text/javascript', exec } };
}

function request({ kind, status, error, runtime = false, name, method, url, token, body, requires = [], pre = [], tests = [], description = '' }) {
  const required = [...new Set([...(token ? [token] : []), ...requires])];
  const prerequisite = required.length ? [
    `const requiredNames = ${JSON.stringify(required)};`,
    'const missingNames = requiredNames.filter((name) => !pm.environment.get(name) && !pm.collectionVariables.get(name));',
    'if (missingNames.length) {',
    '  const reason = `PREREQUISITE MISSING: ${missingNames.join(", ")}; this request is skipped and the collection will continue`;',
    '  console.error(reason);',
    '  pm.collectionVariables.set("lastSkippedPrerequisite", reason);',
    '  pm.execution.skipRequest();',
    '}'
  ] : [];
  const headers = [{ key: 'Accept', value: 'application/json', type: 'text' }];
  if (token) headers.push({ key: 'Authorization', value: `Bearer {{${token}}}`, type: 'text' });
  if (body !== undefined) headers.push({ key: 'Content-Type', value: 'application/json', type: 'text' });
  return {
    name: `[${kind}]${runtime ? '[RUNTIME]' : ''}[${status}]${error ? `[ERR:${error}]` : ''} ${name}`,
    ...((prerequisite.length || pre.length || tests.length) ? { event: [
      ...((prerequisite.length || pre.length) ? [event('prerequest', [...prerequisite, ...pre])] : []),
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

function tokenTests(tokenName, role, userIdName) {
  return [
    'if (pm.response.code === 200) {',
    '  const data = pm.response.json().data;',
    `  pm.environment.set("${tokenName}", data.accessToken);`,
    `  pm.environment.set("${userIdName}", data.userProfile.id);`,
    '  pm.environment.set("token", data.accessToken);',
    '  pm.test("Login returns the expected role and token pair", function () {',
    '    pm.expect(data.accessToken).to.be.a("string").and.not.empty;',
    '    pm.expect(data.refreshToken).to.be.a("string").and.not.empty;',
    `    pm.expect(data.userProfile.role).to.eql("${role}");`,
    '  });',
    '}'
  ];
}

function saveDataValue(variable, expression, statuses = [200, 201, 202]) {
  return [
    `if (${JSON.stringify(statuses)}.includes(pm.response.code)) {`,
    '  const data = pm.response.json().data;',
    `  const value = ${expression};`,
    `  if (value !== undefined && value !== null && value !== "") pm.environment.set("${variable}", value);`,
    '}'
  ];
}

const passenger = (suffix) => ({
  fullName: `Postman Passenger ${suffix}`,
  identityDocument: `{{identityDocument${suffix}}}`
});

folder('00 - Health check and run initialization', [
  request({
    kind: 'NORMAL', status: 200, name: 'Gateway health before Booking tests', method: 'GET', url: '{{baseUrl}}/health',
    pre: [
      'const runUuid = pm.variables.replaceIn("{{$guid}}");',
      'pm.collectionVariables.set("bookingRunUuid", runUuid);',
      'pm.collectionVariables.set("identityDocumentA", `ID-${runUuid}`);',
      'pm.collectionVariables.set("identityDocumentB", `ID-${pm.variables.replaceIn("{{$guid}}")}`);',
      'pm.collectionVariables.set("identityDocumentC", `ID-${pm.variables.replaceIn("{{$guid}}")}`);',
      'const volatileNames = ["adminToken","passengerToken","passenger2Token","gateToken","availableSeatA","availableSeatB","availableSeatC","availableSeatD","availableSeatE","multiSeatLockId","releaseSeatLockId","ownershipSeatLockId","bookingSeatLockId","createdBookingId","createdBookingTicketId","createdBookingPnr","initiateBookingId","unexpectedAdminLockId","unexpectedProtectedBookingId","issuedTicketQrCode","lockedTicketId"];',
      'volatileNames.forEach((name) => pm.environment.unset(name));'
    ],
    tests: ['if (pm.response.code === 200) pm.test("Gateway reports UP", () => pm.expect(pm.response.json().data).to.deep.eql({ status: "UP" }));']
  })
]);

folder('01 - Bootstrap authentication', [
  request({ kind: 'NORMAL', status: 200, name: 'Login admin and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('adminToken', 'ADMIN', 'adminUserId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Login passenger and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger1@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('passengerToken', 'PASSENGER', 'passengerUserId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Login second passenger and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'passenger2@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('passenger2Token', 'PASSENGER', 'passenger2UserId') }),
  request({ kind: 'NORMAL', status: 200, name: 'Login gate agent and save token', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'gateagent@aero.test', password: '{{seedPasswordPlaintext}}' }, tests: tokenTests('gateToken', 'GATE_AGENT', 'gateUserId') }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject wrong admin password', method: 'POST', url: '{{baseUrl}}/api/v1/auth/login', body: { email: 'admin@aero.test', password: 'WrongPassword!123' } })
]);

folder('02 - Seat map', [
  request({
    kind: 'NORMAL', status: 200, name: 'Get seat map and select available seats dynamically', method: 'GET',
    url: '{{baseUrl}}/api/v1/flights/{{e2eFlightId}}/seats?includeTemporaryLocks=true', requires: ['e2eFlightId'],
    tests: [
      'if (pm.response.code === 200) {',
      '  const data = pm.response.json().data;',
      '  const available = data.items.filter((seat) => seat.status === "AVAILABLE" && seat.cabinClass === "ECONOMY");',
      '  pm.test("Seat map belongs to the requested flight", () => pm.expect(data.flightId).to.eql(pm.environment.get("e2eFlightId")));',
      '  pm.test("At least five Economy seats are available", () => pm.expect(available.length).to.be.at.least(5));',
      '  ["A","B","C","D","E"].forEach((suffix, index) => { if (available[index]) pm.environment.set(`availableSeat${suffix}`, available[index].seatNumber); });',
      '}'
    ]
  }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Filter seat map by cabin class and hide temporary locks', method: 'GET', url: '{{baseUrl}}/api/v1/flights/{{e2eFlightId}}/seats?cabinClass=BUSINESS&includeTemporaryLocks=false', requires: ['e2eFlightId'], tests: ['if (pm.response.code === 200) pm.test("Only visible Business seats are returned", () => pm.response.json().data.items.forEach((s) => { pm.expect(s.cabinClass).to.eql("BUSINESS"); pm.expect(s.temporarilyLocked).to.eql(false); }));'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed flight UUID in seat map', method: 'GET', url: '{{baseUrl}}/api/v1/flights/not-a-uuid/seats' }),
  request({ kind: 'BOUNDARY', status: 200, name: 'Return empty seat map for unknown flight UUID', method: 'GET', url: '{{baseUrl}}/api/v1/flights/ffffffff-ffff-4fff-8fff-ffffffffffff/seats', tests: ['if (pm.response.code === 200) pm.test("Unknown flight has no seats", () => pm.expect(pm.response.json().data.items).to.eql([]));'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown cabin class', method: 'GET', url: '{{baseUrl}}/api/v1/flights/{{e2eFlightId}}/seats?cabinClass=PREMIUM', requires: ['e2eFlightId'] })
]);

folder('03 - Seat locks and release', [
  request({ kind: 'NORMAL', status: 201, name: 'Lock multiple available seats atomically', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', token: 'passengerToken', requires: ['e2eFlightId', 'availableSeatA', 'availableSeatB'], pre: ['pm.collectionVariables.set("multiLockSessionId", pm.variables.replaceIn("{{$guid}}"));'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatA}}', '{{availableSeatB}}'], sessionId: '{{multiLockSessionId}}' }, tests: [
    ...saveDataValue('multiSeatLockId', 'data.lockId', [201]),
    'if (pm.response.code === 201) pm.test("Lock response contains both seats and a future expiry", () => { const d=pm.response.json().data; pm.expect(d.seatNumbers).to.have.members([pm.environment.get("availableSeatA"), pm.environment.get("availableSeatB")]); pm.expect(Date.parse(d.expiresAt)).to.be.above(Date.now()); });'
  ] }),
  request({ kind: 'ABNORMAL', status: 409, error: 'SEAT_ALREADY_LOCKED', name: 'Reject lock conflict on an already locked seat', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', token: 'passenger2Token', requires: ['e2eFlightId', 'availableSeatA'], pre: ['pm.collectionVariables.set("conflictSessionId", pm.variables.replaceIn("{{$guid}}"));'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatA}}'], sessionId: '{{conflictSessionId}}' } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject empty seat number list', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', token: 'passengerToken', requires: ['e2eFlightId'], pre: ['pm.collectionVariables.set("emptyLockSessionId", pm.variables.replaceIn("{{$guid}}"));'], body: { flightId: '{{e2eFlightId}}', seatNumbers: [], sessionId: '{{emptyLockSessionId}}' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject duplicate seat numbers in one lock request', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', token: 'passengerToken', requires: ['e2eFlightId', 'availableSeatC'], pre: ['pm.collectionVariables.set("duplicateLockSessionId", pm.variables.replaceIn("{{$guid}}"));'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatC}}', '{{availableSeatC}}'], sessionId: '{{duplicateLockSessionId}}' } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject lock without flight ID', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', token: 'passengerToken', pre: ['pm.collectionVariables.set("missingFlightSessionId", pm.variables.replaceIn("{{$guid}}"));'], body: { seatNumbers: ['12A'], sessionId: '{{missingFlightSessionId}}' } }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject seat lock without bearer token', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', requires: ['e2eFlightId', 'availableSeatC'], pre: ['pm.collectionVariables.set("anonymousLockSessionId", pm.variables.replaceIn("{{$guid}}"));'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatC}}'], sessionId: '{{anonymousLockSessionId}}' } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject Admin creating a Passenger seat lock', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', token: 'adminToken', requires: ['e2eFlightId', 'availableSeatC'], pre: ['pm.collectionVariables.set("adminLockSessionId", pm.variables.replaceIn("{{$guid}}"));'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatC}}'], sessionId: '{{adminLockSessionId}}' }, tests: saveDataValue('unexpectedAdminLockId', 'data.lockId', [201]) }),
  request({ kind: 'NORMAL', status: 204, name: 'Release an owned seat lock', method: 'DELETE', url: '{{baseUrl}}/api/v1/seats/locks/{{multiSeatLockId}}', token: 'passengerToken', requires: ['multiSeatLockId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject releasing an unknown lock', method: 'DELETE', url: '{{baseUrl}}/api/v1/seats/locks/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'passengerToken' }),
  request({ kind: 'NORMAL', status: 201, name: 'Create a lock used for ownership validation', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', token: 'passengerToken', requires: ['e2eFlightId', 'availableSeatD'], pre: ['pm.collectionVariables.set("ownershipSessionId", pm.variables.replaceIn("{{$guid}}"));'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatD}}'], sessionId: '{{ownershipSessionId}}' }, tests: saveDataValue('ownershipSeatLockId', 'data.lockId', [201]) }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Hide another passenger seat lock on release', method: 'DELETE', url: '{{baseUrl}}/api/v1/seats/locks/{{ownershipSeatLockId}}', token: 'passenger2Token', requires: ['ownershipSeatLockId'] }),
  request({ kind: 'NORMAL', status: 204, name: 'Owner cleans up ownership-test lock', method: 'DELETE', url: '{{baseUrl}}/api/v1/seats/locks/{{ownershipSeatLockId}}', token: 'passengerToken', requires: ['ownershipSeatLockId'] }),
  request({ kind: 'NORMAL', status: 204, name: 'Clean up lock unexpectedly accepted for Admin', method: 'DELETE', url: '{{baseUrl}}/api/v1/seats/locks/{{unexpectedAdminLockId}}', token: 'adminToken', requires: ['unexpectedAdminLockId'] })
]);

folder('04 - Booking creation', [
  request({ kind: 'NORMAL', status: 201, name: 'Lock a dynamically selected seat for booking', method: 'POST', url: '{{baseUrl}}/api/v1/seats/locks', token: 'passengerToken', requires: ['e2eFlightId', 'availableSeatE'], pre: ['pm.collectionVariables.set("bookingSessionId", pm.variables.replaceIn("{{$guid}}"));'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatE}}'], sessionId: '{{bookingSessionId}}' }, tests: saveDataValue('bookingSeatLockId', 'data.lockId', [201]) }),
  request({ kind: 'NORMAL', status: 201, name: 'Create booking with an existing seat lock', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', token: 'passengerToken', requires: ['e2eFlightId', 'bookingSeatLockId', 'identityDocumentA'], body: { flightId: '{{e2eFlightId}}', seatLockId: '{{bookingSeatLockId}}', passengers: [passenger('A')], voucherCode: null }, tests: [
    ...saveDataValue('createdBookingId', 'data.id || data.bookingId', [201]),
    ...saveDataValue('createdBookingTicketId', 'data.tickets && data.tickets[0] && data.tickets[0].id', [201]),
    ...saveDataValue('createdBookingPnr', 'data.tickets && data.tickets[0] && data.tickets[0].pnrCode', [201]),
    'if (pm.response.code === 201) pm.test("Server owns booking price, user and status", () => { const d=pm.response.json().data; pm.expect(d.userId).to.eql(pm.environment.get("passengerUserId")); pm.expect(d.status).to.eql("PENDING_PAYMENT"); pm.expect(Number(d.totalAmount)).to.be.above(0); });'
  ] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject another passenger reusing a seat lock', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', token: 'passenger2Token', requires: ['e2eFlightId', 'bookingSeatLockId', 'identityDocumentB'], body: { flightId: '{{e2eFlightId}}', seatLockId: '{{bookingSeatLockId}}', passengers: [passenger('B')], voucherCode: null }, tests: saveDataValue('unexpectedOwnershipBookingId', 'data.id || data.bookingId', [201]) }),
  request({ kind: 'ABNORMAL', status: 409, error: 'SEAT_ALREADY_LOCKED', name: 'Reject expired or invalid seat lock', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', token: 'passengerToken', requires: ['e2eFlightId', 'identityDocumentB'], body: { flightId: '{{e2eFlightId}}', seatLockId: 'ffffffff-ffff-4fff-8fff-ffffffffffff', passengers: [passenger('B')], voucherCode: null } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject booking without passengers', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', token: 'passengerToken', requires: ['e2eFlightId', 'bookingSeatLockId'], body: { flightId: '{{e2eFlightId}}', seatLockId: '{{bookingSeatLockId}}', passengers: [], voucherCode: null } }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject server-managed booking fields from client', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', token: 'passengerToken', requires: ['e2eFlightId', 'bookingSeatLockId', 'identityDocumentC'], body: { flightId: '{{e2eFlightId}}', seatLockId: '{{bookingSeatLockId}}', passengers: [passenger('C')], voucherCode: null, userId: '{{passenger2UserId}}', status: 'CONFIRMED', price: '1.00', totalAmount: '1.00' }, tests: saveDataValue('unexpectedProtectedBookingId', 'data.id || data.bookingId', [201]) }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject booking create without bearer token', method: 'POST', url: '{{baseUrl}}/api/v1/bookings', requires: ['e2eFlightId', 'bookingSeatLockId', 'identityDocumentA'], body: { flightId: '{{e2eFlightId}}', seatLockId: '{{bookingSeatLockId}}', passengers: [passenger('A')], voucherCode: null } }),
  request({ kind: 'NORMAL', runtime: true, status: 201, name: 'Initiate booking with dynamically selected seat', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/initiate', token: 'passengerToken', requires: ['e2eFlightId', 'availableSeatA', 'identityDocumentB'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatA}}'], passengers: [passenger('B')], paymentMethod: 'VNPAY', voucherCode: null }, tests: [
    ...saveDataValue('initiateBookingId', 'data.bookingId || data.id', [201]),
    ...saveDataValue('initiateLockId', 'data.lockId || data.seatLockId', [201])
  ] }),
  request({ kind: 'ABNORMAL', runtime: true, status: 409, error: 'SEAT_ALREADY_LOCKED', name: 'Reject concurrent initiate on the same seat', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/initiate', token: 'passenger2Token', requires: ['e2eFlightId', 'availableSeatA', 'identityDocumentC'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatA}}'], passengers: [passenger('C')], paymentMethod: 'VNPAY', voucherCode: null } }),
  request({ kind: 'BOUNDARY', runtime: true, status: 400, error: 'VALIDATION_ERROR', name: 'Reject initiate when passenger and seat counts differ', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/initiate', token: 'passengerToken', requires: ['e2eFlightId', 'availableSeatB', 'availableSeatC', 'identityDocumentA'], body: { flightId: '{{e2eFlightId}}', seatNumbers: ['{{availableSeatB}}', '{{availableSeatC}}'], passengers: [passenger('A')], paymentMethod: 'VNPAY', voucherCode: null } }),
  request({ kind: 'ABNORMAL', runtime: true, status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject initiate for departed flight', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/initiate', token: 'passengerToken', requires: ['departedFlightId', 'identityDocumentA'], body: { flightId: '{{departedFlightId}}', seatNumbers: ['1A'], passengers: [passenger('A')], paymentMethod: 'VNPAY', voucherCode: null } })
]);

folder('05 - Booking query, status, payment and cancel', [
  request({ kind: 'NORMAL', status: 200, name: 'List bookings owned by passenger', method: 'GET', url: '{{baseUrl}}/api/v1/bookings?page=1&pageSize=20', token: 'passengerToken', tests: ['if (pm.response.code === 200) pm.test("Passenger list contains only owned bookings", () => pm.response.json().data.items.forEach((b) => pm.expect(b.userId).to.eql(pm.environment.get("passengerUserId"))));'] }),
  request({ kind: 'BOUNDARY', status: 200, name: 'List bookings at maximum page size', method: 'GET', url: '{{baseUrl}}/api/v1/bookings?page=1&pageSize=100&status=PENDING_PAYMENT', token: 'passengerToken' }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject booking page zero', method: 'GET', url: '{{baseUrl}}/api/v1/bookings?page=0&pageSize=20', token: 'passengerToken' }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject unknown booking status filter', method: 'GET', url: '{{baseUrl}}/api/v1/bookings?status=UNKNOWN', token: 'passengerToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin lists bookings filtered by passenger', method: 'GET', url: '{{baseUrl}}/api/v1/bookings?page=1&pageSize=20&userId={{passengerUserId}}', token: 'adminToken', requires: ['passengerUserId'], tests: ['if (pm.response.code === 200) pm.test("Admin filter returns requested passenger only", () => pm.response.json().data.items.forEach((b) => pm.expect(b.userId).to.eql(pm.environment.get("passengerUserId"))));'] }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject booking list without token', method: 'GET', url: '{{baseUrl}}/api/v1/bookings' }),
  request({ kind: 'NORMAL', status: 200, name: 'Get dynamically created booking as owner', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}', token: 'passengerToken', requires: ['createdBookingId'], tests: ['if (pm.response.code === 200) pm.test("Correct booking is returned", () => pm.expect(pm.response.json().data.id || pm.response.json().data.bookingId).to.eql(pm.environment.get("createdBookingId")));'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin gets passenger booking', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{bookingId}}', token: 'adminToken', requires: ['bookingId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Hide booking from another passenger', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}', token: 'passenger2Token', requires: ['createdBookingId'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed booking UUID', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/not-a-uuid', token: 'passengerToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Get booking Saga status', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}/status', token: 'passengerToken', requires: ['createdBookingId'], tests: ['if (pm.response.code === 200) pm.test("Status response identifies booking and Saga", () => { const d=pm.response.json().data; pm.expect(d.bookingId).to.eql(pm.environment.get("createdBookingId")); pm.expect(d.sagaId).to.match(/^[0-9a-f-]{36}$/i); });'] }),
  request({ kind: 'NORMAL', runtime: true, status: 200, name: 'Get payment for seeded booking that has payment fixture', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{bookingId}}/payment', token: 'passengerToken', requires: ['bookingId', 'paymentId'], tests: ['if (pm.response.code === 200) pm.test("Booking payment matches fixture", () => { const d=pm.response.json().data; pm.expect(d.bookingId).to.eql(pm.environment.get("bookingId")); pm.expect(d.paymentId).to.eql(pm.environment.get("paymentId")); });'] }),
  request({ kind: 'ABNORMAL', runtime: true, status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Return not found when new booking has no payment', method: 'GET', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}/payment', token: 'passengerToken', requires: ['createdBookingId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject cancellation by another passenger', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}/cancel', token: 'passenger2Token', requires: ['createdBookingId'], body: { reason: 'Unauthorized cancellation attempt' } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject blank cancellation reason', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}/cancel', token: 'passengerToken', requires: ['createdBookingId'], body: { reason: ' ' } }),
  request({ kind: 'NORMAL', status: 202, name: 'Cancel dynamically created booking', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}/cancel', token: 'passengerToken', requires: ['createdBookingId'], body: { reason: 'Passenger requested cancellation' }, tests: ['if (pm.response.code === 202) pm.test("Cancellation starts compensation", () => { const d=pm.response.json().data; pm.expect(d.bookingId).to.eql(pm.environment.get("createdBookingId")); pm.expect(d.compensationStarted).to.eql(true); pm.expect(d.operationStatus).to.eql("COMPENSATING"); });'] }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject cancelling booking twice', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/{{createdBookingId}}/cancel', token: 'passengerToken', requires: ['createdBookingId'], body: { reason: 'Repeated cancellation' } })
]);

folder('06 - Ticket access and verification', [
  request({ kind: 'NORMAL', status: 200, name: 'List passenger tickets', method: 'GET', url: '{{baseUrl}}/api/v1/tickets?page=1&pageSize=20', token: 'passengerToken', tests: ['if (pm.response.code === 200) pm.test("Ticket list is paginated", () => { const d=pm.response.json().data; pm.expect(d.items).to.be.an("array"); pm.expect(d.page).to.eql(1); });'] }),
  request({ kind: 'BOUNDARY', status: 200, name: 'List tickets at maximum page size with filters', method: 'GET', url: '{{baseUrl}}/api/v1/tickets?page=1&pageSize=100&status=ISSUED&flightId={{flightId}}', token: 'passengerToken', requires: ['flightId'] }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject ticket page size above maximum', method: 'GET', url: '{{baseUrl}}/api/v1/tickets?page=1&pageSize=101', token: 'passengerToken' }),
  request({ kind: 'ABNORMAL', status: 401, error: 'AUTHENTICATION_REQUIRED', name: 'Reject ticket list without token', method: 'GET', url: '{{baseUrl}}/api/v1/tickets' }),
  request({ kind: 'NORMAL', status: 200, name: 'Get owned issued ticket and save QR', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}', token: 'passengerToken', requires: ['ticketId'], tests: [
    ...saveDataValue('issuedTicketQrCode', 'data.qrCode', [200]),
    ...saveDataValue('issuedTicketPnr', 'data.pnrCode', [200]),
    'if (pm.response.code === 200) pm.test("Issued ticket does not reveal identity document", () => { const d=pm.response.json().data; pm.expect(d).to.not.have.property("passengerIdentityDocument"); pm.expect(d.qrCode).to.be.a("string").and.not.empty; });'
  ] }),
  request({ kind: 'NORMAL', status: 200, name: 'Gate agent gets ticket detail', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}', token: 'gateToken', requires: ['ticketId'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin gets ticket detail', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}', token: 'adminToken', requires: ['ticketId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Hide ticket from another passenger', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}', token: 'passenger2Token', requires: ['ticketId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Get unknown ticket', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/ffffffff-ffff-4fff-8fff-ffffffffffff', token: 'gateToken' }),
  request({ kind: 'ABNORMAL', status: 400, error: 'VALIDATION_ERROR', name: 'Reject malformed ticket UUID', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/not-a-uuid', token: 'gateToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Gate agent finds ticket by PNR', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/pnr/{{seedPnrCode}}', token: 'gateToken', requires: ['seedPnrCode'], tests: ['if (pm.response.code === 200) pm.test("PNR response excludes sensitive data", () => { const d=pm.response.json().data; pm.expect(d.pnrCode).to.eql(pm.environment.get("seedPnrCode")); pm.expect(JSON.stringify(d)).to.not.include("identityDocument"); });'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Admin finds ticket by PNR', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/pnr/{{seedPnrCode}}', token: 'adminToken', requires: ['seedPnrCode'] }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject Passenger PNR lookup', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/pnr/{{seedPnrCode}}', token: 'passengerToken', requires: ['seedPnrCode'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject unknown PNR', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/pnr/UNKNOWN999', token: 'gateToken' }),
  request({ kind: 'NORMAL', status: 200, name: 'Gate agent verifies issued ticket QR', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/verify', token: 'gateToken', requires: ['seedPnrCode', 'issuedTicketQrCode', 'flightId'], body: { pnrCode: '{{seedPnrCode}}', qrCode: '{{issuedTicketQrCode}}', flightId: '{{flightId}}' }, tests: ['if (pm.response.code === 200) pm.test("Ticket verification succeeds", () => { const d=pm.response.json().data; pm.expect(d.valid).to.eql(true); pm.expect(d.ticketStatus).to.eql("ISSUED"); });'] }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject invalid ticket QR', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/verify', token: 'gateToken', requires: ['seedPnrCode', 'flightId'], body: { pnrCode: '{{seedPnrCode}}', qrCode: 'tampered-qr-payload', flightId: '{{flightId}}' } }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject ticket verification for wrong flight', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/verify', token: 'gateToken', requires: ['seedPnrCode', 'issuedTicketQrCode'], body: { pnrCode: '{{seedPnrCode}}', qrCode: '{{issuedTicketQrCode}}', flightId: 'ffffffff-ffff-4fff-8fff-ffffffffffff' } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject verify request missing QR', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/verify', token: 'gateToken', requires: ['seedPnrCode', 'flightId'], body: { pnrCode: '{{seedPnrCode}}', flightId: '{{flightId}}' } }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject Passenger ticket verification', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/verify', token: 'passengerToken', requires: ['seedPnrCode', 'issuedTicketQrCode', 'flightId'], body: { pnrCode: '{{seedPnrCode}}', qrCode: '{{issuedTicketQrCode}}', flightId: '{{flightId}}' } })
]);

folder('07 - Ticket upgrade and use', [
  request({ kind: 'NORMAL', status: 200, name: 'Resolve locked ticket fixture by PNR', method: 'GET', url: '{{baseUrl}}/api/v1/tickets/pnr/{{seedLockedPnrCode}}', token: 'gateToken', requires: ['seedLockedPnrCode'], tests: saveDataValue('lockedTicketId', 'data.ticketId', [200]) }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject Passenger upgrading ticket', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}/upgrade', token: 'passengerToken', requires: ['ticketId'], body: { targetCabinClass: 'BUSINESS', reason: 'LOYALTY_BENEFIT', paymentReference: null } }),
  request({ kind: 'BOUNDARY', status: 400, error: 'VALIDATION_ERROR', name: 'Reject upgrade to unsupported Economy cabin', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}/upgrade', token: 'gateToken', requires: ['ticketId'], body: { targetCabinClass: 'ECONOMY', reason: 'LOYALTY_BENEFIT', paymentReference: null } }),
  request({ kind: 'ABNORMAL', status: 409, error: 'INVALID_STATUS_TRANSITION', name: 'Reject upgrading non-issued locked ticket', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/{{lockedTicketId}}/upgrade', token: 'gateToken', requires: ['lockedTicketId'], body: { targetCabinClass: 'BUSINESS', reason: 'LOYALTY_BENEFIT', paymentReference: null } }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject upgrading unknown ticket', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/ffffffff-ffff-4fff-8fff-ffffffffffff/upgrade', token: 'gateToken', body: { targetCabinClass: 'BUSINESS', reason: 'LOYALTY_BENEFIT', paymentReference: null } }),
  request({ kind: 'NORMAL', status: 200, name: 'Gate agent upgrades issued Economy ticket', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}/upgrade', token: 'gateToken', requires: ['ticketId'], body: { targetCabinClass: 'BUSINESS', reason: 'LOYALTY_BENEFIT', paymentReference: null }, tests: ['if (pm.response.code === 200) pm.test("Upgrade assigns Business cabin", () => { const d=pm.response.json().data; pm.expect(d.ticketId).to.eql(pm.environment.get("ticketId")); pm.expect(d.cabinClass).to.eql("BUSINESS"); pm.expect(d.seatNumber).to.not.eql(d.oldSeatNumber); });'] }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject upgrade after flight departure when fixture exists', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/{{departedTicketId}}/upgrade', token: 'gateToken', requires: ['departedTicketId'], body: { targetCabinClass: 'BUSINESS', reason: 'OPERATIONAL_UPGRADE', paymentReference: null }, description: 'Optional fixture: set departedTicketId to an ISSUED Economy ticket on a DEPARTED flight. Missing fixture is skipped without stopping the run.' }),
  request({ kind: 'ABNORMAL', status: 422, error: 'BUSINESS_RULE_VIOLATION', name: 'Reject upgrade when no Business seat fixture exists', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/{{fullBusinessFlightTicketId}}/upgrade', token: 'gateToken', requires: ['fullBusinessFlightTicketId'], body: { targetCabinClass: 'BUSINESS', reason: 'OPERATIONAL_UPGRADE', paymentReference: null }, description: 'Optional fixture: set fullBusinessFlightTicketId to an eligible ticket whose flight has no available Business seat.' }),
  request({ kind: 'ABNORMAL', status: 403, error: 'FORBIDDEN', name: 'Reject Passenger marking ticket used', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}/use', token: 'passengerToken', requires: ['ticketId'] }),
  request({ kind: 'NORMAL', status: 200, name: 'Gate agent marks issued ticket used', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}/use', token: 'gateToken', requires: ['ticketId'], tests: ['if (pm.response.code === 200) pm.test("Ticket is marked used once", () => { const d=pm.response.json().data; pm.expect(d.status).to.eql("USED"); pm.expect(Number.isNaN(Date.parse(d.usedAt))).to.eql(false); });'] }),
  request({ kind: 'ABNORMAL', status: 409, error: 'RESOURCE_CONFLICT', name: 'Reject using ticket twice', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/{{ticketId}}/use', token: 'gateToken', requires: ['ticketId'] }),
  request({ kind: 'ABNORMAL', status: 404, error: 'RESOURCE_NOT_FOUND', name: 'Reject using unknown ticket', method: 'POST', url: '{{baseUrl}}/api/v1/tickets/ffffffff-ffff-4fff-8fff-ffffffffffff/use', token: 'gateToken' })
]);

folder('08 - Best-effort cleanup', [
  request({ kind: 'NORMAL', status: 202, name: 'Cancel booking unexpectedly accepted with protected fields', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/{{unexpectedProtectedBookingId}}/cancel', token: 'passengerToken', requires: ['unexpectedProtectedBookingId'], body: { reason: 'Automated cleanup' } }),
  request({ kind: 'NORMAL', status: 202, name: 'Second passenger cancels unexpectedly accepted ownership booking', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/{{unexpectedOwnershipBookingId}}/cancel', token: 'passenger2Token', requires: ['unexpectedOwnershipBookingId'], body: { reason: 'Automated cleanup' } }),
  request({ kind: 'NORMAL', status: 202, name: 'Cancel initiated booking', method: 'POST', url: '{{baseUrl}}/api/v1/bookings/{{initiateBookingId}}/cancel', token: 'passengerToken', requires: ['initiateBookingId'], body: { reason: 'Automated cleanup after initiate tests' } })
]);

const collectionEvents = [
  event('prerequest', ['if (!pm.collectionVariables.get("bookingSuiteStartedAt")) pm.collectionVariables.set("bookingSuiteStartedAt", new Date().toISOString());']),
  event('test', [
    'const match = pm.info.requestName.match(/^\\[(NORMAL|BOUNDARY|ABNORMAL)\\](?:\\[RUNTIME\\])?\\[(\\d{3})\\](?:\\[ERR:([A-Z0-9_]+)\\])?/);',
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
    _postman_id: '7a61644e-bc7e-45ce-9b57-f11200000003',
    name: 'AERO_SOA Sprint 4 - Booking Seat Ticket Isolated',
    description: 'Isolated contract tests for all 16 Booking, Seat and Ticket runtime endpoints. Health and Identity bootstrap logins are excluded from the endpoint count. Reset/reseed databases before a full run because ticket upgrade/use and booking cancellation mutate fixtures.',
    schema
  },
  event: collectionEvents,
  variable: [
    { key: 'bookingSuiteStartedAt', value: '' },
    { key: 'bookingRunUuid', value: '' },
    { key: 'identityDocumentA', value: '' },
    { key: 'identityDocumentB', value: '' },
    { key: 'identityDocumentC', value: '' },
    { key: 'multiLockSessionId', value: '' },
    { key: 'conflictSessionId', value: '' },
    { key: 'emptyLockSessionId', value: '' },
    { key: 'duplicateLockSessionId', value: '' },
    { key: 'missingFlightSessionId', value: '' },
    { key: 'anonymousLockSessionId', value: '' },
    { key: 'adminLockSessionId', value: '' },
    { key: 'ownershipSessionId', value: '' },
    { key: 'bookingSessionId', value: '' },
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
  route = route.replace(/\/api\/v1\/flights\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)\/seats$/i, '/api/v1/flights/{flightId}/seats');
  route = route.replace(/\/api\/v1\/seats\/locks\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36})$/i, '/api/v1/seats/locks/{lockId}');
  route = route.replace(/\/api\/v1\/bookings\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/bookings/{bookingId}');
  route = route.replace(/\/api\/v1\/tickets\/pnr\/(?:\{\{[^}]+\}\}|[^/]+)$/i, '/api/v1/tickets/pnr/{pnrCode}');
  route = route.replace(/\/api\/v1\/tickets\/(?:\{\{[^}]+\}\}|[0-9a-f-]{36}|not-a-uuid)(?=\/|$)/i, '/api/v1/tickets/{ticketId}');
  return `${item.request.method} ${route}`;
}

const allRequests = flatten(collection.item);
const businessRequests = allRequests.filter((item) => !['{{baseUrl}}/health', '{{baseUrl}}/api/v1/auth/login'].includes(item.request.url));
const signatures = new Set(businessRequests.map(signature));
if (signatures.size !== 16) throw new Error(`Expected 16 Booking endpoints, generated ${signatures.size}: ${[...signatures].join(', ')}`);

const isolatedRoot = path.join(root, 'L1_isolated');
fs.mkdirSync(isolatedRoot, { recursive: true });
fs.writeFileSync(path.join(isolatedRoot, '03_Booking_Seat_Ticket.postman_collection.json'), `${JSON.stringify(collection, null, 2)}\n`, 'utf8');

const environmentPath = path.join(root, 'AERO_SOA.postman_environment.json');
const environment = JSON.parse(fs.readFileSync(environmentPath, 'utf8'));
const variables = {
  seedPnrCode: 'VN123PAX1',
  seedLockedPnrCode: 'KMLC31',
  lockedTicketId: '',
  issuedTicketQrCode: '',
  issuedTicketPnr: '',
  availableSeatA: '',
  availableSeatB: '',
  availableSeatC: '',
  availableSeatD: '',
  availableSeatE: '',
  multiSeatLockId: '',
  ownershipSeatLockId: '',
  bookingSeatLockId: '',
  createdBookingId: '',
  createdBookingTicketId: '',
  createdBookingPnr: '',
  initiateBookingId: '',
  initiateLockId: '',
  unexpectedAdminLockId: '',
  unexpectedOwnershipBookingId: '',
  unexpectedProtectedBookingId: '',
  departedTicketId: '',
  fullBusinessFlightTicketId: ''
};
const byKey = new Map((environment.values || []).map((entry) => [entry.key, entry]));
for (const [key, value] of Object.entries(variables)) {
  if (byKey.has(key)) byKey.get(key).value = value;
  else environment.values.push({ key, value, type: 'default', enabled: true });
}
fs.writeFileSync(environmentPath, `${JSON.stringify(environment, null, 2)}\n`, 'utf8');
console.log(`Generated Booking collection: ${allRequests.length} requests; ${signatures.size} business endpoints.`);
