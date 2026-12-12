import api from './api'

export const budgetsService = {
  async list()           { const { data } = await api.get('/budgets'); return data },
  async create(payload)  { const { data } = await api.post('/budgets', payload); return data },
  async update(id, payload) { const { data } = await api.put(`/budgets/${id}`, payload); return data },
  async remove(id)       { await api.delete(`/budgets/${id}`) },
}
