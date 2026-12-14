import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { TrendingUp, Eye, EyeOff } from 'lucide-react'
import { authService } from '../services/auth.service'
import Spinner from '../components/ui/Spinner'
import toast from 'react-hot-toast'

// Tela que o link do e-mail abre (/reset-password?token=...): a
// pessoa define a senha nova e volta para o login. Token inválido,
// expirado ou já usado recebe sempre o mesmo erro genérico da API —
// a tela só mostra a mensagem e oferece pedir um link novo.
export default function ResetPasswordPage() {
  const [searchParams]              = useSearchParams()
  const token                       = searchParams.get('token') || ''
  const [password, setPassword]     = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPass, setShowPass]     = useState(false)
  const [loading, setLoading]       = useState(false)
  const navigate                    = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    if (password !== confirmation) {
      toast.error('As senhas não conferem.')
      return
    }
    setLoading(true)
    try {
      await authService.resetPassword(token, password)
      toast.success('Senha redefinida! Faça login com a nova senha.')
      navigate('/login')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Link inválido ou expirado. Solicite um novo link de recuperação.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      {/* Background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-brand-500/10 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-sm animate-slide-up">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-brand-500 shadow-glow mb-4">
            <TrendingUp size={22} className="text-white" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">FinTrack</h1>
          <p className="text-slate-500 text-sm mt-1">Controle financeiro inteligente</p>
        </div>

        <div className="card border border-white/8 p-6">
          <h2 className="font-display text-lg font-semibold text-white mb-2">Criar senha nova</h2>
          {token ? (
            <>
              <p className="text-sm text-slate-500 mb-5">
                A senha precisa ter pelo menos 8 caracteres. Ao redefinir,
                todas as suas sessões abertas serão encerradas.
              </p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="label" htmlFor="reset-password">Nova senha</label>
                  <div className="relative">
                    <input className="input pr-11" id="reset-password" data-testid="reset-password" type={showPass ? 'text' : 'password'} required autoFocus autoComplete="new-password" minLength={8}
                      value={password} onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••" />
                    <button type="button" aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                      onClick={() => setShowPass(v => !v)}>
                      {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="reset-password-confirmation">Confirmar nova senha</label>
                  <input className="input" id="reset-password-confirmation" data-testid="reset-password-confirmation" type={showPass ? 'text' : 'password'} required autoComplete="new-password" minLength={8}
                    value={confirmation} onChange={e => setConfirmation(e.target.value)}
                    placeholder="••••••••" />
                </div>
                <button type="submit" data-testid="reset-submit" className="btn-primary w-full flex items-center justify-center gap-2 py-3 mt-2" disabled={loading}>
                  {loading ? <Spinner size="sm" /> : null}
                  {loading ? 'Redefinindo...' : 'Redefinir senha'}
                </button>
              </form>
            </>
          ) : (
            <p className="text-sm text-slate-400">
              Este link está incompleto. Abra o link que chegou no seu
              e-mail ou peça um novo abaixo.
            </p>
          )}
        </div>

        <p className="text-center text-sm text-slate-500 mt-4">
          O link expirou?{' '}
          <Link to="/forgot-password" className="text-brand-400 hover:text-brand-300 font-medium transition-colors">
            Pedir um novo link
          </Link>
        </p>
      </div>
    </div>
  )
}
