import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { balanceTone, OBJECTIVE_LABEL, TONE_TEXT, type Objective } from '../lib/objective'
import type { Energy } from '../lib/types'
import { fmtKcal } from './Ring'
import { Sheet } from './Sheet'

/** Linha "Gasto" do resumo do dia: o número e, ao tocar, de onde ele vem. Sem os dados, convida a calcular. */
export function EnergyRow({ energy, goalKcal }: { energy: Energy; goalKcal: number }) {
  const [info, setInfo] = useState(false)
  const row = 'flex w-full items-center justify-between gap-3 py-2 text-left active:opacity-70'

  if (!energy.available) {
    const onlyWeight = energy.missing.length === 1 && energy.missing[0] === 'weight'
    return (
      <Link to={onlyWeight ? '/progresso?aba=peso&registrar=1' : '/ajustes?abrir=dados'} className={row}>
        <span className="text-muted">Gasto</span>
        <span className="flex items-center text-sm font-semibold text-link">Calcular <ChevronRight className="-mr-1 size-4" /></span>
      </Link>
    )
  }

  const diff = Math.round(energy.get - goalKcal)
  const weekly = ((Math.abs(diff) * 7) / 7700).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const restore = () => api('/real-expenditure', { method: 'PUT', body: { factor: null } }).then(() => { setInfo(false); window.dispatchEvent(new Event('dt:changed')) }).catch(() => {})

  return (
    <>
      <button onClick={() => setInfo(true)} aria-haspopup="dialog" className={row}>
        <span className="text-muted">Gasto</span>
        <span className="flex items-center font-bold">~{fmtKcal(energy.get)} <ChevronRight className="-mr-1 size-4 text-muted" /></span>
      </button>

      <Sheet open={info} onClose={() => setInfo(false)} title="Seu gasto por dia">
        <div className="space-y-4">
          <p className="text-4xl font-extrabold">~{fmtKcal(energy.get)} <span className="text-base font-semibold text-muted">kcal</span></p>
          <div className="space-y-2 rounded-2xl bg-soft p-4 text-sm">
            <Row label="Em repouso" value={`${fmtKcal(energy.tmb)} kcal`} />
            <Row label="Rotina e treinos" value={`+${fmtKcal(energy.get - energy.tmb)} kcal`} />
            <div className="border-t border-line pt-2"><Row label="Sua meta" value={`${fmtKcal(goalKcal)} kcal`} /></div>
          </div>
          <p className="font-semibold">
            {Math.abs(diff) < 50 ? 'Comendo a meta, você tende a manter o peso.' : `Comendo a meta, você tende a ${diff > 0 ? 'perder' : 'ganhar'} cerca de ${weekly} kg por semana.`}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Link to="/ajustes?abrir=dados" className="flex h-12 items-center justify-center rounded-2xl bg-soft font-semibold text-link">Meus dados</Link>
            <Link to="/metas" className="flex h-12 items-center justify-center rounded-2xl bg-soft font-semibold text-link">Mudar meta</Link>
          </div>
          {energy.calibrated && <button type="button" onClick={restore} className="w-full py-1 text-center text-sm font-semibold text-muted">Deixar de usar meu gasto real</button>}
          <p className="text-center text-xs text-muted">Estimativa. Não substitui um nutricionista.</p>
        </div>
      </Sheet>
    </>
  )
}

/** Uma frase só quando importa: hoje, se a meta vai contra o objetivo; em dias passados, o saldo do dia. */
export function EnergyNote({ energy, consumed, isToday, goalKcal, objective }: { energy: Energy; consumed: number; isToday: boolean; goalKcal: number; objective: Objective | null }) {
  if (!energy.available) return null
  const diff = Math.round(isToday ? energy.get - goalKcal : energy.get - consumed)
  const tone = balanceTone(objective, diff)
  if (isToday) {
    if (tone !== 'bad' || !objective) return null
    return (
      <Link to="/metas" className="flex items-center justify-between gap-3 text-sm">
        <span className={TONE_TEXT.bad}>Essa meta não ajuda a {OBJECTIVE_LABEL[objective]}</span>
        <span className="shrink-0 font-semibold text-link">Rever</span>
      </Link>
    )
  }
  if (consumed <= 0) return null
  return <p className={`text-sm font-semibold ${tone === 'neutral' ? 'text-muted' : TONE_TEXT[tone]}`}>{fmtKcal(Math.abs(diff))} kcal {diff >= 0 ? 'abaixo' : 'acima'} do gasto</p>
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted">{label}</span>
      <span className="shrink-0 font-semibold">{value}</span>
    </div>
  )
}
