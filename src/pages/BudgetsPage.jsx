import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, Target } from 'lucide-react'
import { budgetsService } from '../services/budgets.service'
import BudgetModal from '../components/modals/BudgetModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import EmptyState from '../components/ui/EmptyState'
import Spinner from '../components/ui/Spinner'
import { formatCurrency } from '../utils/format'
import toast from 'react-hot-toast'

// Cor da barra conforme o quanto do limite já foi usado: verde no
// controle, amarelo chegando perto (a partir de 80%) e vermelho
// quando o limite estourou. O percentual vem pronto da API; aqui só
// decidimos a cor e travamos a largura da barra em 100% para ela
// não vazar do card quando o gasto passa do limite.
function barColor(percentageUsed) {
  if (percentageUsed > 100) return 'bg-red-500'
  if (percentageUsed >= 80) return 'bg-amber-400'
  return 'bg-emerald-500'
}

function formatPercentage(percentageUsed) {
  return `${Number(percentageUsed).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`
}

export default function BudgetsPage() {
  const [budgets, setBudgets]     = useState([])
  const [loading, setLoading]     = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing]     = useState(null)
  const [deleting, setDeleting]   = useState(null)
  const [delLoading, setDelLoading] = useState(false)

  // O erro de carregamento é tratado aqui dentro, com toast, então
  // quem chama não precisa esperar a promessa: o void nos chamadores
  // marca isso como intencional, e não como promessa esquecida.
  async function load() {
    setLoading(true)
    try { setBudgets(await budgetsService.list()) }
    catch (err) { toast.error(err.response?.data?.message || 'Erro ao carregar orçamentos') }
    finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  async function handleDelete() {
    setDelLoading(true)
    try {
      await budgetsService.remove(deleting.id)
      toast.success('Orçamento excluído!')
      setDeleting(null)
      void load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao excluir orçamento')
    } finally { setDelLoading(false) }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-in">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Orçamentos</h1>
          <p className="text-slate-500 text-sm mt-0.5">Limites mensais por categoria, com o gasto do mês atual</p>
        </div>
        <button className="btn-primary flex items-center gap-2" data-testid="new-budget-button" onClick={() => { setEditing(null); setShowModal(true) }}>
          <Plus size={16} /> Novo orçamento
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
      ) : budgets.length === 0 ? (
        <div className="card">
          <EmptyState icon={Target} title="Nenhum orçamento definido"
            description="Defina um limite mensal para uma categoria de despesa, como Alimentação ou Transporte, e acompanhe a barra encher ao longo do mês."
            action={<button className="btn-primary flex items-center gap-2 text-sm" onClick={() => setShowModal(true)}><Plus size={14}/>Novo orçamento</button>} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {budgets.map(b => (
            <div key={b.id} data-testid="budget-card" className="card p-5 group">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-200 truncate">{b.categoryName}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {formatCurrency(b.spentThisMonth)} de {formatCurrency(b.monthlyLimit)} este mês
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className={`font-display font-bold ${b.percentageUsed > 100 ? 'text-red-400' : b.percentageUsed >= 80 ? 'text-amber-400' : 'text-slate-200'}`}>
                    {formatPercentage(b.percentageUsed)}
                  </span>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button className="btn-ghost p-1.5 rounded-lg text-sm" aria-label={`Editar orçamento de ${b.categoryName}`} data-testid="budget-edit-button" onClick={() => { setEditing(b); setShowModal(true) }}>
                      <Pencil size={14} />
                    </button>
                    <button className="btn-ghost p-1.5 rounded-lg hover:text-red-400 text-sm" aria-label={`Excluir orçamento de ${b.categoryName}`} data-testid="budget-delete-button" onClick={() => setDeleting(b)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="h-2.5 rounded-full bg-white/5 mt-4 overflow-hidden" role="progressbar"
                aria-valuenow={Math.min(Math.round(b.percentageUsed), 100)} aria-valuemin={0} aria-valuemax={100}
                aria-label={`Uso do orçamento de ${b.categoryName}`}>
                <div className={`h-full rounded-full transition-all ${barColor(b.percentageUsed)}`}
                  style={{ width: `${Math.min(b.percentageUsed, 100)}%` }} />
              </div>

              <p className="text-xs mt-2.5">
                {b.remaining >= 0 ? (
                  <span className="text-slate-500">Restam <span className="text-slate-300 font-medium">{formatCurrency(b.remaining)}</span> até o limite</span>
                ) : (
                  <span className="text-red-400 font-medium">{formatCurrency(Math.abs(b.remaining))} acima do limite</span>
                )}
              </p>
            </div>
          ))}
        </div>
      )}

      <BudgetModal open={showModal} onClose={() => { setShowModal(false); setEditing(null) }}
        onSuccess={load} budget={editing} budgets={budgets} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={handleDelete}
        loading={delLoading} title="Excluir orçamento"
        message={`Tem certeza que deseja excluir o orçamento de "${deleting?.categoryName}"? As transações da categoria não são afetadas.`} />
    </div>
  )
}
