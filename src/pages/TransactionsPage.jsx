import { useState, useEffect, useCallback } from 'react'
import { Plus, Search, Filter, Pencil, Trash2, ArrowLeftRight, Download } from 'lucide-react'
import { transactionsService } from '../services/transactions.service'
import { categoriesService } from '../services/categories.service'
import { accountsService } from '../services/accounts.service'
import TransactionModal from '../components/modals/TransactionModal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import Modal from '../components/ui/Modal'
import EmptyState from '../components/ui/EmptyState'
import Spinner from '../components/ui/Spinner'
import { formatCurrency, formatDate, firstDayOfMonth, lastDayOfMonth } from '../utils/format'
import { accountOptionLabel, canWriteRole } from '../utils/accounts'
import toast from 'react-hot-toast'
import clsx from 'clsx'

// A descrição da parcela já vem do servidor com o sufixo "(i/N)";
// na tela o selo ao lado mostra isso, então o sufixo sai do texto
// para não aparecer duplicado.
function displayDescription(t) {
  if (!t.description) return '—'
  if (!t.installmentGroupId) return t.description
  const suffix = t.description.match(/\(\d+\/\d+\)$/)
  if (!suffix) return t.description
  // Corta o sufixo e os espaços que vinham antes dele.
  return t.description.slice(0, suffix.index).trimEnd() || '—'
}

// Autoria na conta compartilhada: quem lançou importa quando não é
// só você no extrato. Na conta própria, mostrar seria ruído.
function CreatedBy({ transaction }) {
  if (!transaction.createdByName || transaction.accountRole === 'OWNER'
      || !transaction.accountRole) return null
  return (
    <span data-testid="transaction-created-by" className="text-xs text-slate-500">
      {' '}· por {transaction.createdByName}
    </span>
  )
}

function InstallmentBadge({ transaction }) {
  if (!transaction.installmentGroupId) return null
  return (
    <span data-testid="installment-badge"
      className="ml-2 inline-flex items-center rounded-md bg-sky-500/15 text-sky-400 border border-sky-500/30 px-1.5 py-0.5 text-[11px] font-medium align-middle">
      {transaction.installmentNumber}/{transaction.installmentTotal}
    </span>
  )
}

