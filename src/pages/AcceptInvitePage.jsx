import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { TrendingUp, Users } from 'lucide-react'
import { sharingService, PENDING_INVITE_TOKEN_KEY } from '../services/sharing.service'
import { authService } from '../services/auth.service'
import { shareRoleLabel } from '../utils/accounts'
import Spinner from '../components/ui/Spinner'
import toast from 'react-hot-toast'

// Tela que o link do convite abre (/accept-invite?token=...): mostra
// a prévia pública (conta, quem convidou, permissão, e-mail
// mascarado) e deixa aceitar logado com o e-mail convidado.
//
// Deslogado, o token fica guardado em sessionStorage enquanto a
// pessoa entra ou cria conta; login e cadastro voltam para cá se
// houver token guardado. A primeira chamada pode demorar ~1 minuto
// se a API gratuita estiver hibernando — por isso o estado de
// carregamento explica a espera em vez de parecer travado.
export default function AcceptInvitePage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token')
    || sessionStorage.getItem(PENDING_INVITE_TOKEN_KEY) || ''
  const [preview, setPreview]   = useState(null)
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(true)
  const [accepting, setAccepting] = useState(false)
  const loggedUser = authService.getUser()

  useEffect(() => {
    if (!token) {
      setLoading(false)
      setError('Este link está incompleto. Abra o link que chegou no seu e-mail.')
      return
    }
    // Guarda para sobreviver ao login/cadastro sem depender da URL.
    sessionStorage.setItem(PENDING_INVITE_TOKEN_KEY, token)
    let cancelled = false
    sharingService.previewInvite(token)
      .then(data => { if (!cancelled) setPreview(data) })
      .catch(err => {
        if (!cancelled) {
          setError(err.response?.data?.message
            || 'Convite inválido ou expirado. Peça um novo convite para quem compartilhou a conta.')
          sessionStorage.removeItem(PENDING_INVITE_TOKEN_KEY)
        }
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [token])

  async function handleAccept() {
    setAccepting(true)
    try {
      const accepted = await sharingService.acceptInvite(token)
      sessionStorage.removeItem(PENDING_INVITE_TOKEN_KEY)
      toast.success(`Você agora tem acesso à conta "${accepted.accountName}" `
        + `com permissão de ${shareRoleLabel(accepted.role).toLowerCase()}.`)
      navigate('/accounts')
    } catch (err) {
      // 403 aqui é e-mail logado diferente do convidado: a mensagem
      // da API explica, e a saída é entrar com o e-mail certo.
      toast.error(err.response?.data?.message || 'Erro ao aceitar o convite')
    } finally {
      setAccepting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-brand-500/10 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-sm animate-slide-up">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-brand-500 shadow-glow mb-4">
            <TrendingUp size={22} className="text-white" />
          </div>
          <h1 className="font-display text-2xl font-bold text-white">FinTrack</h1>
          <p className="text-slate-500 text-sm mt-1">Controle financeiro inteligente</p>
        </div>

        <div className="card border border-white/8 p-6">
          <h2 className="font-display text-lg font-semibold text-white mb-4 flex items-center gap-2">
            <Users size={18} className="text-brand-400" /> Convite de compartilhamento
          </h2>

          {loading ? (
            <div className="flex flex-col items-center gap-3 py-6" data-testid="invite-loading">
              <Spinner size="lg" />
              <p className="text-sm text-slate-500 text-center">
                Carregando o convite... Se for o primeiro acesso do dia,
                pode levar cerca de um minuto enquanto o servidor acorda.
              </p>
            </div>
          ) : error ? (
            <p className="text-sm text-slate-400" data-testid="invite-error">{error}</p>
          ) : preview && (
            <div className="space-y-4">
              <p className="text-sm text-slate-400" data-testid="invite-preview">
                <span className="text-slate-200 font-medium">{preview.inviterName}</span>
                {' '}convidou você para acompanhar a conta{' '}
                <span className="text-slate-200 font-medium">"{preview.accountName}"</span>
                {' '}com permissão de{' '}
                <span className="text-slate-200 font-medium">
                  {shareRoleLabel(preview.role).toLowerCase()}
                </span>.
              </p>
              <p className="text-sm text-slate-500">
                Convite enviado para {preview.invitedEmailMasked}. Só quem
                estiver logado com esse e-mail consegue aceitar.
              </p>

              {loggedUser ? (
                <>
                  <p className="text-sm text-slate-500">
                    Você está logado como {loggedUser.email}.
                  </p>
                  <button type="button" data-testid="invite-accept"
                    className="btn-primary w-full flex items-center justify-center gap-2 py-3"
                    disabled={accepting} onClick={() => void handleAccept()}>
                    {accepting && <Spinner size="sm" />}
                    {accepting ? 'Aceitando...' : 'Aceitar convite'}
                  </button>
                </>
              ) : (
                <div className="space-y-2">
                  <Link to="/login" data-testid="invite-login"
                    className="btn-primary w-full flex items-center justify-center py-3">
                    Entrar e aceitar
                  </Link>
                  <Link to="/register" data-testid="invite-register"
                    className="btn-secondary w-full flex items-center justify-center py-3">
                    Criar conta e aceitar
                  </Link>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
