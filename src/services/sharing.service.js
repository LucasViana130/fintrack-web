import api from './api'
import { caminhoDoConvite } from '../utils/invite-token'

// Chamadas do compartilhamento de conta: convidar, gerenciar quem
// tem acesso, sair, prévia/aceite pelo link e convites pendentes
// dentro do app. Quem decide permissão é o backend (dono convida e
// revoga, convidado sai, terceiro nem enxerga a conta); aqui só
// traduzimos as rotas.
export const sharingService = {
  // Estado do compartilhamento para a tela do dono:
  // { members: [...], invites: [...] }
  async listSharing(accountId) {
    const { data } = await api.get(`/accounts/${accountId}/shares`)
    return data
  },

  // Convida por e-mail. A resposta traz emailSent: sem e-mail
  // configurado ou com falha de envio, o convite fica criado e a
  // tela avisa que dá para reenviar.
  async invite(accountId, email, role) {
    const { data } = await api.post(`/accounts/${accountId}/shares`, { email, role })
    return data
  },

  async changeRole(accountId, userId, role) {
    const { data } = await api.patch(`/accounts/${accountId}/shares/${userId}`, { role })
    return data
  },

  async revoke(accountId, userId) {
    await api.delete(`/accounts/${accountId}/shares/${userId}`)
  },

  async leave(accountId) {
    await api.delete(`/accounts/${accountId}/shares/me`)
  },

  async resendInvite(accountId, inviteId) {
    const { data } = await api.post(
      `/accounts/${accountId}/shares/invites/${inviteId}/resend`)
    return data
  },

  async cancelInvite(accountId, inviteId) {
    await api.delete(`/accounts/${accountId}/shares/invites/${inviteId}`)
  },

  // Prévia pública do link do e-mail: sem token de sessão
  // (skipAuth), porque quem clica pode ainda não ter conta — e um
  // token velho no cabeçalho só atrapalharia. A credencial é o
  // próprio token do convite, no caminho.
  async previewInvite(token) {
    const { data } = await api.get(caminhoDoConvite(token), { skipAuth: true })
    return data
  },

  async acceptInvite(token) {
    const { data } = await api.post(`${caminhoDoConvite(token)}/accept`)
    return data
  },

  async listPending() {
    const { data } = await api.get('/share-invites/pending')
    return data
  },

  async acceptPending(inviteId) {
    const { data } = await api.post(`/share-invites/pending/${inviteId}/accept`)
    return data
  },

  async declinePending(inviteId) {
    await api.delete(`/share-invites/pending/${inviteId}`)
  },
}

// Chave onde o token do convite espera a pessoa entrar ou criar
// conta: sessionStorage (some ao fechar a aba), não localStorage —
// link de convite não é para ficar guardado no navegador.
export const PENDING_INVITE_TOKEN_KEY = 'fintrack_pending_invite_token'
