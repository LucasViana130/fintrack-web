import api from './api'

// Preferências de alertas por e-mail do usuário logado. A API só
// enxerga as preferências de quem está autenticado, por isso não há
// id nenhum nas chamadas.
export const alertsService = {
  async getPreferences() {
    const { data } = await api.get('/alert-preferences')
    return data
  },
  async updatePreferences(payload) {
    const { data } = await api.put('/alert-preferences', payload)
    return data
  },
}
