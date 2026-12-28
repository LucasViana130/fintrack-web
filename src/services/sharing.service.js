// A extensão .js no import é para o teste em Node puro conseguir
// importar este arquivo (o Vite aceita dos dois jeitos).
import api from './api.js'

// Caminho da API para o token do convite de compartilhamento.
//
// O token vem da URL ou do sessionStorage, ou seja, de fora da
// aplicação: sem validar, um valor malicioso poderia virar outro
// caminho na API (ex.: "../../auth/..."). O backend gera 32 bytes
// aleatórios em Base64URL sem padding — sempre 43 caracteres de
// [A-Za-z0-9_-]. Só o trecho que casa exatamente esse formato
// (grupo capturado da regex) entra no caminho, ainda passando por
// encodeURIComponent como segunda trava; fora do formato, a
// chamada nem sai daqui. A validação mora neste arquivo, junto do
// ponto de uso, para a análise de segurança enxergar o caminho
// inteiro entre a entrada e a requisição.
const FORMATO_TOKEN_CONVITE = /^([A-Za-z0-9_-]{43})$/

export function caminhoDoConvite(token) {
  const encontrado = FORMATO_TOKEN_CONVITE.exec(token ?? '')
  if (!encontrado) {
    throw new Error('Convite inválido ou expirado. Peça um novo convite para quem compartilhou a conta.')
  }
  return `/share-invites/${encodeURIComponent(encontrado[1])}`
}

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
