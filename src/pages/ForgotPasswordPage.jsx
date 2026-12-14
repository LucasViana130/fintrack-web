import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TrendingUp, MailCheck } from 'lucide-react'
import { authService } from '../services/auth.service'
import Spinner from '../components/ui/Spinner'
import toast from 'react-hot-toast'

// Tela de "esqueci minha senha": pede o e-mail e solicita o link de
// recuperação. A confirmação é genérica de propósito — a API responde
// a mesma coisa exista a conta ou não, para não revelar quem está
// cadastrado — então a tela também não promete que o e-mail saiu.
export default function ForgotPasswordPage() {
  const [email, setEmail]     = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent]       = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      await authService.forgotPassword(email)
      setSent(true)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Não foi possível enviar o link. Tente novamente.')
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
          {sent ? (
            <div className="text-center space-y-3">
              <MailCheck size={32} className="mx-auto text-brand-400" />
              <h2 className="font-display text-lg font-semibold text-white">Confira seu e-mail</h2>
              <p className="text-sm text-slate-400">
                Se o e-mail estiver cadastrado, você receberá um link para
                redefinir a senha em alguns minutos. O link vale por 1 hora.
              </p>
              <p className="text-sm text-slate-500">
                Não chegou? Confira a caixa de spam ou{' '}
                <button type="button" className="text-brand-400 hover:text-brand-300 font-medium transition-colors"
                  onClick={() => setSent(false)}>
                  tente de novo
                </button>
                .
              </p>
            </div>
          ) : (
            <>
              <h2 className="font-display text-lg font-semibold text-white mb-2">Recuperar senha</h2>
              <p className="text-sm text-slate-500 mb-5">
                Informe o e-mail da sua conta e enviaremos um link para
                você criar uma senha nova.
              </p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="label" htmlFor="forgot-email">E-mail</label>
                  <input className="input" id="forgot-email" data-testid="forgot-email" type="email" required autoFocus autoComplete="email"
                    value={email} onChange={e => setEmail(e.target.value)}
                    placeholder="seu@email.com" />
                </div>
                <button type="submit" data-testid="forgot-submit" className="btn-primary w-full flex items-center justify-center gap-2 py-3 mt-2" disabled={loading}>
                  {loading ? <Spinner size="sm" /> : null}
                  {loading ? 'Enviando...' : 'Enviar link de recuperação'}
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-sm text-slate-500 mt-4">
          Lembrou a senha?{' '}
          <Link to="/login" className="text-brand-400 hover:text-brand-300 font-medium transition-colors">
            Voltar para o login
          </Link>
        </p>
      </div>
    </div>
  )
}