export default function TransactionsPage() {
  const [transactions, setTrans] = useState([])
  const [categories, setCategories] = useState([])
  const [accounts, setAccounts]   = useState([])
  const [loading, setLoading]     = useState(true)
  const [page, setPage]           = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing]     = useState(null)
  const [deleting, setDeleting]   = useState(null)
  const [delLoading, setDelLoading] = useState(false)
  const [filters, setFilters]     = useState({
    type: '', categoryId: '', accountId: '',
    startDate: firstDayOfMonth(), endDate: lastDayOfMonth()
  })

  // O erro de carregamento é tratado aqui dentro, com toast, então
  // quem chama não precisa esperar a promessa: o void nos chamadores
  // marca isso como intencional, e não como promessa esquecida.
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page, size: 10 }
      if (filters.type)       params.type = filters.type
      if (filters.categoryId) params.categoryId = filters.categoryId
      if (filters.accountId)  params.accountId = filters.accountId
      if (filters.startDate)  params.startDate = filters.startDate
      if (filters.endDate)    params.endDate = filters.endDate
      const data = await transactionsService.list(params)
      setTrans(data.content || [])
      setTotalPages(data.totalPages || 0)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao carregar transações')
    } finally { setLoading(false) }
  }, [page, filters])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    // Sem o catch, uma falha aqui viraria rejeição não tratada e os
    // selects de filtro ficariam vazios sem explicação.
    Promise.all([categoriesService.list(), accountsService.list()])
      .then(([cats, accs]) => { setCategories(cats); setAccounts(accs) })
      .catch(() => toast.error('Erro ao carregar contas e categorias'))
  }, [])

  // scope: 'one' apaga só a parcela clicada; 'group' apaga o
  // parcelamento inteiro. Transação comum usa sempre 'one'.
  async function handleDelete(scope = 'one') {
    setDelLoading(true)
    try {
      if (scope === 'group') {
        await transactionsService.deleteInstallmentGroup(deleting.installmentGroupId)
        toast.success('Parcelamento deletado!')
      } else {
        await transactionsService.delete(deleting.id)
        toast.success('Transação deletada!')
      }
      setDeleting(null)
      void load()
    } catch { toast.error('Erro ao deletar') }
    finally { setDelLoading(false) }
  }

  function setFilter(k, v) { setFilters(f => ({ ...f, [k]: v })); setPage(0) }

  // Exporta em CSV tudo que os filtros atuais pegam (não só a
  // página visível). O erro do servidor vem como blob, porque a
  // chamada espera arquivo: lê o JSON de dentro dele para mostrar
  // a mensagem de verdade (ex.: exportação grande demais).
  const [exporting, setExporting] = useState(false)
  async function handleExport() {
    setExporting(true)
    try {
      const params = {}
      if (filters.type)       params.type = filters.type
      if (filters.categoryId) params.categoryId = filters.categoryId
      if (filters.accountId)  params.accountId = filters.accountId
      if (filters.startDate)  params.startDate = filters.startDate
      if (filters.endDate)    params.endDate = filters.endDate
      await transactionsService.exportCsv(params)
      toast.success('CSV exportado!')
    } catch (error) {
      let message = 'Erro ao exportar'
      try {
        const text = await error.response?.data?.text()
        message = JSON.parse(text).message || message
      } catch { /* mantém a mensagem genérica */ }
      toast.error(message)
    } finally { setExporting(false) }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-in">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Transações</h1>
          <p className="text-slate-500 text-sm mt-0.5">Gerencie suas receitas e despesas</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn-secondary flex items-center gap-2"
            data-testid="export-csv-button" onClick={handleExport} disabled={exporting}>
            <Download size={16} /> {exporting ? 'Exportando...' : 'Exportar CSV'}
          </button>
          <button className="btn-primary flex items-center gap-2" data-testid="new-transaction-button" onClick={() => { setEditing(null); setShowModal(true) }}>
            <Plus size={16} /> Nova transação
          </button>
        </div>
      </div>

      <div className="card p-4 animate-fade-in">
        <div className="grid grid-cols-1 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <div>
            <label className="label text-xs" htmlFor="filter-type">Tipo</label>
            <select className="input text-sm py-2" id="filter-type" data-testid="filter-type" value={filters.type} onChange={e => setFilter('type', e.target.value)}>
              <option value="">Todos</option>
              <option value="INCOME">Receitas</option>
              <option value="EXPENSE">Despesas</option>
            </select>
          </div>
          <div>
            <label className="label text-xs" htmlFor="filter-category">Categoria</label>
            <select className="input text-sm py-2" id="filter-category" data-testid="filter-category" value={filters.categoryId} onChange={e => setFilter('categoryId', e.target.value)}>
              <option value="">Todas</option>
              {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label text-xs" htmlFor="filter-account">Conta</label>
            <select className="input text-sm py-2" id="filter-account" data-testid="filter-account" value={filters.accountId} onChange={e => setFilter('accountId', e.target.value)}>
              <option value="">Todas</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{accountOptionLabel(a)}</option>)}
            </select>
          </div>
          <div>
            <label className="label text-xs" htmlFor="filter-start-date">De</label>
            <input className="input text-sm py-2" id="filter-start-date" data-testid="filter-start-date" type="date" value={filters.startDate}
              onChange={e => setFilter('startDate', e.target.value)} />
          </div>
          <div>
            <label className="label text-xs" htmlFor="filter-end-date">Até</label>
            <input className="input text-sm py-2" id="filter-end-date" data-testid="filter-end-date" type="date" value={filters.endDate}
              onChange={e => setFilter('endDate', e.target.value)} />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden animate-fade-in">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Spinner size="lg" /></div>
        ) : transactions.length === 0 ? (
          <EmptyState icon={ArrowLeftRight} title="Nenhuma transação encontrada"
            description="Tente ajustar os filtros ou registre uma nova transação."
            action={<button className="btn-primary flex items-center gap-2 text-sm" onClick={() => setShowModal(true)}><Plus size={14}/>Nova transação</button>} />
        ) : (
          <>
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full min-w-max">
                <thead>
                  <tr className="border-b border-white/5">
                    {[ 'Data', 'Descrição', 'Conta', 'Categoria', 'Tipo', 'Valor', '' ].map(h => (
                      <th key={h} className="text-left text-xs font-medium text-slate-500 px-4 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {transactions.map(t => (
                    <tr key={t.id} data-testid="transaction-row" className="hover:bg-white/2 transition-colors group">
                      <td className="px-4 py-3 text-sm text-slate-400 font-mono">{formatDate(t.date)}</td>
                      <td className="px-4 py-3 text-sm text-slate-200 max-w-xs truncate">{displayDescription(t)}<InstallmentBadge transaction={t} /><CreatedBy transaction={t} /></td>
                      <td className="px-4 py-3 text-sm text-slate-400">{t.account?.name}</td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-1.5 text-sm text-slate-300">
                          <span className="w-2 h-2 rounded-full flex-shrink-0"
                            style={{ backgroundColor: t.category?.color || '#64748b' }} />
                          {t.category?.name}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {t.type === 'INCOME'
                          ? <span className="badge-income">Receita</span>
                          : <span className="badge-expense">Despesa</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={clsx('text-sm font-semibold', t.type === 'INCOME' ? 'text-emerald-400' : 'text-red-400')}>
                          {t.type === 'INCOME' ? '+' : '-'}{formatCurrency(t.amount)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {/* Leitor não vê editar/excluir (o backend
                            também recusa com 403). */}
                        {canWriteRole(t.accountRole) && (
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button className="btn-ghost p-1.5 rounded-lg" aria-label={`Editar transação ${t.description || t.id}`} data-testid="transaction-edit-button" onClick={() => { setEditing(t); setShowModal(true) }}>
                            <Pencil size={14} />
                          </button>
                          <button className="btn-ghost p-1.5 rounded-lg hover:text-red-400" aria-label={`Excluir transação ${t.description || t.id}`} data-testid="transaction-delete-button" onClick={() => setDeleting(t)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="sm:hidden space-y-3">
              {transactions.map(t => (
                <div key={t.id} data-testid="transaction-row" className="card p-4">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs text-slate-400 font-mono">{formatDate(t.date)}</p>
                    <span className={clsx('text-sm font-semibold', t.type === 'INCOME' ? 'text-emerald-400' : 'text-red-400')}>
                      {t.type === 'INCOME' ? '+' : '-'}{formatCurrency(t.amount)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-200 truncate mb-1">{displayDescription(t)}<InstallmentBadge transaction={t} /><CreatedBy transaction={t} /></p>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: t.category?.color || '#64748b' }} />
                      {t.category?.name} · {t.account?.name}
                    </span>
                    {canWriteRole(t.accountRole) && (
                    <div className="flex items-center gap-1">
                      <button className="btn-ghost p-1" aria-label={`Editar transação ${t.description || t.id}`} data-testid="transaction-edit-button" onClick={() => { setEditing(t); setShowModal(true) }}>
                        <Pencil size={12} />
                      </button>
                      <button className="btn-ghost p-1 hover:text-red-400" aria-label={`Excluir transação ${t.description || t.id}`} data-testid="transaction-delete-button" onClick={() => setDeleting(t)}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 py-4 border-t border-white/5">
            <button className="btn-secondary text-sm px-3 py-1.5" disabled={page === 0} onClick={() => setPage(p => p - 1)}>← Anterior</button>
            <span className="text-sm text-slate-500">{page + 1} / {totalPages}</span>
            <button className="btn-secondary text-sm px-3 py-1.5" disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>Próximo →</button>
          </div>
        )}
      </div>

      <TransactionModal open={showModal} onClose={() => { setShowModal(false); setEditing(null) }}
        onSuccess={load} transaction={editing} />
      {deleting?.installmentGroupId ? (
        <Modal open onClose={() => setDeleting(null)} title="Deletar parcela" size="sm">
          <p className="text-slate-400 text-sm mb-6">
            Esta é a parcela {deleting.installmentNumber} de {deleting.installmentTotal} de{' '}
            {formatCurrency(deleting.amount)}. Quer deletar só esta parcela ou o parcelamento
            inteiro? Esta ação não pode ser desfeita.
          </p>
          <div className="flex flex-col gap-2">
            <button className="btn-danger" data-testid="delete-installment-group"
              onClick={() => handleDelete('group')} disabled={delLoading}>
              Deletar todas as {deleting.installmentTotal} parcelas
            </button>
            <button className="btn-secondary" data-testid="delete-installment-one"
              onClick={() => handleDelete('one')} disabled={delLoading}>
              Deletar só esta parcela
            </button>
            <button className="btn-ghost" data-testid="confirm-dialog-cancel"
              onClick={() => setDeleting(null)} disabled={delLoading}>
              Cancelar
            </button>
          </div>
        </Modal>
      ) : (
        <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => handleDelete('one')}
          loading={delLoading} title="Deletar transação"
          message={`Tem certeza que deseja deletar esta transação de ${formatCurrency(deleting?.amount)}? Esta ação não pode ser desfeita.`} />
      )}
    </div>
  )
}