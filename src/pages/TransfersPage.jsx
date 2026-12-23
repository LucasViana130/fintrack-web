import { useState, useEffect } from 'react'
import { Plus, Pencil, Trash2, Repeat, ArrowRight } from 'lucide-react'
import { transfersService } from '../services/transfers.service'
import TransferModal from '../components/modals/TransferModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import EmptyState from '../components/ui/EmptyState'
import Spinner from '../components/ui/Spinner'
import { formatCurrency, formatDate } from '../utils/format'
import { canWriteRole } from '../utils/accounts'
import toast from 'react-hot-toast'

export default function TransfersPage() {
  const [transfers, setTransfers] = useState([])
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
    try { setTransfers(await transfersService.list()) }
    catch (err) { toast.error(err.response?.data?.message || 'Erro ao carregar transferências') }
    finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  async function handleDelete() {
    setDelLoading(true)
    try {
      await transfersService.remove(deleting.id)
      toast.success('Transferência excluída!')
      setDeleting(null)
      void load()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao excluir transferência')
    } finally { setDelLoading(false) }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-in">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Transferências</h1>
          <p className="text-slate-500 text-sm mt-0.5">Movimentações entre contas, sem virar receita nem despesa</p>
        </div>
        <button className="btn-primary flex items-center gap-2" data-testid="new-transfer-button" onClick={() => { setEditing(null); setShowModal(true) }}>
          <Plus size={16} /> Nova transferência
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
      ) : transfers.length === 0 ? (
        <div className="card">
          <EmptyState icon={Repeat} title="Nenhuma transferência registrada"
            description="Transfira entre contas, por exemplo da conta corrente para a poupança, sem afetar seus relatórios."
            action={<button className="btn-primary flex items-center gap-2 text-sm" onClick={() => setShowModal(true)}><Plus size={14}/>Nova transferência</button>} />
        </div>
      ) : (
        <div className="card divide-y divide-white/5">
          {transfers.map(t => (
            <div key={t.id} data-testid="transfer-row" className="flex items-center gap-4 p-4 group hover:bg-white/[0.02] transition-colors">
              <div className="w-10 h-10 rounded-xl bg-brand-500/10 flex items-center justify-center shrink-0">
                <Repeat size={16} className="text-brand-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-slate-200 flex items-center gap-1.5 truncate">
                  {t.fromAccountName}
                  <ArrowRight size={13} className="text-slate-500 shrink-0" aria-hidden="true" />
                  {t.toAccountName}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {formatDate(t.date)}{t.description ? ` · ${t.description}` : ''}
                </p>
              </div>
              <p className="font-display font-bold text-slate-200">{formatCurrency(t.amount)}</p>
              {/* Editar/excluir exige editor nos dois lados; o lado
                  mascarado ("Conta externa") não escreve. */}
              {canWriteRole(t.fromAccountRole) && canWriteRole(t.toAccountRole) && (
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button className="btn-ghost p-1.5 rounded-lg text-sm" aria-label={`Editar transferência de ${t.fromAccountName} para ${t.toAccountName}`} data-testid="transfer-edit-button" onClick={() => { setEditing(t); setShowModal(true) }}>
                  <Pencil size={14} />
                </button>
                <button className="btn-ghost p-1.5 rounded-lg hover:text-red-400 text-sm" aria-label={`Excluir transferência de ${t.fromAccountName} para ${t.toAccountName}`} data-testid="transfer-delete-button" onClick={() => setDeleting(t)}>
                  <Trash2 size={14} />
                </button>
              </div>
              )}
            </div>
          ))}
        </div>
      )}

      <TransferModal open={showModal} onClose={() => { setShowModal(false); setEditing(null) }}
        onSuccess={load} transfer={editing} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={handleDelete}
        loading={delLoading} title="Excluir transferência"
        message={`Tem certeza que deseja excluir a transferência de ${formatCurrency(deleting?.amount)} de "${deleting?.fromAccountName}" para "${deleting?.toAccountName}"? Os saldos das duas contas serão recalculados.`} />
    </div>
  )
}
