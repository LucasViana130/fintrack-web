import { useState, useEffect } from 'react'
import Modal from '../ui/Modal'
import Spinner from '../ui/Spinner'
import { transfersService } from '../../services/transfers.service'
import { accountsService } from '../../services/accounts.service'
import { today } from '../../utils/format'
import { accountOptionLabel, writableAccounts } from '../../utils/accounts'
import toast from 'react-hot-toast'

const EMPTY = { fromAccountId: '', toAccountId: '', amount: '', description: '', date: today() }

export default function TransferModal({ open, onClose, onSuccess, transfer }) {
  const [form, setForm]         = useState(EMPTY)
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading]   = useState(false)

  useEffect(() => {
    if (!open) return
    // Transferir exige editor nos dois lados: conta só-leitura nem
    // aparece em nenhum dos seletores.
    accountsService.list().then(accs => setAccounts(writableAccounts(accs)))
      .catch(() => toast.error('Erro ao carregar contas'))
  }, [open])

  useEffect(() => {
    if (transfer) {
      setForm({
        fromAccountId: transfer.fromAccountId || '',
        toAccountId:   transfer.toAccountId || '',
        amount:        transfer.amount,
        description:   transfer.description || '',
        date:          transfer.date,
      })
    } else {
      setForm(EMPTY)
    }
  }, [transfer, open])

  async function handleSubmit(e) {
    e.preventDefault()
    // A API também rejeita origem igual ao destino, mas avisar aqui
    // evita uma ida ao servidor para um erro óbvio de preenchimento.
    if (form.fromAccountId === form.toAccountId) {
      toast.error('A conta de destino deve ser diferente da conta de origem.')
      return
    }
    setLoading(true)
    try {
      const payload = {
        ...form,
        amount: Number.parseFloat(form.amount),
        fromAccountId: +form.fromAccountId,
        toAccountId: +form.toAccountId,
      }
      if (transfer) {
        await transfersService.update(transfer.id, payload)
        toast.success('Transferência atualizada!')
      } else {
        await transfersService.create(payload)
        toast.success('Transferência registrada!')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao salvar transferência')
    } finally {
      setLoading(false)
    }
  }

  function set(key, val) { setForm(f => ({ ...f, [key]: val })) }

  return (
    <Modal open={open} onClose={onClose} title={transfer ? 'Editar Transferência' : 'Nova Transferência'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Origem */}
        <div>
          <label className="label" htmlFor="transfer-from-account">Conta de origem</label>
          <select className="input" id="transfer-from-account" data-testid="transfer-from-account" required value={form.fromAccountId} onChange={e => set('fromAccountId', e.target.value)}>
            <option value="">Selecione a conta de origem</option>
            {accounts.map(a => <option key={a.id} value={a.id}>{accountOptionLabel(a)}</option>)}
          </select>
        </div>

        {/* Destino: a conta de origem fica desabilitada aqui para
            nem dar a chance de escolher a mesma conta dos dois lados. */}
        <div>
          <label className="label" htmlFor="transfer-to-account">Conta de destino</label>
          <select className="input" id="transfer-to-account" data-testid="transfer-to-account" required value={form.toAccountId} onChange={e => set('toAccountId', e.target.value)}>
            <option value="">Selecione a conta de destino</option>
            {accounts.map(a => (
              <option key={a.id} value={a.id} disabled={String(a.id) === String(form.fromAccountId)}>{accountOptionLabel(a)}</option>
            ))}
          </select>
        </div>

        {/* Valor */}
        <div>
          <label className="label" htmlFor="transfer-amount">Valor (R$)</label>
          <input className="input" id="transfer-amount" data-testid="transfer-amount" type="number" step="0.01" min="0.01" required
            value={form.amount} onChange={e => set('amount', e.target.value)} placeholder="0,00" />
        </div>

        {/* Data */}
        <div>
          <label className="label" htmlFor="transfer-date">Data</label>
          <input className="input" id="transfer-date" data-testid="transfer-date" type="date" required
            value={form.date} onChange={e => set('date', e.target.value)}
            max={today()} />
        </div>

        {/* Descrição */}
        <div>
          <label className="label" htmlFor="transfer-description">Descrição (opcional)</label>
          <input className="input" id="transfer-description" data-testid="transfer-description" type="text"
            value={form.description} onChange={e => set('description', e.target.value)}
            placeholder="Ex: Reserva do mês, pagamento do cartão..." />
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" className="btn-secondary flex-1" data-testid="transfer-cancel" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-primary flex-1 flex items-center justify-center gap-2" data-testid="transfer-submit" disabled={loading}>
            {loading && <Spinner size="sm" />}
            {transfer ? 'Salvar' : 'Transferir'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
