import { flightApi } from '../../api/flightApi';
import { useSearchStore } from '../../stores/useSearchStore';

let cachedAirports = null;
let pendingPromise = null;

/**
 * Resolve default HAN / SGN airports in useSearchStore from fetched real airports
 * when fromAirport or toAirport is currently null.
 */
export function resolveDefaultAirports(airports) {
  if (!Array.isArray(airports) || airports.length === 0) return;

  const state = useSearchStore.getState();
  if (!state.fromAirport) {
    const han =
      airports.find((a) => a.iataCode?.toUpperCase() === 'HAN') ||
      airports[0];
    if (han) {
      state.setFromAirport(han);
    }
  }

  const latestFrom = useSearchStore.getState().fromAirport;
  if (!state.toAirport) {
    const sgn =
      airports.find(
        (a) =>
          a.iataCode?.toUpperCase() === 'SGN' &&
          a.iataCode !== latestFrom?.iataCode
      ) ||
      airports.find((a) => a.iataCode !== latestFrom?.iataCode) ||
      airports[0];
    if (sgn) {
      state.setToAirport(sgn);
    }
  }
}

/**
 * Load active airports from Gateway API with in-flight deduplication.
 * Never returns hardcoded fallback data; rejects on network/API failure.
 */
export async function loadAirports({ force = false } = {}) {
  if (!force && Array.isArray(cachedAirports)) {
    resolveDefaultAirports(cachedAirports);
    return cachedAirports;
  }

  if (!force && pendingPromise) {
    return pendingPromise;
  }

  pendingPromise = flightApi
    .getAirports()
    .then((data) => {
      const list = Array.isArray(data) ? data : data?.items || [];
      cachedAirports = list;
      resolveDefaultAirports(list);
      return list;
    })
    .finally(() => {
      pendingPromise = null;
    });

  return pendingPromise;
}
