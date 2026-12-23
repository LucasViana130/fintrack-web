import { useState, useEffect } from 'react'
import Modal from '../ui/Modal'
import Spinner from '../ui/Spinner'
import { transactionsService } from '../../services/transactions.service'
import { accountsService } from '../../services/accounts.service'
import { categoriesService } from '../../services/categories.service'
import { today, formatCurrency } from '../../utils/format'
import { accountOptionLabel, isSharedWithMe, writableAccounts } from '../../utils/accounts'
import toast from 'react-hot-toast'

const EMPTY = { accountId: '', categoryId: '', type: 'EXPENSE', amount: '', description: '', date: today(), installment: false, installments: 2 }

// Prévia da divisão, espelhando a regra do servidor: total em
// centavos, resto distribuído um centavo nas primeiras parcelas.
// Assim o que a tela promete é exatamente o que será criado.
function installmentPreview(totalAmount, installments) {
  const totalCents = Math.round(Number.parseFloat(totalAmount) * 100)
  if (!totalCents || totalCents <= 0 || !installments) return null
  const base = Math.floor(totalCents / installments)
  const remainder = totalCents % installments
  if (remainder === 0) return `${installments}x de ${formatCurrency(base / 100)}`
  return `${remainder}x de ${formatCurrency((base + 1) / 100)} e ${installments - remainder}x de ${formatCurrency(base / 100)}`
}

