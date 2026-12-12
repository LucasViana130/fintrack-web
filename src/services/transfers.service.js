import api from './api'

export const transfersService = {
  async list()           { const { data } = await api.get('/transfers'); return data },
  async create(payload)  { const { data } = await api.post('/transfers', payload); return data },
  async update(id, payload) { const { data } = await api.put(`/transfers/${id}`, payload); return data },
  async remove(id)       { await api.delete(`/transfers/${id}`) },
}
