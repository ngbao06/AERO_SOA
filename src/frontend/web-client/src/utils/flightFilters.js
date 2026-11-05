export function filterFlights(flights, filters) {
  return flights.filter((flight) => {
    const code = (flight.airline?.code || flight.airlineCode || flight.flightNumber?.slice(0, 2) || '').toUpperCase();
    if (!filters.airlines?.includes(code)) return false;

    const time = flight.departure?.time || flight.departureTime;
    if (!time) return false;
    const hour = Number.parseInt((time.includes('T') ? time.split('T')[1] : time).slice(0, 2), 10);
    const matchesTime = filters.departureTimeSlots?.some((slot) => (
      (slot === 'early' && hour < 6)
      || (slot === 'morning' && hour >= 6 && hour < 12)
      || (slot === 'afternoon' && hour >= 12 && hour < 18)
      || (slot === 'evening' && hour >= 18 && hour < 24)
    ));
    if (!matchesTime) return false;

    const price = flight.prices?.economy ?? flight.priceEconomy ?? flight.economyPrice;
    if (price == null || (filters.maxPrice && price > filters.maxPrice)) return false;
    return filters.cabinClass !== 'BUSINESS' || (flight.prices?.business != null || flight.businessPrice != null);
  });
}

export function seatStateClass(seat, selectedByActive, selectedByOther) {
  if (seat.status === 'SOLD') return 'is-occupied';
  if (seat.temporarilyLocked || seat.status === 'LOCKED') return 'is-locked';
  if (selectedByActive) return 'is-selected-active';
  if (selectedByOther) return 'is-selected-other-pax';
  return '';
}
