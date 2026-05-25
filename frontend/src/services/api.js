import axios from 'axios';

const API_BASE_URL = '/api';

// Create axios instance with default config
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// ========== AUTH API ==========

export const authAPI = {
  login: (username, password) =>
    api.post('/auth/login', { username, password }),

  logout: () =>
    api.post('/auth/logout'),

  getCurrentUser: () =>
    api.get('/auth/me'),

  getUsers: () =>
    api.get('/auth/users'),

  getOperators: () =>
    api.get('/auth/operators'),

  createUser: (userData) =>
    api.post('/auth/users', userData),

  updateUser: (userId, userData) =>
    api.put(`/auth/users/${userId}`, userData),

  deleteUser: (userId) =>
    api.delete(`/auth/users/${userId}`),
};

// ========== MASTER DATA API ==========

export const masterDataAPI = {
  // Combination Codes
  getCombinationCodes: () =>
    api.get('/master-data/combination-codes'),

  getCombinationCode: (code) =>
    api.get(`/master-data/combination-codes/${code}`),

  createCombinationCode: (data) =>
    api.post('/master-data/combination-codes', data),

  updateCombinationCode: (id, data) =>
    api.put(`/master-data/combination-codes/${id}`, data),

  deleteCombinationCode: (id, force = false) =>
    api.delete(`/master-data/combination-codes/${id}${force ? '?force=true' : ''}`),

  // Cold Storage Rooms
  getColdStorageRooms: () =>
    api.get('/master-data/cold-storage-rooms'),

  createColdStorageRoom: (data) =>
    api.post('/master-data/cold-storage-rooms', data),

  updateColdStorageRoom: (id, data) =>
    api.put(`/master-data/cold-storage-rooms/${id}`, data),

  deleteColdStorageRoom: (id) =>
    api.delete(`/master-data/cold-storage-rooms/${id}`),
};

// ========== RECEIVING API ==========

export const receivingAPI = {
  createPallet: (data) =>
    api.post('/receiving/pallets', data),

  getPallets: (params) =>
    api.get('/receiving/pallets', { params }),

  getPalletByBarcode: (barcode) =>
    api.get(`/receiving/pallets/${encodeURIComponent(barcode)}`),

  updatePallet: (id, data) =>
    api.put(`/receiving/pallets/${id}`, data),
};

// ========== COLD STORAGE API ==========

export const coldStorageAPI = {
  receivePallet: (data) =>
    api.post('/cold-storage/receive-pallet', data),

  receiveOutput: (data) =>
    api.post('/cold-storage/receive-output', data),

  getInventory: (roomNumber) =>
    api.get('/cold-storage/inventory', { params: { room_number: roomNumber } }),

  moveToPacking: (barcode) =>
    api.post('/cold-storage/move-to-packing', { barcode }),

  moveOutputToExport: (barcode) =>
    api.post('/cold-storage/move-output-to-export', { barcode }),

  movePalletToExport: (barcode) =>
    api.post('/cold-storage/move-pallet-to-export', { barcode }),

  returnFromPacking: (barcode) =>
    api.post('/cold-storage/return-from-packing', { barcode }),

  getMovements: (barcode) =>
    api.get(`/cold-storage/movements/${encodeURIComponent(barcode)}`),
};

// ========== PACKING API ==========

export const packingAPI = {
  createBatch: (data) =>
    api.post('/packing/batches', data),

  getBatches: (params) =>
    api.get('/packing/batches', { params }),

  getBatch: (uniqueId) =>
    api.get(`/packing/batches/${uniqueId}`),

  getOutputByBarcode: (barcode) =>
    api.get(`/packing/outputs/${encodeURIComponent(barcode)}`),

  deleteOutput: (barcode) =>
    api.delete(`/packing/outputs/${encodeURIComponent(barcode)}`),
};

// ========== EXPORT API ==========

export const exportAPI = {
  createBatch: (data) =>
    api.post('/export/batches', data),

  getBatches: (params) =>
    api.get('/export/batches', { params }),

  getBatch: (uniqueId) =>
    api.get(`/export/batches/${uniqueId}`),

  getAvailableItems: () =>
    api.get('/export/available-items'),

  returnToColdStorage: (barcode, itemType) =>
    api.post('/export/return-to-cold-storage', { barcode, item_type: itemType }),

  getOutputByBarcode: (barcode) =>
    api.get(`/export/outputs/${encodeURIComponent(barcode)}`),

  deleteOutput: (barcode) =>
    api.delete(`/export/outputs/${encodeURIComponent(barcode)}`),
};

// ========== REPORTS API ==========

export const reportsAPI = {
  getPalletReceivingReport: (params) =>
    api.get('/reports/pallet-receiving', { params }),

  getColdStorageInventoryReport: (params) =>
    api.get('/reports/cold-storage-inventory', { params }),

  getPackingBatchesReport: (params) =>
    api.get('/reports/packing-batches', { params }),

  getOutputTraceabilityReport: (params) =>
    api.get('/reports/output-traceability', { params }),

  getWasteReport: (params) =>
    api.get('/reports/waste', { params }),

  getTraceabilityReport: (params) =>
    api.get('/reports/traceability', { params }),

  // CSV downloads
  downloadCSV: (endpoint, params) => {
    const queryString = new URLSearchParams({ ...params, format: 'csv' }).toString();
    window.open(`${API_BASE_URL}${endpoint}?${queryString}`, '_blank');
  },
};

export default api;
