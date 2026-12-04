import { Activity, Info, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { balanceTone, OBJECTIVE_LABEL, TONE_BG, type Objective } from '../lib/objective'
import type { Energy } from '../lib/types'
import { fmtKcal } from './Ring'
import { Sheet } from './Sheet'

const MISSING_LABEL: Record<string, string> = {
  sex: 'sexo',
  birth_date: 'data de nascimento',
  height_cm: 'altura',
  weight: 'peso',
}

const HIDE_KEY = 'dt_deficit_prompt_hidden'

const list = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}` : items[0])

/**
 * Linha "quanto seu corpo gasta" dentro do cartão de calorias (substitui o cartão separado):
 * hoje explica de onde vem a meta (gasto − meta = déficit/superávit planejado);
 * em dias passados, o balanço do dia. Verde = na direção do objetivo.
 */
export function EnergyLine({ energy, consumed, isToday, goalKcal, burned = 0, objective }: { energy: Energy; consumed: number; isToday: boolean; goalKcal: number; burned?: number; objective: Objective | null }) {
  const [info, setInfo] = useState(false)
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === '1')

  if (!energy.available) {
    if (hidden) return null
    const onlyWeight = energy.missing.length === 1 && energy.missing[0] === 'weight'
    return (
      <div className="flex w-full items-center gap-2 rounded-xl bg-soft px-3 py-2 text-xs">
        <Activity className="size-4 shrink-0 text-link" />
        <Link to={onlyWeight ? '/progresso?aba=peso&registrar=1' : '/ajustes?abrir=dados'} className="min-w-0 flex-1 font-semibold text-link">
          Preencha {list(energy.missing.map((m) => MISSING_LABEL[m]))} para ver quanto seu corpo gasta
        </Link>
        <button
          aria-label="Dispensar"
          onClick={() => {
            localStorage.setItem(HIDE_KEY, '1')
            setHidden(true)
          }}
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface"
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  // Hoje: o que a meta planeja (gasto − meta). Dia passado: o que aconteceu (gasto − comido). Positivo = abaixo do gasto
  const diff = Math.round(isToday ? energy.get - goalKcal : energy.get - consumed)
  const tone = balanceTone(objective, diff)
  const abs = fmtKcal(Math.abs(diff))

  return (
    <>
      <button onClick={() => setInfo(true)} aria-haspopup="dialog" className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs ${TONE_BG[tone]}`}>
        <Activity className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 font-semibold">
          {isToday ? (
            <>
              Seu corpo gasta ~{fmtKcal(energy.get)} kcal hoje.{' '}
              {Math.abs(diff) < 50 ? 'Sua meta é igual ao gasto: manter.' : `Sua meta fica ${abs} ${diff > 0 ? 'abaixo' : 'acima'} disso por dia.`}
            </>
          ) : (
            <>Neste dia você comeu {abs} kcal {diff >= 0 ? 'a menos' : 'a mais'} do que gastou.</>
          )}
        </span>
        {tone === 'good' && <span aria-label="na direção do seu objetivo">✓</span>}
        <Info className="size-4 shrink-0 opacity-70" />
      </button>

      <Sheet open={info} onClose={() => setInfo(false)} title="Quanto você gasta por dia">
        <div className="space-y-4 text-sm text-muted [&_strong]:text-ink">
          <p>
            Estimamos quanto seu corpo gasta num dia com base no seu <strong>peso ({energy.weight.toLocaleString('pt-BR')} kg)</strong>,{' '}
            <strong>altura ({energy.height_cm} cm)</strong>, <strong>idade ({energy.age} anos)</strong> e em{' '}
            <strong>quantas vezes você treina</strong> ({energy.checkins_per_week.toLocaleString('pt-BR')}× por semana em média →{' '}
            {energy.level.toLowerCase()}).
          </p>
          <div className="space-y-2 rounded-2xl bg-soft p-4">
            <Row label="Gasto em repouso" value={`${fmtKcal(energy.tmb)} kcal`} />
            <Row label={`Atividade (${energy.level.toLowerCase()})`} value={`× ${energy.factor.toLocaleString('pt-BR')}`} />
            {energy.calibrated && <Row label="Ajuste pelo seu gasto real" value={`${energy.get >= energy.formula_get ? '+' : '−'}${fmtKcal(Math.abs(energy.get - energy.formula_get))} kcal`} />}
            <div className="border-t border-line pt-2">
              <Row label="Gasto estimado do dia" value={`${fmtKcal(energy.get)} kcal`} strong />
            </div>
            <Row label="Sua meta de calorias" value={`${fmtKcal(goalKcal)} kcal`} />
            <Row label={isToday ? 'Comido até agora' : 'Comido no dia'} value={`${fmtKcal(consumed)} kcal`} />
          </div>
          <p>
            <strong>Comer menos do que gasta</strong> (déficit calórico) tende a fazer perder peso. <strong>Comer mais</strong> (superávit) tende a fazer ganhar.
          </p>
          <p>
            <strong>A meta vem do gasto.</strong> Sua meta ({fmtKcal(goalKcal)} kcal) fica{' '}
            {Math.abs(energy.get - goalKcal) < 50 ? 'igual ao gasto: é para manter o peso' : `${fmtKcal(Math.abs(energy.get - goalKcal))} kcal ${energy.get > goalKcal ? 'abaixo' : 'acima'} do gasto por dia: isso dá cerca de ${(Math.abs(energy.get - goalKcal) * 7 / 7700).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg por semana para ${energy.get > goalKcal ? 'perder' : 'ganhar'}`}
            . O anel mostra quanto falta para a meta.
          </p>
          {isToday && tone === 'bad' && (
            <div className="rounded-2xl bg-coral/15 p-4">
              <p className="text-ink">
                Seu objetivo é <strong>{OBJECTIVE_LABEL[objective!]}</strong>, mas essa meta leva para outro lado.
              </p>
              <Link to="/metas" className="mt-2 inline-block font-bold text-link">Rever minhas metas</Link>
            </div>
          )}
          {burned > 0 && (
            <p>
              As ~{fmtKcal(burned)} kcal dos treinos de hoje já estão incluídas no seu nível de atividade, por isso não somamos de novo.
            </p>
          )}
          {energy.calibrated && (
            <p>
              Este número já usa o seu <strong>gasto real</strong>, calculado pelo que você comeu e pelas pesagens.{' '}
              <button type="button" onClick={() => api('/real-expenditure', { method: 'PUT', body: { factor: null } }).then(() => { setInfo(false); window.dispatchEvent(new Event('dt:changed')) }).catch(() => {})} className="font-bold text-link">
                Voltar para a fórmula
              </button>
            </p>
          )}
          <p className="text-xs">Fórmula de Mifflin-St Jeor. É uma estimativa e não substitui a orientação de um nutricionista.</p>
          <Link to="/ajustes?abrir=dados" className="block text-center font-bold text-link">
            Editar meus dados
          </Link>
        </div>
      </Sheet>
    </>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? 'font-bold text-ink' : 'text-muted'}`}>
      <span>{label}</span>
      <span className="shrink-0">{value}</span>
    </div>
  )
}
