import api from './api'

export const transactionsService = {
  async list(params = {}) {
    const { data } = await api.get('/transactions', { params })
    return data
  },

  async getById(id) {
    const { data } = await api.get(`/transactions/${id}`)
    return data
  },

  async create(payload) {
    const { data } = await api.post('/transactions', payload)
    return data
  },

  async update(id, payload) {
    const { data } = await api.put(`/transactions/${id}`, payload)
    return data
  },

  async delete(id) {
    await api.delete(`/transactions/${id}`)
  },

  // Cria a compra parcelada inteira de uma vez; o servidor divide o
  // valor total entre as parcelas e devolve todas elas.
  async createInstallments(payload) {
    const { data } = await api.post('/transactions/installments', payload)
    return data
  },

  // Apaga o parcelamento inteiro (todas as parcelas do grupo).
  async deleteInstallmentGroup(groupId) {
    await api.delete(`/transactions/installments/${groupId}`)
  },
}
