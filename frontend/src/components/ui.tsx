import { motion } from 'framer-motion'
import { ChevronDown, ChevronLeft, X } from 'lucide-react'
import { useTheme } from '../lib/theme'
import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'

export function Logo({ size = 48 }: { size?: number }) {
  const { theme } = useTheme()
  return <img src={`${theme.assets}/logo.png`} width={size} height={size} alt="Dieta & Treino" className="rounded-[22%] shadow-[0_6px_20px_-8px_rgba(155,63,168,0.5)]" />
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'danger'
  loading?: boolean
}

export function Button({ variant = 'primary', loading, children, className = '', disabled, ...rest }: ButtonProps) {
  const styles = {
    primary: 'bg-primary text-white hover:bg-primary-hover shadow-[0_6px_20px_-8px_rgba(155,63,168,0.7)]',
    ghost: 'bg-soft text-link hover:bg-line',
    danger: 'bg-coral/10 text-danger hover:bg-coral/20',
  }[variant]

  return (
    <button
      className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 font-semibold transition-all duration-200 active:scale-[0.97] disabled:opacity-50 ${styles} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : children}
    </button>
  )
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  suffix?: string
  hint?: string
  /** Elemento no fim do campo (ex.: botão de mostrar senha). */
  trailing?: ReactNode
}

/** Campo de senha com botão de olho para mostrar/ocultar. */
export function PasswordField(props: Omit<FieldProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false)
  return (
    <Field
      {...props}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visible}
          className="-mr-2 flex size-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:text-link"
        >
          <svg className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden>
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M3 3l18 18" />}
          </svg>
        </button>
      }
    />
  )
}

/** "2027-01-27" → "27/01/2027" */
const brDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : '')

export function Field({ label, error, hint, suffix, trailing, id, className = '', ...rest }: FieldProps) {
  const inputId = id ?? rest.name
  return (
    <label htmlFor={inputId} className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-muted">{label}</span>
      <div
        className={`flex h-12 items-center rounded-2xl border bg-surface px-4 transition-colors focus-within:border-orchid focus-within:ring-4 focus-within:ring-orchid/15 ${
          error ? 'border-coral' : 'border-line'
        }`}
      >
        {rest.type === 'date' ? (
          // Data sempre no padrão brasileiro (dd/mm/aaaa), mesmo com o navegador em outro idioma:
          // o texto é nosso e o campo nativo fica invisível por cima, abrindo o calendário do aparelho
          <span className="relative flex h-full w-full min-w-0 items-center">
            <span className={`flex-1 text-base ${rest.value ? '' : 'text-muted/50'}`}>{brDate(String(rest.value ?? '')) || 'dd/mm/aaaa'}</span>
            <svg className="size-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden>
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            <input
              id={inputId}
              {...rest}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              onClick={(e) => {
                ;(e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.()
                rest.onClick?.(e)
              }}
            />
          </span>
        ) : (
          <input id={inputId} className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted/50" {...rest} />
        )}
        {suffix && <span className="ml-2 shrink-0 text-sm text-muted">{suffix}</span>}
        {trailing}
      </div>
      {error && (
        <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-1 block text-sm text-danger">
          {error}
        </motion.span>
      )}
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[var(--radius-card)] bg-surface p-5 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] ${className}`}>{children}</div>
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      className="rounded-2xl bg-coral/10 px-4 py-3 text-sm text-danger"
      role="alert"
    >
      {children}
    </motion.div>
  )
}

export function Spinner() {
  return (
    <div className="flex h-full items-center justify-center">
      <span className="size-8 animate-spin rounded-full border-[3px] border-orchid border-t-transparent" />
    </div>
  )
}

/** Botão "voltar" padrão (redondo), usado em todas as telas internas. */
export function BackButton({ onClick, label = 'Voltar', icon = 'back' }: { onClick: () => void; label?: string; icon?: 'back' | 'close' | 'down' }) {
  const Icon = icon === 'close' ? X : icon === 'down' ? ChevronDown : ChevronLeft
  return (
    <button onClick={onClick} aria-label={label} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-link shadow-sm transition-transform active:scale-90">
      <Icon className="size-5" strokeWidth={2.5} />
    </button>
  )
}

/** Mascote do tema atual (ou o símbolo do app, no tema Neutro). */
export function Mascot({ size = 96, className = '' }: { size?: number; className?: string }) {
  const { theme } = useTheme()
  return <img src={`${theme.assets}/mascote.png`} width={size} height={size} alt="" className={`rounded-full shadow-md ${className}`} style={{ width: size, height: size }} />
}

/** Estado vazio com o mascote. */
export function EmptyState({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center py-8 text-center">
      <Mascot size={88} />
      <p className="mt-4 font-semibold">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>}
      {children && <div className="mt-4 w-full max-w-xs">{children}</div>}
    </div>
  )
}
