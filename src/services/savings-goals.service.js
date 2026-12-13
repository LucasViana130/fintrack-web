import api from './api'

export const savingsGoalsService = {
  async list()           { const { data } = await api.get('/savings-goals'); return data },
  async create(payload)  { const { data } = await api.post('/savings-goals', payload); return data },
  async update(id, payload) { const { data } = await api.put(`/savings-goals/${id}`, payload); return data },
  async remove(id)       { await api.delete(`/savings-goals/${id}`) },
  // Aporte positivo guarda, negativo retira: o sinal vai no valor,
  // e a API devolve a meta já atualizada para redesenhar o card.
  async deposit(id, amount) {
    const { data } = await api.post(`/savings-goals/${id}/deposits`, { amount })
    return data
  },
}
