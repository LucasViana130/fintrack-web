import api from './api'

export const categoriesService = {
  // Sem accountId: padrão + minhas. Com accountId de conta
  // compartilhada comigo: padrão + as do dono da conta, somente
  // leitura — é com elas que se lança naquela conta.
  async list(accountId) {
    const { data } = await api.get('/categories', {
      params: accountId ? { accountId } : undefined,
    })
    return data
  },
  async getById(id)         { const { data } = await api.get(`/categories/${id}`); return data },
  async create(payload)     { const { data } = await api.post('/categories', payload); return data },
  async update(id, payload) { const { data } = await api.put(`/categories/${id}`, payload); return data },
  async deactivate(id)      { await api.delete(`/categories/${id}`) },
}
