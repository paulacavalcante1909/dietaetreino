import { AnimatePresence, motion, useDragControls, type PanInfo } from 'framer-motion'
import { useEffect, useRef, type ReactNode } from 'react'
import { useVisibleArea } from '../lib/viewport'

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
}

/**
 * Painel que sobe de baixo. Fecha arrastando a alça para baixo, tocando fora ou com Esc.
 * Com o teclado aberto, fica inteiro acima dele.
 */
export function Sheet({ open, onClose, title, children }: SheetProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  const controls = useDragControls()
  const area = useVisibleArea()
  const content = useRef<HTMLDivElement>(null)
  // O teclado abriu: traz o campo em foco para o meio do que sobrou da folha
  useEffect(() => {
    if (!open || !area.keyboard) return
    const id = window.setTimeout(() => {
      const el = document.activeElement
      if (el && content.current?.contains(el)) el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    }, 60)
    return () => window.clearTimeout(id)
  }, [open, area.keyboard, area.height])

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) onClose()
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="pointer-events-none fixed inset-x-0 z-50 flex items-end justify-center" style={area.keyboard ? { top: area.top, height: area.height } : { top: 0, bottom: 0 }}>
          <motion.div
            className="pointer-events-auto fixed inset-0 bg-scrim/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`pointer-events-auto relative flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-[1.75rem] bg-surface shadow-2xl ${area.keyboard ? 'after:absolute after:inset-x-0 after:top-full after:h-[70vh] after:bg-surface' : ''}`}
            style={area.keyboard ? { maxHeight: `calc(${area.height}px - env(safe-area-inset-top) - 8px)` } : undefined}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            drag="y"
            dragListener={false}
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            {/* Arrastar para fechar: só pela alça/título (o conteúdo rola normalmente no celular) */}
            <div className="shrink-0 cursor-grab touch-none px-5 pt-3 pb-2" onPointerDown={(e) => controls.start(e)}>
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
              {title && <h2 className="text-lg font-bold">{title}</h2>}
            </div>
            <div ref={content} className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 ${area.keyboard ? 'pb-4' : 'pb-[calc(env(safe-area-inset-bottom)+1.5rem)]'}`}>{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
