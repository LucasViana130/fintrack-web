import { useState, useEffect } from 'react'
import Modal from '../ui/Modal'
import Spinner from '../ui/Spinner'
import { savingsGoalsService } from '../../services/savings-goals.service'
import { formatCurrency } from '../../utils/format'
import toast from 'react-hot-toast'

// Modal de aporte: guardar ou retirar valor da meta. Na tela o
// valor é sempre positivo e quem escolhe a direção é o seletor;
// para a API, retirar vai como valor negativo (é o contrato do
// endpoint). Retirar mais do que foi guardado volta como erro da
// API e aparece no toast.
export default function GoalDepositModal({ open, onClose, onSuccess, goal }) {
  const [direction, setDirection] = useState('deposit')
  const [amount, setAmount]       = useState('')
  const [loading, setLoading]     = useState(false)

  useEffect(() => {
    if (open) {
      setDirection('deposit')
      setAmount('')
    }
  }, [open, goal])

  if (!goal) return null

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      const value = Number.parseFloat(amount)
      await savingsGoalsService.deposit(goal.id, direction === 'withdraw' ? -value : value)
      toast.success(direction === 'withdraw' ? 'Valor retirado da meta!' : 'Aporte registrado!')
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao registrar aporte')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Aportar em ${goal.name}`} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-slate-500">
          Guardado até agora: <span className="text-slate-300 font-medium">{formatCurrency(goal.currentAmount)}</span>
          {' '}de {formatCurrency(goal.targetAmount)}
        </p>

        <div>
          <label className="label" htmlFor="goal-deposit-direction">Movimentação</label>
          <select className="input" id="goal-deposit-direction" data-testid="goal-deposit-direction"
            value={direction} onChange={e => setDirection(e.target.value)}>
            <option value="deposit">Guardar</option>
            <option value="withdraw">Retirar</option>
          </select>
        </div>

        <div>
          <label className="label" htmlFor="goal-deposit-amount">Valor (R$)</label>
          <input className="input" id="goal-deposit-amount" data-testid="goal-deposit-amount"
            type="number" step="0.01" min="0.01" required
            value={amount} onChange={e => setAmount(e.target.value)}
            placeholder="0,00" />
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" className="btn-secondary flex-1" data-testid="goal-deposit-cancel" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-primary flex-1 flex items-center justify-center gap-2" data-testid="goal-deposit-submit" disabled={loading}>
            {loading && <Spinner size="sm" />}
            {direction === 'withdraw' ? 'Retirar' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
