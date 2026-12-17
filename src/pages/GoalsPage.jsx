import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, PiggyBank } from 'lucide-react'
import { savingsGoalsService } from '../services/savings-goals.service'
import GoalModal from '../components/modals/GoalModal'
import GoalDepositModal from '../components/modals/GoalDepositModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import EmptyState from '../components/ui/EmptyState'
import Spinner from '../components/ui/Spinner'
import { formatCurrency, formatDate, formatPercentage } from '../utils/format'
import toast from 'react-hot-toast'

// Linha de prazo do card: só aparece quando a meta tem data alvo.
// O aporte mensal sugerido vem pronto da API (restante dividido
// pelos meses que faltam); aqui só escolhemos a frase conforme a
// situação — alcançada, vencida ou a caminho.
function deadlineText(goal) {
  if (!goal.targetDate) return null
  if (goal.remainingAmount <= 0) {
    return `Meta alcançada · prazo era ${formatDate(goal.targetDate)}`
  }
  if (goal.monthsRemaining === 0) {
    return `Prazo ${formatDate(goal.targetDate)} · guarde ${formatCurrency(goal.suggestedMonthlyAmount)} para fechar`
  }
  const meses = goal.monthsRemaining === 1 ? '1 mês' : `${goal.monthsRemaining} meses`
  return `Até ${formatDate(goal.targetDate)} · ${meses} · guarde ${formatCurrency(goal.suggestedMonthlyAmount)}/mês`
}

export default function GoalsPage() {
  const [goals, setGoals]         = useState([])
  const [loading, setLoading]     = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing]     = useState(null)
  const [depositing, setDepositing] = useState(null)
  const [deleting, setDeleting]   = useState(null)
  const [delLoading, setDelLoading] = useState(false)

  // O erro de carregamento é tratado aqui dentro, com toast, então
  // quem chama não precisa esperar a promessa: o void nos chamadores
  // marca isso como intencional, e não como promessa esquecida.
  async function load() {
    setLoading(true)
    try { setGoals(await savingsGoalsService.list()) }
    catch (err) { toast.error(err.response?.data?.message || 'Erro ao carregar metas') }
    finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  async function handleDelete() {
    setDelLoading(true)
    try {
      await savingsGoalsService.remove(deleting.id)
      toast.success('Meta excluída!')
      setDeleting(null)
      void load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao excluir meta')
    } finally { setDelLoading(false) }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-in">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Metas</h1>
          <p className="text-slate-500 text-sm mt-0.5">Objetivos de economia e quanto guardar por mês para chegar lá</p>
        </div>
        <button className="btn-primary flex items-center gap-2" data-testid="new-goal-button" onClick={() => { setEditing(null); setShowModal(true) }}>
          <Plus size={16} /> Nova meta
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
      ) : goals.length === 0 ? (
        <div className="card">
          <EmptyState icon={PiggyBank} title="Nenhuma meta definida"
            description="Defina um objetivo, como a entrada da casa ou uma viagem, e acompanhe a barra encher a cada aporte."
            action={<button className="btn-primary flex items-center gap-2 text-sm" onClick={() => setShowModal(true)}><Plus size={14}/>Nova meta</button>} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {goals.map(g => (
            <div key={g.id} data-testid="goal-card" className="card p-5 group">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-200 truncate">{g.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {formatCurrency(g.currentAmount)} de {formatCurrency(g.targetAmount)} guardados
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className={`font-display font-bold ${g.progressPercent >= 100 ? 'text-emerald-400' : 'text-slate-200'}`}>
                    {formatPercentage(g.progressPercent)}
                  </span>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button className="btn-ghost p-1.5 rounded-lg text-sm" aria-label={`Editar meta ${g.name}`} data-testid="goal-edit-button" onClick={() => { setEditing(g); setShowModal(true) }}>
                      <Pencil size={14} />
                    </button>
                    <button className="btn-ghost p-1.5 rounded-lg hover:text-red-400 text-sm" aria-label={`Excluir meta ${g.name}`} data-testid="goal-delete-button" onClick={() => setDeleting(g)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="h-2.5 rounded-full bg-white/5 mt-4 overflow-hidden" role="progressbar"
                aria-valuenow={Math.min(Math.round(g.progressPercent), 100)} aria-valuemin={0} aria-valuemax={100}
                aria-label={`Progresso da meta ${g.name}`}>
                <div className="h-full rounded-full transition-all bg-emerald-500"
                  style={{ width: `${Math.min(g.progressPercent, 100)}%` }} />
              </div>

              <div className="flex items-end justify-between gap-3 mt-2.5">
                <div className="text-xs space-y-0.5">
                  <p>
                    {g.remainingAmount > 0 ? (
                      <span className="text-slate-500">Faltam <span className="text-slate-300 font-medium">{formatCurrency(g.remainingAmount)}</span></span>
                    ) : (
                      <span className="text-emerald-400 font-medium">Meta alcançada</span>
                    )}
                  </p>
                  {deadlineText(g) && <p className="text-slate-500">{deadlineText(g)}</p>}
                </div>
                <button className="btn-secondary flex items-center gap-1.5 text-xs px-3 py-1.5 shrink-0"
                  data-testid="goal-deposit-button" aria-label={`Aportar na meta ${g.name}`}
                  onClick={() => setDepositing(g)}>
                  <PiggyBank size={14} /> Aportar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <GoalModal open={showModal} onClose={() => { setShowModal(false); setEditing(null) }}
        onSuccess={load} goal={editing} />
      <GoalDepositModal open={!!depositing} onClose={() => setDepositing(null)}
        onSuccess={load} goal={depositing} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={handleDelete}
        loading={delLoading} title="Excluir meta"
        message={`Tem certeza que deseja excluir a meta "${deleting?.name}"? O dinheiro guardado nas contas não é afetado, só o acompanhamento da meta.`} />
    </div>
  )
}
