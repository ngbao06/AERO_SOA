import axiosClient from './axiosClient';

export const catalogApi = {
  // ===================== AIRPORTS =====================
  // GET /api/v1/airports
  getAirports: async (params = {}) => {
    return axiosClient.get('/airports', { params });
  },

  // GET /api/v1/airports/{airportId}
  getAirport: async (airportId) => {
    return axiosClient.get(`/airports/${airportId}`);
  },

  // POST /api/v1/airports
  createAirport: async (data) => {
    return axiosClient.post('/airports', data);
  },

  // PATCH /api/v1/airports/{airportId}
  updateAirport: async (airportId, data) => {
    return axiosClient.patch(`/airports/${airportId}`, data);
  },

  // PATCH /api/v1/airports/{airportId}/status
  updateAirportStatus: async (airportId, status, reason = '') => {
    return axiosClient.patch(`/airports/${airportId}/status`, { status, reason });
  },

  // DELETE /api/v1/airports/{airportId}
  deleteAirport: async (airportId) => {
    return axiosClient.delete(`/airports/${airportId}`);
  },

  // ===================== AIRLINES =====================
  // GET /api/v1/airlines
  getAirlines: async (params = {}) => {
    return axiosClient.get('/airlines', { params });
  },

  // GET /api/v1/airlines/{airlineId}
  getAirline: async (airlineId) => {
    return axiosClient.get(`/airlines/${airlineId}`);
  },

  // POST /api/v1/airlines
  createAirline: async (data) => {
    return axiosClient.post('/airlines', data);
  },

  // PATCH /api/v1/airlines/{airlineId}
  updateAirline: async (airlineId, data) => {
    return axiosClient.patch(`/airlines/${airlineId}`, data);
  },

  // PATCH /api/v1/airlines/{airlineId}/status
  updateAirlineStatus: async (airlineId, status, reason = '') => {
    return axiosClient.patch(`/airlines/${airlineId}/status`, { status, reason });
  },

  // DELETE /api/v1/airlines/{airlineId}
  deleteAirline: async (airlineId) => {
    return axiosClient.delete(`/airlines/${airlineId}`);
  },

  // ===================== PLANES =====================
  // GET /api/v1/planes
  getPlanes: async (params = {}) => {
    return axiosClient.get('/planes', { params });
  },

  // GET /api/v1/planes/{planeId}
  getPlane: async (planeId) => {
    return axiosClient.get(`/planes/${planeId}`);
  },

  // POST /api/v1/planes
  createPlane: async (data) => {
    return axiosClient.post('/planes', data);
  },

  // PATCH /api/v1/planes/{planeId}
  updatePlane: async (planeId, data) => {
    return axiosClient.patch(`/planes/${planeId}`, data);
  },

  // PATCH /api/v1/planes/{planeId}/status
  updatePlaneStatus: async (planeId, status, reason = '') => {
    return axiosClient.patch(`/planes/${planeId}/status`, { status, reason });
  },

  // DELETE /api/v1/planes/{planeId}
  deletePlane: async (planeId) => {
    return axiosClient.delete(`/planes/${planeId}`);
  },

  // ===================== FLIGHTS =====================
  // GET /api/v1/flights
  getFlights: async (params = {}) => {
    return axiosClient.get('/flights', { params });
  },

  // GET /api/v1/flights/{flightId}
  getFlight: async (flightId) => {
    return axiosClient.get(`/flights/${flightId}`);
  },

  // POST /api/v1/flights
  createFlight: async (data) => {
    return axiosClient.post('/flights', data);
  },

  // PATCH /api/v1/flights/{flightId}
  updateFlight: async (flightId, data) => {
    return axiosClient.patch(`/flights/${flightId}`, data);
  },

  // PATCH /api/v1/flights/{flightId}/status
  updateFlightStatus: async (flightId, status, reason = '') => {
    return axiosClient.patch(`/flights/${flightId}/status`, { status, reason });
  },

  // DELETE /api/v1/flights/{flightId}
  deleteFlight: async (flightId) => {
    return axiosClient.delete(`/flights/${flightId}`);
  },
};

export default catalogApi;

