import { useEffect, useId } from 'react'
import { X } from 'lucide-react'

export default function Modal({ open, onClose, title, children, size = 'md' }) {
  // Id único do título para ligar o diálogo ao seu nome acessível
  // (aria-labelledby): leitores de tela e testes encontram o modal
  // pelo título, ex.: getByRole('dialog', { name: 'Nova Conta' }).
  const titleId = useId()
  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  // Esc fecha o diálogo pelo teclado, como o botão Fechar; o
  // clique no fundo é só um atalho de mouse (ver abaixo).
  useEffect(() => {
    if (!open) return
    function onKeyDown(e) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const sizes = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Fundo clicável como botão de verdade, mas fora da
          tabulação para não duplicar o botão Fechar do diálogo:
          no teclado, fecha pelo Fechar ou com Esc. */}
      <button
        type="button"
        aria-label="Fechar janela"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`relative w-full ${sizes[size]} max-h-[calc(100dvh-2rem)] overflow-y-auto card border border-white/10 shadow-2xl animate-slide-up`}
      >
        <div className="flex items-center justify-between p-5 border-b border-white/5">
          <h2 id={titleId} className="font-display text-lg font-semibold text-slate-100">{title}</h2>
          <button onClick={onClose} aria-label="Fechar" className="btn-ghost p-1.5 rounded-lg">
            <X size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}
