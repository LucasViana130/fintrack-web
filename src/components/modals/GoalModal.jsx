import { useState, useEffect } from 'react'
import Modal from '../ui/Modal'
import Spinner from '../ui/Spinner'
import { savingsGoalsService } from '../../services/savings-goals.service'
import toast from 'react-hot-toast'

const EMPTY = { name: '', targetAmount: '', currentAmount: '0', targetDate: '' }

// Modal de criar/editar meta de economia. A data alvo é opcional:
// sem prazo, a meta só acompanha o progresso, sem aporte mensal
// sugerido. O valor já guardado entra aqui para quem começa a
// acompanhar uma meta que já vinha guardando antes.
export default function GoalModal({ open, onClose, onSuccess, goal }) {
  const [form, setForm]       = useState(EMPTY)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (goal) {
      setForm({
        name: goal.name,
        targetAmount: goal.targetAmount,
        currentAmount: goal.currentAmount,
        targetDate: goal.targetDate || '',
      })
    } else {
      setForm(EMPTY)
    }
  }, [goal, open])

  async function handleSubmit(e) {
    e.preventDefault()
    setLoading(true)
    try {
      const payload = {
        name: form.name.trim(),
        targetAmount: Number.parseFloat(form.targetAmount),
        currentAmount: Number.parseFloat(form.currentAmount || '0'),
        targetDate: form.targetDate || null,
      }
      if (goal) {
        await savingsGoalsService.update(goal.id, payload)
        toast.success('Meta atualizada!')
      } else {
        await savingsGoalsService.create(payload)
        toast.success('Meta criada!')
      }
      onSuccess?.()
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao salvar meta')
    } finally {
      setLoading(false)
    }
  }

  function set(key, val) { setForm(f => ({ ...f, [key]: val })) }

  return (
    <Modal open={open} onClose={onClose} title={goal ? 'Editar Meta' : 'Nova Meta'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="goal-name">Nome da meta</label>
          <input className="input" id="goal-name" data-testid="goal-name"
            type="text" maxLength={100} required
            value={form.name} onChange={e => set('name', e.target.value)}
            placeholder="Ex.: Entrada da casa" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="goal-target-amount">Valor da meta (R$)</label>
            <input className="input" id="goal-target-amount" data-testid="goal-target-amount"
              type="number" step="0.01" min="0.01" required
              value={form.targetAmount} onChange={e => set('targetAmount', e.target.value)}
              placeholder="0,00" />
          </div>
          <div>
            <label className="label" htmlFor="goal-current-amount">Já guardado (R$)</label>
            <input className="input" id="goal-current-amount" data-testid="goal-current-amount"
              type="number" step="0.01" min="0" required
              value={form.currentAmount} onChange={e => set('currentAmount', e.target.value)}
              placeholder="0,00" />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="goal-target-date">Data alvo (opcional)</label>
          <input className="input" id="goal-target-date" data-testid="goal-target-date"
            type="date"
            value={form.targetDate} onChange={e => set('targetDate', e.target.value)} />
          <p className="text-xs text-slate-500 mt-1.5">
            Com prazo, mostramos quanto guardar por mês para chegar lá.
          </p>
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" className="btn-secondary flex-1" data-testid="goal-cancel" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-primary flex-1 flex items-center justify-center gap-2" data-testid="goal-submit" disabled={loading}>
            {loading && <Spinner size="sm" />}
            {goal ? 'Salvar' : 'Criar meta'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