export default function TransactionModal({ open, onClose, onSuccess, transaction }) {
  const [form, setForm]           = useState(EMPTY)
  const [accounts, setAccounts]   = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading]     = useState(false)

  useEffect(() => {
    if (!open) return
    // Seletor de escrita: conta só-leitura nem aparece. As
    // categorias dependem da conta escolhida (ver efeito abaixo),
    // então aqui só as contas vêm.
    accountsService.list()
      .then(accs => setAccounts(writableAccounts(accs)))
      .catch(() => toast.error('Erro ao carregar contas'))
  }, [open])

  // Categoria pertence ao livro-caixa da conta: na conta
  // compartilhada comigo, as opções são padrão + as do dono dela;
  // na minha, padrão + as minhas. Trocar de conta recarrega a lista
  // e limpa a categoria se ela não existir na lista nova.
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
    // accounts entra só para achar a conta escolhida; recarregar
    // quando a lista chega é o comportamento certo ao abrir.
  }, [open, form.accountId, accounts])

  useEffect(() => {
    if (transaction) {
      setForm({
        accountId:   transaction.account?.id || '',
        categoryId:  transaction.category?.id || '',
        type:        transaction.type,
        amount:      transaction.amount,
        description: transaction.description || '',
        date:        transaction.date,
        installment: false,
        installments: 2,
      })
    } else {
      setForm(EMPTY)
    }
  }, [transaction, open])

  const filtered = categories.filter(c => c.type === form.type)

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      if (transaction) {
        const payload = {
          accountId: +form.accountId, categoryId: +form.categoryId, type: form.type,
          amount: Number.parseFloat(form.amount), description: form.description, date: form.date,
        }
        await transactionsService.update(transaction.id, payload)
        toast.success('Transação atualizada!')
      } else if (form.installment) {
        // No parcelado, o campo de valor é o TOTAL da compra e a data
        // é a da primeira parcela; quem divide é o servidor.
        await transactionsService.createInstallments({
          accountId: +form.accountId,
          categoryId: +form.categoryId,
          type: form.type,
          totalAmount: Number.parseFloat(form.amount),
          installments: +form.installments,
          description: form.description,
          firstDate: form.date,
        })
        toast.success(`Parcelamento registrado em ${form.installments}x!`)
      } else {
        const payload = {
          accountId: +form.accountId, categoryId: +form.categoryId, type: form.type,
          amount: Number.parseFloat(form.amount), description: form.description, date: form.date,
        }
        await transactionsService.create(payload)
        toast.success('Transação registrada!')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao salvar transação')
    } finally {
      setLoading(false)
    }
  }

  function set(key, val) { setForm(f => ({ ...f, [key]: val })) }

  return (
    <Modal open={open} onClose={onClose} title={transaction ? 'Editar Transação' : 'Nova Transação'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Tipo */}
        <div className="grid grid-cols-2 gap-2">
          {['EXPENSE','INCOME'].map(t => (
            <button key={t} type="button" data-testid={`transaction-type-${t}`} aria-pressed={form.type === t}
              className={`py-2.5 rounded-xl text-sm font-medium transition-all border ${
                form.type === t
                  ? t === 'INCOME'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : 'bg-red-500/15 text-red-400 border-red-500/30'
                  : 'bg-surface-100 text-slate-400 border-white/10 hover:border-white/20'
              }`}
              onClick={() => set('type', t)}
            >
              {t === 'INCOME' ? 'Receita' : 'Despesa'}
            </button>
          ))}
        </div>

        {/* Parcelado: só ao criar; editar uma parcela mexe só nela */}
        {!transaction && (
          <div className="flex items-center justify-between gap-3">
            <label className="label mb-0" htmlFor="transaction-installment">Parcelado</label>
            <input type="checkbox" id="transaction-installment" data-testid="transaction-installment"
              className="w-5 h-5 accent-emerald-500 cursor-pointer"
              checked={form.installment} onChange={e => set('installment', e.target.checked)} />
          </div>
        )}

        {/* Valor */}
        <div>
          <label className="label" htmlFor="transaction-amount">{form.installment ? 'Valor total (R$)' : 'Valor (R$)'}</label>
          <input className="input" id="transaction-amount" data-testid="transaction-amount" type="number" step="0.01" min="0.01" required
            value={form.amount} onChange={e => set('amount', e.target.value)} placeholder="0,00" />
        </div>

        {form.installment && !transaction && (
          <div>
            <label className="label" htmlFor="transaction-installments">Número de parcelas</label>
            <input className="input" id="transaction-installments" data-testid="transaction-installments"
              type="number" step="1" min="2" max="48" required
              value={form.installments} onChange={e => set('installments', e.target.value)} />
            {installmentPreview(form.amount, +form.installments) && (
              <p className="text-sm text-slate-400 mt-1.5" data-testid="transaction-installment-preview">
                {installmentPreview(form.amount, +form.installments)}
              </p>
            )}
          </div>
        )}

        {/* Conta */}
        <div>
          <label className="label" htmlFor="transaction-account">Conta</label>
          <select className="input" id="transaction-account" data-testid="transaction-account" required value={form.accountId} onChange={e => set('accountId', e.target.value)}>
            <option value="">Selecione a conta</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{accountOptionLabel(a)}</option>)}
          </select>
        </div>

        {/* Categoria */}
        <div>
          <label className="label" htmlFor="transaction-category">Categoria</label>
          <select className="input" id="transaction-category" data-testid="transaction-category" required value={form.categoryId} onChange={e => set('categoryId', e.target.value)}>
            <option value="">Selecione a categoria</option>
            {filtered.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        {/* Data */}
        <div>
          <label className="label" htmlFor="transaction-date">{form.installment ? 'Data da primeira parcela' : 'Data'}</label>
          <input className="input" id="transaction-date" data-testid="transaction-date" type="date" required
            value={form.date} onChange={e => set('date', e.target.value)}
            max={form.installment ? undefined : today()} />
        </div>

        {/* Descrição */}
        <div>
          <label className="label" htmlFor="transaction-description">Descrição (opcional)</label>
          <input className="input" id="transaction-description" data-testid="transaction-description" type="text"
            value={form.description} onChange={e => set('description', e.target.value)}
            placeholder="Ex: Supermercado, Salário..." />
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" className="btn-secondary flex-1" data-testid="transaction-cancel" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-primary flex-1 flex items-center justify-center gap-2" data-testid="transaction-submit" disabled={loading}>
            {loading && <Spinner size="sm" />}
            {transaction ? 'Salvar' : 'Registrar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
