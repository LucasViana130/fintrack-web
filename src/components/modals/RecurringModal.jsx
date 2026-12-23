import { useState, useEffect } from 'react'
import Modal from '../ui/Modal'
import Spinner from '../ui/Spinner'
import { recurringService } from '../../services/recurring.service'
import { accountsService } from '../../services/accounts.service'
import { categoriesService } from '../../services/categories.service'
import { accountOptionLabel, isSharedWithMe, writableAccounts } from '../../utils/accounts'
import toast from 'react-hot-toast'

const EMPTY = {
  type: 'EXPENSE', accountId: '', categoryId: '', amount: '',
  description: '', dayOfMonth: '', startMonth: '',
}

// Modal de criar/editar recorrente. O select de categoria é filtrado
// pelo tipo escolhido (receita só aceita categoria de receita e
// vice-versa), que é a mesma regra que a API valida — filtrar aqui
// evita o erro em vez de só mostrá-lo depois.
export default function RecurringModal({ open, onClose, onSuccess, recurring }) {
  const [form, setForm]             = useState(EMPTY)
  const [accounts, setAccounts]     = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading]       = useState(false)

  useEffect(() => {
    if (!open) return
    // Buscas independentes: se uma falhar, a outra ainda preenche o
    // seu select, e o toast explica o select que ficou vazio.
    // Seletor de escrita: conta só-leitura nem aparece. As
    // categorias dependem da conta escolhida (efeito abaixo).
    accountsService.list()
      .then(accs => setAccounts(writableAccounts(accs)))
      .catch(() => toast.error('Erro ao carregar contas'))
  }, [open])

  // Categoria do livro-caixa da conta, como no modal de transação:
  // compartilhada comigo usa padrão + categorias do dono dela.
  useEffect(() => {
    if (!open) return
    const account = accounts.find(a => String(a.id) === String(form.accountId))
    categoriesService.list(isSharedWithMe(account) ? account.id : undefined)
      .then(cats => {
        setCategories(cats)
        setForm(f => (f.categoryId && !cats.some(c => String(c.id) === String(f.categoryId))
          ? { ...f, categoryId: '' }
          : f))
      })
      .catch(() => toast.error('Erro ao carregar categorias'))
  }, [open, form.accountId, accounts])

  useEffect(() => {
    if (recurring) {
      setForm({
        type: recurring.type,
        accountId: recurring.accountId || '',
        categoryId: recurring.categoryId || '',
        amount: recurring.amount,
        description: recurring.description || '',
        dayOfMonth: recurring.dayOfMonth,
        startMonth: recurring.startMonth || '',
      })
    } else {
      setForm(EMPTY)
    }
  }, [recurring, open])

  const availableCategories = categories.filter(c => c.type === form.type)

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      const payload = {
        accountId: +form.accountId,
        categoryId: +form.categoryId,
        type: form.type,
        amount: Number.parseFloat(form.amount),
        description: form.description || null,
        dayOfMonth: +form.dayOfMonth,
        // Sem mês inicial, a API assume o mês corrente.
        startMonth: form.startMonth || null,
        active: recurring ? recurring.active : true,
      }
      if (recurring) {
        await recurringService.update(recurring.id, payload)
        toast.success('Recorrente atualizada!')
      } else {
        await recurringService.create(payload)
        toast.success('Recorrente criada!')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao salvar recorrente')
    } finally {
      setLoading(false)
    }
  }

  function set(key, val) {
    setForm(f => {
      const next = { ...f, [key]: val }
      // Trocar o tipo invalida a categoria escolhida, que era do
      // outro tipo; limpa para não enviar combinação inválida.
      if (key === 'type') next.categoryId = ''
      return next
    })
  }

  return (
    <Modal open={open} onClose={onClose} title={recurring ? 'Editar Recorrente' : 'Nova Recorrente'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="recurring-type">Tipo</label>
          <select className="input" id="recurring-type" data-testid="recurring-type" required
            value={form.type} onChange={e => set('type', e.target.value)}>
            <option value="EXPENSE">Despesa</option>
            <option value="INCOME">Receita</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="recurring-account">Conta</label>
            <select className="input" id="recurring-account" data-testid="recurring-account" required
              value={form.accountId} onChange={e => set('accountId', e.target.value)}>
              <option value="">Selecione</option>
              {accounts.map(a => <option key={a.id} value={a.id}>{accountOptionLabel(a)}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="recurring-category">Categoria</label>
            <select className="input" id="recurring-category" data-testid="recurring-category" required
              value={form.categoryId} onChange={e => set('categoryId', e.target.value)}>
              <option value="">Selecione</option>
              {availableCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="recurring-amount">Valor (R$)</label>
            <input className="input" id="recurring-amount" data-testid="recurring-amount"
              type="number" step="0.01" min="0.01" required
              value={form.amount} onChange={e => set('amount', e.target.value)}
              placeholder="0,00" />
          </div>
          <div>
            <label className="label" htmlFor="recurring-day">Dia do mês</label>
            <input className="input" id="recurring-day" data-testid="recurring-day"
              type="number" min="1" max="31" required
              value={form.dayOfMonth} onChange={e => set('dayOfMonth', e.target.value)}
              placeholder="Ex.: 10" />
          </div>
        </div>
        <p className="text-xs text-slate-500 -mt-2">
          Dia 31 em mês mais curto cai no último dia do mês.
        </p>

        <div>
          <label className="label" htmlFor="recurring-description">Descrição</label>
          <input className="input" id="recurring-description" data-testid="recurring-description"
            type="text" maxLength={255}
            value={form.description} onChange={e => set('description', e.target.value)}
            placeholder="Ex.: Aluguel, Salário, Streaming" />
        </div>

        <div>
          <label className="label" htmlFor="recurring-start-month">Começar em</label>
          <input className="input" id="recurring-start-month" data-testid="recurring-start-month"
            type="month"
            value={form.startMonth} onChange={e => set('startMonth', e.target.value)} />
          <p className="text-xs text-slate-500 mt-1.5">
            Em branco começa neste mês. Um mês passado gera os lançamentos vencidos desde então.
          </p>
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" className="btn-secondary flex-1" data-testid="recurring-cancel" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-primary flex-1 flex items-center justify-center gap-2" data-testid="recurring-submit" disabled={loading}>
            {loading && <Spinner size="sm" />}
            {recurring ? 'Salvar' : 'Criar recorrente'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
