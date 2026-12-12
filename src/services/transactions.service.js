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

  // Prévia da importação de extrato: manda o arquivo e recebe cada
  // linha interpretada (pronta, duplicada ou com erro), sem gravar
  // nada ainda.
  async previewImport(file, accountId) {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('accountId', accountId)
    const { data } = await api.post('/transactions/import/preview', formData, {
      // Sem Content-Type fixo: o navegador monta o multipart com a
      // fronteira (boundary) correta a partir do FormData.
      headers: { 'Content-Type': undefined },
    })
    return data
  },

  // Confirma a importação com as linhas revisadas na prévia. O
  // servidor grava todas de uma vez, ou nenhuma se algo falhar.
  async importRows(payload) {
    const { data } = await api.post('/transactions/import', payload)
    return data
  },
}
