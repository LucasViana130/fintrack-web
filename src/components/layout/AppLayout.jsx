import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import Sidebar from './Sidebar'
import { useEffect, useState } from 'react'
import { Menu, TrendingUp } from 'lucide-react'

export default function AppLayout() {
  const { isAuthenticated } = useAuth()
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)

  // Esc fecha a gaveta pelo teclado, como o botão de fechar dela
  // e o toque no fundo escurecido.
  useEffect(() => {
    if (!isSidebarOpen) return
    function onKeyDown(e) { if (e.key === 'Escape') setIsSidebarOpen(false) }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isSidebarOpen])

  if (!isAuthenticated) return <Navigate to="/login" replace />

  return (
    <div className="flex min-h-screen bg-surface">
      {/* Sidebar: gaveta sobreposta no mobile, coluna fixa no desktop. */}
      <div className={`fixed inset-y-0 left-0 z-40 w-60 bg-surface-50/50 backdrop-blur-sm border-r border-white/5 transform transition-transform duration-300 ease-in-out
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 lg:static lg:flex lg:flex-col lg:shrink-0`}>
        <Sidebar onClose={() => setIsSidebarOpen(false)} />
      </div>

      {isSidebarOpen && (
        // Fundo escurecido clicável como botão de verdade, mas fora
        // da tabulação: quem usa teclado fecha pelo botão da gaveta
        // ou com Esc, sem um segundo botão de fechar no caminho.
        <button
          type="button"
          aria-label="Fechar menu clicando fora"
          tabIndex={-1}
          className="fixed inset-0 bg-black/50 z-30 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* min-w-0 impede que tabelas/gráficos largos empurrem a página
          para fora da tela no celular. */}
      <main className="flex-1 min-w-0 overflow-auto">
        {/* Barra superior só do mobile, no fluxo da página e grudada no
            topo ao rolar: o botão de menu mora aqui em vez de flutuar
            sobre o título da página, como acontecia antes. */}
        <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-surface/90 backdrop-blur border-b border-white/5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-500 flex items-center justify-center shadow-glow">
              <TrendingUp size={16} className="text-white" />
            </div>
            <span className="font-display text-lg font-bold text-white">FinTrack</span>
          </div>
          <button
            aria-label="Abrir menu"
            className="p-2 rounded-xl bg-surface-100 text-white"
            onClick={() => setIsSidebarOpen(true)}
          >
            <Menu size={22} />
          </button>
        </header>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
