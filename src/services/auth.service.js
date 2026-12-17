import api, { authApi, clearSession, TOKEN_KEY, USER_KEY } from './api'

export const authService = {
  async login(email, password) {
    // Vai pelo cliente de auth, same-origin em produção (ver api.js):
    // assim o cookie httpOnly de refresh nasce first-party no domínio
    // do front e o Safari não o descarta ao fechar o navegador.
    // withCredentials para o navegador aceitar esse cookie. É ele
    // que renova a sessão
    // quando o acesso de 15 minutos expira — ele nunca passa pelo
    // JavaScript, então um XSS não consegue lê-lo.
    const { data } = await authApi.post(
      '/auth/login',
      { email, password },
      { withCredentials: true },
    )
    // Limpa resíduo de sessões antigas, de quando o refresh ficava
    // no localStorage, antes de gravar a sessão nova.
    clearSession()
    localStorage.setItem(TOKEN_KEY, data.token)
    localStorage.setItem(USER_KEY, JSON.stringify(data.user))
    return data
  },

  async register(name, email, password) {
    // O cadastro não devolve tokens: ele cria a conta e a tela manda
    // para o login, que é onde a sessão (acesso + refresh) nasce.
    const { data } = await authApi.post('/auth/register', { name, email, password })
    return data
  },

  async forgotPassword(email) {
    // A resposta é sempre a mesma mensagem genérica, exista a conta
    // ou não — a tela não tem como (nem deve) saber se o e-mail saiu.
    // skipAuth porque quem esqueceu a senha não tem sessão; um token
    // velho no cabeçalho só atrapalharia.
    const { data } = await authApi.post(
      '/auth/forgot-password',
      { email },
      { skipAuth: true },
    )
    return data
  },

  async resetPassword(token, newPassword) {
    // A credencial aqui é o token do link recebido por e-mail. Se ele
    // for inválido, expirado ou já usado, a API responde o mesmo 400
    // genérico nos três casos.
    const { data } = await authApi.post(
      '/auth/reset-password',
      { token, newPassword },
      { skipAuth: true },
    )
    return data
  },

  async logout() {
    // Limpa localmente primeiro: sair da conta não pode depender de a
    // API responder. A chamada abaixo é o esforço para revogar a
    // sessão no servidor também — ela lê o cookie de refresh, revoga
    // a família e apaga o cookie na resposta. Sem ela, o cookie
    // continuaria renovando acesso até expirar.
    clearSession()
    try {
      await authApi.post('/auth/logout', null, {
        skipAuth: true,
        withCredentials: true,
        timeout: 3000,
      })
    } catch {
      // Best-effort de propósito: se a API estiver fora do ar (ou
      // hibernando), a pessoa já saiu localmente do mesmo jeito.
    }
  },

  getUser() {
    const u = localStorage.getItem(USER_KEY)
    return u ? JSON.parse(u) : null
  },

  isAuthenticated() {
    return !!localStorage.getItem(TOKEN_KEY)
  },

  async getProfile() {
    const { data } = await api.get('/users/me')
    return data
  },

  async updateProfile(payload) {
    const { data } = await api.put('/users/me', payload)
    localStorage.setItem(USER_KEY, JSON.stringify(data))
    return data
  },
}
