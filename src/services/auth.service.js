import api, { clearSession, REFRESH_TOKEN_KEY, TOKEN_KEY, USER_KEY } from './api'

export const authService = {
  async login(email, password) {
    const { data } = await api.post('/auth/login', { email, password })
    localStorage.setItem(TOKEN_KEY, data.token)
    // O refresh token é o que renova a sessão quando o acesso de
    // 15 minutos expira; sem guardar, a pessoa cairia no login a
    // cada expiração. Ele rotaciona a cada uso (ver api.js).
    if (data.refreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken)
    } else {
      localStorage.removeItem(REFRESH_TOKEN_KEY)
    }
    localStorage.setItem(USER_KEY, JSON.stringify(data.user))
    return data
  },

  async register(name, email, password) {
    // O cadastro não devolve tokens: ele cria a conta e a tela manda
    // para o login, que é onde a sessão (acesso + refresh) nasce.
    const { data } = await api.post('/auth/register', { name, email, password })
    return data
  },

  async logout() {
    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
    // Limpa localmente primeiro: sair da conta não pode depender de a
    // API responder. A chamada abaixo é o esforço para revogar a
    // sessão no servidor também — sem ela, o refresh token guardado
    // em outro lugar continuaria renovando acesso até expirar.
    clearSession()
    if (refreshToken) {
      try {
        await api.post('/auth/logout', { refreshToken }, { skipAuth: true, timeout: 3000 })
      } catch {
        // Best-effort de propósito: se a API estiver fora do ar (ou
        // hibernando), a pessoa já saiu localmente do mesmo jeito.
      }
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
