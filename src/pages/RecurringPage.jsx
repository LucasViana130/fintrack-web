import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, CalendarClock, Pause, Play } from 'lucide-react'
import { recurringService } from '../services/recurring.service'
import RecurringModal from '../components/modals/RecurringModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import EmptyState from '../components/ui/EmptyState'
import Spinner from '../components/ui/Spinner'
import { formatCurrency, formatDate } from '../utils/format'
import { canWriteRole } from '../utils/accounts'
import toast from 'react-hot-toast'

// Página das regras recorrentes. Listar aqui (e listar transações)
// é o que dispara, no servidor, a geração dos lançamentos vencidos:
// não há agendador, porque a API gratuita hiberna sem uso. Para o
// usuário o efeito é o mesmo — ao abrir o app, está tudo lançado.
export default function RecurringPage() {
  const [items, setItems]         = useState([])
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
    try { setItems(await recurringService.list()) }
    catch (err) { toast.error(err.response?.data?.message || 'Erro ao carregar recorrentes') }
    finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  async function handleDelete() {
    setDelLoading(true)
    try {
      await recurringService.remove(deleting.id)
      toast.success('Recorrente excluída! Os lançamentos já gerados foram mantidos.')
      setDeleting(null)
      void load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao excluir recorrente')
    } finally { setDelLoading(false) }
  }

  // Pausar/reativar reenvia a regra inteira com o active invertido,
  // que é o contrato do PUT da API.
  async function toggleActive(item) {
    try {
      await recurringService.update(item.id, {
        accountId: item.accountId,
        categoryId: item.categoryId,
        type: item.type,
        amount: item.amount,
        description: item.description,
        dayOfMonth: item.dayOfMonth,
        startMonth: item.startMonth,
        active: !item.active,
      })
      toast.success(item.active ? 'Recorrente pausada.' : 'Recorrente reativada!')
      void load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao atualizar recorrente')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-in">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Recorrentes</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Os lançamentos são gerados automaticamente quando vencem, ao abrir o app.
          </p>
        </div>
        <button className="btn-primary flex items-center gap-2" data-testid="new-recurring-button"
          onClick={() => { setEditing(null); setShowModal(true) }}>
          <Plus size={16} /> Nova recorrente
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState icon={CalendarClock} title="Nenhuma recorrente cadastrada"
            description="Cadastre salário, aluguel ou assinaturas uma única vez e o lançamento de cada mês aparece sozinho no dia escolhido."
            action={<button className="btn-primary flex items-center gap-2 text-sm" onClick={() => setShowModal(true)}><Plus size={14}/>Nova recorrente</button>} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map(item => (
            <div key={item.id} data-testid="recurring-card"
              className={`card p-5 group ${item.active ? '' : 'opacity-60'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-200 truncate">
                    {item.description || item.categoryName}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {item.categoryName} · {item.accountName}
                    {item.accountRole && item.accountRole !== 'OWNER' ? ' (compartilhada)' : ''}
                    {' '}· todo dia {item.dayOfMonth}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className={`font-display font-bold ${item.type === 'INCOME' ? 'text-emerald-400' : 'text-red-400'}`}>
                    {item.type === 'INCOME' ? '+' : '−'} {formatCurrency(item.amount)}
                  </span>
                  {/* Leitor vê a regra, mas não pausa/edita/exclui. */}
                  {canWriteRole(item.accountRole) && (
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button className="btn-ghost p-1.5 rounded-lg text-sm"
                      aria-label={item.active ? `Pausar ${item.description || item.categoryName}` : `Reativar ${item.description || item.categoryName}`}
                      data-testid="recurring-toggle-button" onClick={() => toggleActive(item)}>
                      {item.active ? <Pause size={14} /> : <Play size={14} />}
                    </button>
                    <button className="btn-ghost p-1.5 rounded-lg text-sm"
                      aria-label={`Editar ${item.description || item.categoryName}`}
                      data-testid="recurring-edit-button"
                      onClick={() => { setEditing(item); setShowModal(true) }}>
                      <Pencil size={14} />
                    </button>
                    <button className="btn-ghost p-1.5 rounded-lg hover:text-red-400 text-sm"
                      aria-label={`Excluir ${item.description || item.categoryName}`}
                      data-testid="recurring-delete-button" onClick={() => setDeleting(item)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                  )}
                </div>
              </div>
              <p className="text-xs text-slate-500 mt-3">
                {item.active
                  ? <>Próximo lançamento: <span className="text-slate-300 font-medium">{formatDate(item.nextOccurrence)}</span></>
                  : <span className="text-amber-400 font-medium">Pausada — não gera novos lançamentos</span>}
              </p>
            </div>
          ))}
        </div>
      )}

      <RecurringModal open={showModal} onClose={() => { setShowModal(false); setEditing(null) }}
        onSuccess={load} recurring={editing} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={handleDelete}
        loading={delLoading} title="Excluir recorrente"
        message={`Tem certeza que deseja excluir "${deleting?.description || deleting?.categoryName}"? Os lançamentos já gerados serão mantidos.`} />
    </div>
  )
}
