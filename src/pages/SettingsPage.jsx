import { useEffect, useState } from 'react'
import { User, Lock, Save, Bell } from 'lucide-react'
import { authService } from '../services/auth.service'
import { alertsService } from '../services/alerts.service'
import { useAuth } from '../context/AuthContext'
import Spinner from '../components/ui/Spinner'
import toast from 'react-hot-toast'

export default function SettingsPage() {
  const { user, updateUser } = useAuth()
  const [name, setName]       = useState(user?.name || '')
  // Senha atual: pedida para confirmar a troca, para que alguém com
  // acesso a uma sessão aberta não consiga trocar a senha do dono.
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  // Alertas por e-mail: começa desligado até a API responder, porque
  // o padrão da conta é opt-in — mostrar ligado antes da hora seria
  // prometer um e-mail que a pessoa não pediu.
  const [budgetAlerts, setBudgetAlerts] = useState(false)
  const [recurringAlerts, setRecurringAlerts] = useState(false)
  const [monthlySummary, setMonthlySummary] = useState(false)
  const [alertsLoading, setAlertsLoading] = useState(true)
  const [alertsSaving, setAlertsSaving] = useState(false)

  useEffect(() => {
    alertsService.getPreferences()
      .then(prefs => {
        setBudgetAlerts(!!prefs.budgetAlertsEnabled)
        setRecurringAlerts(!!prefs.recurringAlertsEnabled)
        setMonthlySummary(!!prefs.monthlySummaryEnabled)
      })
      .catch(() => toast.error('Erro ao carregar as preferências de alertas'))
      .finally(() => setAlertsLoading(false))
  }, [])

  // Um handler para os três toggles: cada um salva só o seu campo
  // (a API mantém o resto) e a tela reflete a resposta dela.
  // Sem async aqui fora: esta função devolve o handler do onChange,
  // e uma função async devolveria uma Promise no lugar dele — o
  // clique nunca chegaria ao handler de verdade.
  function handleToggleAlert(field, setLocal, label) {
    return async (e) => {
      const enabled = e.target.checked
      // Atualiza a tela na hora e desfaz se a API recusar: toggle que
      // volta sozinho sem explicação é pior que esperar a resposta.
      setLocal(enabled)
      setAlertsSaving(true)
      try {
        const prefs = await alertsService.updatePreferences({ [field]: enabled })
        setBudgetAlerts(!!prefs.budgetAlertsEnabled)
        setRecurringAlerts(!!prefs.recurringAlertsEnabled)
        setMonthlySummary(!!prefs.monthlySummaryEnabled)
        toast.success(enabled ? `Alertas de ${label} ativados!` : `Alertas de ${label} desativados`)
      } catch (err) {
        setLocal(!enabled)
        toast.error(err.response?.data?.message || 'Erro ao salvar a preferência de alertas')
      } finally { setAlertsSaving(false) }
    }
  }

  async function handleSaveName(e) {
    e.preventDefault()
    if (!name.trim()) return
    setLoading(true)
    try {
      const updated = await authService.updateProfile({ name })
      updateUser(updated)
      toast.success('Nome atualizado!')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao atualizar')
    } finally { setLoading(false) }
  }

  async function handleSavePassword(e) {
    e.preventDefault()
    if (password.length < 8) return toast.error('Senha deve ter no mínimo 8 caracteres')
    if (password !== confirm) return toast.error('As senhas não coincidem')
    setLoading(true)
    try {
      // A API só aceita a nova senha junto da senha atual correta;
      // se ela estiver errada, a mensagem de erro volta no toast.
      await authService.updateProfile({ password, currentPassword })
      setCurrentPassword(''); setPassword(''); setConfirm('')
      toast.success('Senha atualizada!')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao atualizar senha')
    } finally { setLoading(false) }
  }

  return (
    <div className="space-y-6 max-w-lg">
      <div className="animate-fade-in">
        <h1 className="font-display text-2xl font-bold text-white">Configurações</h1>
        <p className="text-slate-500 text-sm mt-0.5">Gerencie seu perfil e preferências</p>
      </div>

      {/* Profile */}
      <div className="card p-5 animate-slide-up stagger-1">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-8 h-8 rounded-lg bg-brand-500/10 flex items-center justify-center">
            <User size={15} className="text-brand-400" />
          </div>
          <h2 className="font-display font-semibold text-white">Perfil</h2>
        </div>

        <div className="mb-4">
          <label className="label" htmlFor="settings-email">E-mail</label>
          <input className="input opacity-50 cursor-not-allowed" id="settings-email" data-testid="settings-email" value={user?.email} disabled />
          <p className="text-xs text-slate-500 mt-1">O e-mail não pode ser alterado.</p>
        </div>

        <form onSubmit={handleSaveName} className="space-y-4">
          <div>
            <label className="label" htmlFor="settings-name">Nome</label>
            <input className="input" id="settings-name" data-testid="settings-name" required value={name} onChange={e => setName(e.target.value)} />
          </div>
          <button type="submit" data-testid="settings-save-name" className="btn-primary flex items-center gap-2" disabled={loading}>
            {loading ? <Spinner size="sm" /> : <Save size={15} />}
            Salvar nome
          </button>
        </form>
      </div>

      {/* Alertas por e-mail */}
      <div className="card p-5 animate-slide-up stagger-2">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
            <Bell size={15} className="text-amber-400" />
          </div>
          <h2 className="font-display font-semibold text-white">Alertas por e-mail</h2>
        </div>

        {/* Título de cada toggle como texto direto do span do label:
            é esse texto que nomeia o checkbox para leitor de tela. */}
        <label className="flex items-start gap-3 cursor-pointer" htmlFor="alert-budget-toggle">
          <input type="checkbox" id="alert-budget-toggle" data-testid="alert-budget-toggle"
            className="mt-1 h-4 w-4 accent-emerald-500"
            checked={budgetAlerts} disabled={alertsLoading || alertsSaving}
            onChange={handleToggleAlert('budgetAlertsEnabled', setBudgetAlerts, 'orçamento')} />
          <span className="text-sm text-white">
            Orçamentos
            <span className="block text-xs text-slate-500 mt-0.5">
              Avisar por e-mail quando o gasto de uma categoria chegar a 80%
              do orçamento do mês e quando atingir o limite. Um aviso por
              categoria e faixa em cada mês, sem repetição.
            </span>
          </span>
          {(alertsLoading || alertsSaving) && <Spinner size="sm" />}
        </label>

        <label className="flex items-start gap-3 cursor-pointer mt-5" htmlFor="alert-recurring-toggle">
          <input type="checkbox" id="alert-recurring-toggle" data-testid="alert-recurring-toggle"
            className="mt-1 h-4 w-4 accent-emerald-500"
            checked={recurringAlerts} disabled={alertsLoading || alertsSaving}
            onChange={handleToggleAlert('recurringAlertsEnabled', setRecurringAlerts, 'recorrentes')} />
          <span className="text-sm text-white">
            Recorrentes vencendo
            <span className="block text-xs text-slate-500 mt-0.5">
              Avisar por e-mail quando um lançamento recorrente estiver
              para vencer, com até 2 dias de antecedência. Se vários
              vencerem juntos, chega um e-mail só listando todos.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-3 cursor-pointer mt-5" htmlFor="alert-monthly-summary-toggle">
          <input type="checkbox" id="alert-monthly-summary-toggle" data-testid="alert-monthly-summary-toggle"
            className="mt-1 h-4 w-4 accent-emerald-500"
            checked={monthlySummary} disabled={alertsLoading || alertsSaving}
            onChange={handleToggleAlert('monthlySummaryEnabled', setMonthlySummary, 'resumo mensal')} />
          <span className="text-sm text-white">
            Resumo mensal
            <span className="block text-xs text-slate-500 mt-0.5">
              Receber por e-mail, no começo de cada mês, o fechamento do
              mês anterior: receitas, despesas, saldo e as categorias
              que mais pesaram. Mês sem movimento não gera e-mail.
            </span>
          </span>
        </label>
      </div>

      {/* Password */}
      <div className="card p-5 animate-slide-up stagger-3">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center">
            <Lock size={15} className="text-purple-400" />
          </div>
          <h2 className="font-display font-semibold text-white">Alterar senha</h2>
        </div>

        <form onSubmit={handleSavePassword} className="space-y-4">
          {/* Senha atual primeiro: é a confirmação de identidade que
              a API exige antes de aceitar a nova senha. */}
          <div>
            <label className="label" htmlFor="current-password">Senha atual</label>
            <input className="input" id="current-password" type="password" required
              autoComplete="current-password"
              value={currentPassword} onChange={e => setCurrentPassword(e.target.value)}
              placeholder="Sua senha de hoje" />
          </div>
          <div>
            <label className="label" htmlFor="new-password">Nova senha</label>
            <input className="input" id="new-password" type="password" required minLength={8}
              autoComplete="new-password"
              value={password} onChange={e => setPassword(e.target.value)}
              placeholder="Mínimo 8 caracteres" />
          </div>
          <div>
            <label className="label" htmlFor="confirm-password">Confirmar nova senha</label>
            <input className="input" id="confirm-password" type="password" required
              autoComplete="new-password"
              value={confirm} onChange={e => setConfirm(e.target.value)}
              placeholder="Repita a nova senha" />
          </div>
          <button type="submit" data-testid="settings-save-password" className="btn-primary flex items-center gap-2" disabled={loading}>
            {loading ? <Spinner size="sm" /> : <Save size={15} />}
            Alterar senha
          </button>
        </form>
      </div>
    </div>
  )
}
