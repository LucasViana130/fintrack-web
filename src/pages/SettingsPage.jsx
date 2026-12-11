import { useState } from 'react'
import { User, Lock, Save } from 'lucide-react'
import { authService } from '../services/auth.service'
import { useAuth } from '../context/AuthContext'
import Spinner from '../components/ui/Spinner'
import toast from 'react-hot-toast'

export default function SettingsPage() {
  const { user, updateUser } = useAuth()
  const [name, setName]       = useState(user?.name || '')
  // Senha atual: pedida para confirmar a troca, para que alguém com
  // acesso a uma sessão aberta não consiga trocar a senha do dono.
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSaveName(e) {
    e.preventDefault()
    if (!name.trim()) return
    setLoading(true)
    try {
      const updated = await authService.updateProfile({ name })
      updateUser(updated)
      toast.success('Nome atualizado!')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao atualizar')
    } finally { setLoading(false) }
  }

  async function handleSavePassword(e) {
    e.preventDefault()
    if (password.length < 8) return toast.error('Senha deve ter no mínimo 8 caracteres')
    if (password !== confirm) return toast.error('As senhas não coincidem')
    setLoading(true)
    try {
      // A API só aceita a nova senha junto da senha atual correta;
      // se ela estiver errada, a mensagem de erro volta no toast.
      await authService.updateProfile({ password, currentPassword })
      setCurrentPassword(''); setPassword(''); setConfirm('')
      toast.success('Senha atualizada!')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erro ao atualizar senha')
    } finally { setLoading(false) }
  }

  return (
    <div className="space-y-6 max-w-lg">
      <div className="animate-fade-in">
        <h1 className="font-display text-2xl font-bold text-white">Configurações</h1>
        <p className="text-slate-500 text-sm mt-0.5">Gerencie seu perfil e preferências</p>
      </div>

      {/* Profile */}
      <div className="card p-5 animate-slide-up stagger-1">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-8 h-8 rounded-lg bg-brand-500/10 flex items-center justify-center">
            <User size={15} className="text-brand-400" />
          </div>
          <h2 className="font-display font-semibold text-white">Perfil</h2>
        </div>

        <div className="mb-4">
          <label className="label" htmlFor="settings-email">E-mail</label>
          <input className="input opacity-50 cursor-not-allowed" id="settings-email" data-testid="settings-email" value={user?.email} disabled />
          <p className="text-xs text-slate-500 mt-1">O e-mail não pode ser alterado.</p>
        </div>

        <form onSubmit={handleSaveName} className="space-y-4">
          <div>
            <label className="label" htmlFor="settings-name">Nome</label>
            <input className="input" id="settings-name" data-testid="settings-name" required value={name} onChange={e => setName(e.target.value)} />
          </div>
          <button type="submit" data-testid="settings-save-name" className="btn-primary flex items-center gap-2" disabled={loading}>
            {loading ? <Spinner size="sm" /> : <Save size={15} />}
            Salvar nome
          </button>
        </form>
      </div>

      {/* Password */}
      <div className="card p-5 animate-slide-up stagger-2">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-8 h-8 rounded-lg bg-purple-500/10 flex items-center justify-center">
            <Lock size={15} className="text-purple-400" />
          </div>
          <h2 className="font-display font-semibold text-white">Alterar senha</h2>
        </div>

        <form onSubmit={handleSavePassword} className="space-y-4">
          {/* Senha atual primeiro: é a confirmação de identidade que
              a API exige antes de aceitar a nova senha. */}
          <div>
            <label className="label" htmlFor="current-password">Senha atual</label>
            <input className="input" id="current-password" type="password" required
              autoComplete="current-password"
              value={currentPassword} onChange={e => setCurrentPassword(e.target.value)}
              placeholder="Sua senha de hoje" />
          </div>
          <div>
            <label className="label" htmlFor="new-password">Nova senha</label>
            <input className="input" id="new-password" type="password" required minLength={8}
              autoComplete="new-password"
              value={password} onChange={e => setPassword(e.target.value)}
              placeholder="Mínimo 8 caracteres" />
          </div>
          <div>
            <label className="label" htmlFor="confirm-password">Confirmar nova senha</label>
            <input className="input" id="confirm-password" type="password" required
              autoComplete="new-password"
              value={confirm} onChange={e => setConfirm(e.target.value)}
              placeholder="Repita a nova senha" />
          </div>
          <button type="submit" data-testid="settings-save-password" className="btn-primary flex items-center gap-2" disabled={loading}>
            {loading ? <Spinner size="sm" /> : <Save size={15} />}
            Alterar senha
          </button>
        </form>
      </div>
    </div>
  )
}
