import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('fintrack_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (res) => res,
  (err) => {
    // Um 401 vindo do próprio login/cadastro significa "credencial
    // errada", não "sessão expirada": nesse caso não redirecionamos,
    // porque recarregar a página apagaria o toast com o erro antes de
    // a pessoa conseguir ler. Nas demais rotas, 401 encerra a sessão.
    const url = err.config?.url || ''
    const ehAutenticacao = url.includes('/auth/login') || url.includes('/auth/register')
    if (err.response?.status === 401 && !ehAutenticacao) {
      localStorage.removeItem('fintrack_token')
      localStorage.removeItem('fintrack_user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api
