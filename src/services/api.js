import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

// Chaves da sessão no localStorage. O token de acesso é curto
// (15 minutos); quem mantém a pessoa logada é o refresh token, que
// rotaciona a cada renovação — por isso ele é sempre substituído
// pelo valor novo que a API devolve.
export const TOKEN_KEY = 'fintrack_token'
export const REFRESH_TOKEN_KEY = 'fintrack_refresh_token'
export const USER_KEY = 'fintrack_user'

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

function saveSession(data) {
  if (data.token) localStorage.setItem(TOKEN_KEY, data.token)
  if (data.refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, data.refreshToken)
  if (data.user) localStorage.setItem(USER_KEY, JSON.stringify(data.user))
}

api.interceptors.request.use((config) => {
  // Chamadas de refresh/logout não levam o token de acesso: ele pode
  // estar expirado (é justamente o caso do refresh) e a credencial
  // dessas rotas é o próprio refresh token, no corpo.
  if (!config.skipAuth) {
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Renovação em andamento, compartilhada. Quando o acesso expira, é
// comum várias requisições falharem com 401 ao mesmo tempo (a tela
// carrega contas, categorias e transações juntas). Sem esta fila,
// cada uma dispararia o próprio refresh — e, como o refresh token
// rotaciona a cada uso, a segunda chamada reusaria um token já
// revogado, o que o servidor trata como roubo e derruba a sessão
// inteira. Com a fila, todas esperam a mesma renovação e repetem a
// requisição original com o acesso novo.
let refreshPromise = null

function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
      if (!refreshToken) {
        throw new Error('Sem refresh token guardado.')
      }
      const { data } = await api.post(
        '/auth/refresh',
        { refreshToken },
        { skipAuth: true },
      )
      saveSession(data)
      return data.token
    })().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

function endSession() {
  clearSession()
  if (window.location.pathname !== '/login') {
    window.location.href = '/login'
  }
}

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const config = err.config
    const url = config?.url || ''

    // Um 401 vindo do próprio login/cadastro significa "credencial
    // errada", não "sessão expirada": nesse caso não redirecionamos,
    // porque recarregar a página apagaria o toast com o erro antes de
    // a pessoa conseguir ler. Refresh/logout também nunca disparam
    // renovação — seria um loop chamando o refresh para consertar o
    // refresh.
    const ehAutenticacao =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout')

    if (err.response?.status !== 401 || ehAutenticacao || !config) {
      return Promise.reject(err)
    }

    // Já repetimos esta requisição depois de renovar e ela falhou de
    // novo: não é expiração, é a sessão que acabou de verdade.
    if (config._retriedAfterRefresh) {
      endSession()
      return Promise.reject(err)
    }

    try {
      const newToken = await refreshSession()
      config._retriedAfterRefresh = true
      config.headers = config.headers || {}
      config.headers.Authorization = `Bearer ${newToken}`
      return api(config)
    } catch {
      // Refresh recusado (expirado, revogado, reusado) ou inexistente
      // — por exemplo, uma sessão antiga, de antes do refresh token
      // existir. Encerra e volta para o login, como era antes.
      endSession()
      return Promise.reject(err)
    }
  }
)

export default api
