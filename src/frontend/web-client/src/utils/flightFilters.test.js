import assert from 'node:assert/strict';
import test from 'node:test';

import { filterFlights, seatStateClass } from './flightFilters.js';

test('filters real flight data by airline, time and maximum price', () => {
  const flights = [
    { flightNumber: 'VN101', departureTime: '08:00', priceEconomy: 900000 },
    { flightNumber: 'VJ202', departureTime: '14:00', priceEconomy: 800000 },
  ];
  const result = filterFlights(flights, {
    airlines: ['VN'],
    departureTimeSlots: ['morning'],
    maxPrice: 1000000,
    cabinClass: 'ALL',
  });

  assert.deepEqual(result.map((flight) => flight.flightNumber), ['VN101']);
});

test('maps the seat states used by the actual seat component', () => {
  assert.equal(seatStateClass({ status: 'SOLD' }, false, false), 'is-occupied');
  assert.equal(seatStateClass({ status: 'LOCKED' }, false, false), 'is-locked');
  assert.equal(seatStateClass({ status: 'AVAILABLE' }, true, false), 'is-selected-active');
});
