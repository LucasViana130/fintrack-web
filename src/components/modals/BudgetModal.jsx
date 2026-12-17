import { useState, useEffect } from 'react'
import Modal from '../ui/Modal'
import Spinner from '../ui/Spinner'
import { budgetsService } from '../../services/budgets.service'
import { categoriesService } from '../../services/categories.service'
import toast from 'react-hot-toast'

const EMPTY = { categoryId: '', monthlyLimit: '' }

// Modal de criar/editar orçamento. Recebe os orçamentos existentes
// para esconder do select as categorias que já têm orçamento: a API
// rejeitaria o duplicado, mas nem oferecer a opção é mais gentil.
// Na edição, a categoria do próprio orçamento continua disponível.
export default function BudgetModal({ open, onClose, onSuccess, budget, budgets }) {
  const [form, setForm]             = useState(EMPTY)
  const [categories, setCategories] = useState([])
  const [loading, setLoading]       = useState(false)

  useEffect(() => {
    if (!open) return
    categoriesService.list().then(all => {
      // Orçamento limita gasto, então só categoria de despesa entra.
      setCategories(all.filter(c => c.type === 'EXPENSE'))
    })
      .catch(() => toast.error('Erro ao carregar categorias'))
  }, [open])

  useEffect(() => {
    if (budget) {
      setForm({ categoryId: budget.categoryId || '', monthlyLimit: budget.monthlyLimit })
    } else {
      setForm(EMPTY)
    }
  }, [budget, open])

  const budgetedCategoryIds = new Set((budgets || []).map(b => b.categoryId))
  const availableCategories = categories.filter(c =>
    !budgetedCategoryIds.has(c.id) || c.id === budget?.categoryId)

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      const payload = {
        categoryId: +form.categoryId,
        monthlyLimit: Number.parseFloat(form.monthlyLimit),
      }
      if (budget) {
        await budgetsService.update(budget.id, payload)
        toast.success('Orçamento atualizado!')
      } else {
        await budgetsService.create(payload)
        toast.success('Orçamento criado!')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao salvar orçamento')
    } finally {
      setLoading(false)
    }
  }

  function set(key, val) { setForm(f => ({ ...f, [key]: val })) }

  return (
    <Modal open={open} onClose={onClose} title={budget ? 'Editar Orçamento' : 'Novo Orçamento'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="budget-category">Categoria de despesa</label>
          <select className="input" id="budget-category" data-testid="budget-category" required
            value={form.categoryId} onChange={e => set('categoryId', e.target.value)}>
            <option value="">Selecione a categoria</option>
            {availableCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {!budget && availableCategories.length === 0 && categories.length > 0 && (
            <p className="text-xs text-slate-500 mt-1.5">
              Todas as categorias de despesa já têm orçamento.
            </p>
          )}
        </div>

        <div>
          <label className="label" htmlFor="budget-monthly-limit">Limite mensal (R$)</label>
          <input className="input" id="budget-monthly-limit" data-testid="budget-monthly-limit"
            type="number" step="0.01" min="0.01" required
            value={form.monthlyLimit} onChange={e => set('monthlyLimit', e.target.value)}
            placeholder="0,00" />
          <p className="text-xs text-slate-500 mt-1.5">
            Vale para todo mês: a barra mostra quanto já foi gasto no mês atual.
          </p>
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" className="btn-secondary flex-1" data-testid="budget-cancel" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-primary flex-1 flex items-center justify-center gap-2" data-testid="budget-submit" disabled={loading}>
            {loading && <Spinner size="sm" />}
            {budget ? 'Salvar' : 'Criar orçamento'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
