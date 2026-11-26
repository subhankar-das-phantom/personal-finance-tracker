import api from './api';

export const debtService = {
  // Get summary metrics aggregated in a single MongoDB $facet query (Zero N+1)
  getSummary: async () => {
    const res = await api.get('/debts/summary');
    return res.data;
  },

  // Get filtered and paginated debts
  getDebts: async (params = {}) => {
    const res = await api.get('/debts', { params });
    return res.data;
  },

  // Get single debt with payment logs
  getDebtById: async (id) => {
    const res = await api.get(`/debts/${id}`);
    return res.data;
  },

  // Get on-the-fly calculated amortization schedule
  getSchedule: async (id) => {
    const res = await api.get(`/debts/${id}/schedule`);
    return res.data;
  },

  // Create new debt or EMI
  createDebt: async (debtData) => {
    const res = await api.post('/debts', debtData);
    return res.data;
  },

  // Update debt details
  updateDebt: async (id, debtData) => {
    const res = await api.put(`/debts/${id}`, debtData);
    return res.data;
  },

  // Delete debt
  deleteDebt: async (id) => {
    const res = await api.delete(`/debts/${id}`);
    return res.data;
  },

  // Record manual payment with atomic wallet balance sync
  recordPayment: async (debtId, paymentData) => {
    const res = await api.post(`/debts/${debtId}/payments`, paymentData);
    return res.data;
  },

  // Delete payment and restore wallet balance
  deletePayment: async (debtId, paymentId) => {
    const res = await api.delete(`/debts/${debtId}/payments/${paymentId}`);
    return res.data;
  },
};

export default debtService;
