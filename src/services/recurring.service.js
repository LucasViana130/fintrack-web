import api from './api'

export const recurringService = {
  async list()             { const { data } = await api.get('/recurring-transactions'); return data },
  async create(payload)    { const { data } = await api.post('/recurring-transactions', payload); return data },
  async update(id, payload){ const { data } = await api.put(`/recurring-transactions/${id}`, payload); return data },
  async remove(id)         { await api.delete(`/recurring-transactions/${id}`) },
}
