import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

// Chaves da sessão no localStorage: só o token de acesso, curto
// (15 minutos), e os dados do usuário. Quem mantém a pessoa logada é
// o refresh token, mas ele não mora mais aqui — viaja num cookie
// httpOnly que o JavaScript não consegue ler (ver auth.service.js).
export const TOKEN_KEY = 'fintrack_token'
export const USER_KEY = 'fintrack_user'

// Chave antiga, de quando o refresh ficava no localStorage. Continua
// sendo removida para não deixar token velho esquecido no navegador
// de quem já usava o sistema antes do cookie.
const LEGACY_REFRESH_TOKEN_KEY = 'fintrack_refresh_token'

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
}

function saveSession(data) {
  if (data.token) localStorage.setItem(TOKEN_KEY, data.token)
  if (data.user) localStorage.setItem(USER_KEY, JSON.stringify(data.user))
}

api.interceptors.request.use((config) => {
  // Chamadas de refresh/logout não levam o token de acesso: ele pode
  // estar expirado (é justamente o caso do refresh) e a credencial
  // dessas rotas é o cookie de refresh, que o navegador anexa
  // sozinho quando a chamada vai com withCredentials.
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
      // Sem corpo e sem ler token nenhum: a credencial é o cookie
      // httpOnly. withCredentials é o que faz o navegador anexar o
      // cookie numa chamada para outro domínio (Vercel -> Render) e
      // aceitar o cookie novo da rotação. Se não houver cookie (ou
      // ele tiver expirado/sido revogado), a API responde 401 e a
      // sessão encerra no interceptor abaixo.
      const { data } = await api.post('/auth/refresh', null, {
        skipAuth: true,
        withCredentials: true,
      })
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
    // refresh. Recuperação de senha idem: quem está nela não tem
    // sessão para renovar.
    const ehAutenticacao =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout') ||
      url.includes('/auth/forgot-password') ||
      url.includes('/auth/reset-password')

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
      // Refresh recusado (cookie expirado, revogado, reusado ou
      // ausente — por exemplo, uma sessão antiga, de antes do cookie
      // existir). Encerra e volta para o login, como era antes.
      endSession()
      return Promise.reject(err)
    }
  }
)

export default api
