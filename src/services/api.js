import axios from 'axios'

// Base das chamadas de autenticação (login, refresh, logout e afins).
//
// Em produção, auth NÃO chama a API direto no domínio do Render: chama
// o caminho relativo /api no próprio domínio do front, e o rewrite do
// vercel.json encaminha para a API. O motivo é o cookie httpOnly de
// refresh: nascendo na resposta de uma chamada same-origin, ele é
// first-party no domínio da Vercel. Quando a chamada ia direto para o
// Render, o cookie era cross-site (SameSite=None) e o Safari, que
// bloqueia cookie de terceiro, descartava o cookie ao fechar o
// navegador — a sessão caía e pedia login toda vez. O Path=/api/auth
// do cookie continua casando, porque o caminho público é o mesmo.
// As demais chamadas seguem diretas para a API (VITE_API_URL), sem
// passar pelo proxy.
//
// Fora de produção (dev e E2E), vale o comportamento de sempre: sem
// VITE_API_URL, /api cai no proxy do Vite para a API local; com
// VITE_API_URL definida, auth usa essa base. Repare que em produção a
// VITE_API_URL continua definida na Vercel para as outras chamadas —
// por isso a escolha não pode depender dela: build de produção usa
// /api para auth e pronto, sem precisar mexer em variável nenhuma.
export function resolveAuthBaseUrl(env = {}) {
  if (env.PROD) return '/api'
  return env.VITE_API_URL || '/api'
}

// Fora do Vite (teste em Node), import.meta.env não existe.
const env = import.meta.env ?? {}

const api = axios.create({
  baseURL: env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

// Cliente só das rotas de autenticação, com a base same-origin acima.
// Separado do cliente principal para as outras chamadas continuarem
// indo direto para a API.
export const authApi = axios.create({
  baseURL: resolveAuthBaseUrl(env),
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

function attachAccessToken(config) {
  // Chamadas de refresh/logout não levam o token de acesso: ele pode
  // estar expirado (é justamente o caso do refresh) e a credencial
  // dessas rotas é o cookie de refresh, que o navegador anexa
  // sozinho quando a chamada vai com withCredentials.
  if (!config.skipAuth) {
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) config.headers.Authorization = `Bearer ${token}`
  }
  return config
}

api.interceptors.request.use(attachAccessToken)
authApi.interceptors.request.use(attachAccessToken)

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
      // httpOnly. A chamada vai pelo cliente de auth, same-origin em
      // produção, para o navegador anexar o cookie first-party e
      // aceitar o cookie novo da rotação. Se não houver cookie (ou
      // ele tiver expirado/sido revogado), a API responde 401 e a
      // sessão encerra no interceptor abaixo.
      const { data } = await authApi.post('/auth/refresh', null, {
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

    // A prévia pública do convite (/share-invites/{token}) também
    // fica fora: quem está nela pode não ter sessão, e um 401 dela
    // não pode derrubar para /login no meio do aceite. O aceite em
    // si (.../accept) e os pendentes exigem sessão e seguem o fluxo
    // normal de renovação.
    const ehPreviaConvite = /^\/share-invites\/[^/]+$/.test(url)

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

    if (err.response?.status !== 401 || ehAutenticacao || ehPreviaConvite || !config) {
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
