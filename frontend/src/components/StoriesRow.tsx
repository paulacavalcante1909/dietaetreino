import { AnimatePresence } from 'framer-motion'
import { Camera, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { Story } from '../lib/groups'
import { notifyChanged, openTrain } from './Layout'
import { PostWorkoutSheet } from './PostWorkoutSheet'
import { StoryViewer } from './StoryViewer'
import { UserAvatar } from './UserAvatar'

const card = 'rounded-[var(--radius-card)] bg-surface shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]'

/** Fileira de stories dos grupos (aba Grupos e início de quem usa Treinos e Grupos): ver, e postar pelo "+". */
export function StoriesRow() {
  const { user } = useAuth()
  const [stories, setStories] = useState<Story[] | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)
  const [posting, setPosting] = useState(false)
  useEffect(() => {
    const load = () => api<{ stories: Story[] }>('/stories').then((r) => setStories(r.stories)).catch(() => setStories([]))
    load()
    window.addEventListener('dt:changed', load)
    return () => window.removeEventListener('dt:changed', load)
  }, [])

  const updateStory = (s: Story) => setStories((l) => l?.map((x) => (x.session_id === s.session_id ? s : x)) ?? null)
  const mine = stories?.find((s) => s.is_me)
  // Um círculo por pessoa (os stories dela vêm juntos, do mais antigo para o mais novo)
  const people: { first: number; items: Story[] }[] = []
  stories?.forEach((st, i) => {
    const last = people[people.length - 1]
    if (last && last.items[0].user.id === st.user.id) last.items.push(st)
    else people.push({ first: i, items: [st] })
  })
  // Abre no primeiro que eu ainda não vi (ou no primeiro, se já vi todos)
  const openPerson = (p: { first: number; items: Story[] }) => {
    const unseen = p.items.findIndex((x) => !x.seen)
    setViewing(p.first + Math.max(0, unseen))
  }
  // Treino novo: abre a folha Treinar direto em "Registrar treino" (com os grupos já marcados para postar)
  const registerWorkout = () => {
    localStorage.setItem('dt_train_tab', 'done')
    openTrain()
  }

  if (!stories) return <div className={`h-20 animate-pulse ${card}`} />

  return (
    <>
      {stories.length === 0 ? (
        /* Ninguém postou: um cartão como os outros da tela */
        <button onClick={() => setPosting(true)} className={`flex w-full items-center gap-3 p-4 text-left active:scale-[0.99] ${card}`}>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-link"><Camera className="size-6" /></span>
          <span className="min-w-0 flex-1 font-bold">Postar treino</span>
          <ChevronRight className="size-5 shrink-0 text-muted" />
        </button>
      ) : (
      <div className={`flex gap-3 overflow-x-auto p-4 [scrollbar-width:none] ${card}`}>
        {!mine && user && (
          <button onClick={() => setPosting(true)} aria-label="Postar um treino" className="flex w-16 shrink-0 flex-col items-center gap-1">
            <span className="relative rounded-full bg-line p-[3px]">
              <span className="block rounded-full bg-surface p-[2px]">
                <UserAvatar user={{ name: user.name, avatar_url: user.avatar_url ?? null }} size={54} />
              </span>
              <span className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full border-2 border-surface bg-primary text-white"><Plus className="size-3.5" strokeWidth={3} /></span>
            </span>
            <span className="w-full truncate text-center text-xs">Postar</span>
          </button>
        )}
        {people.map((person) => {
          const st = person.items[person.items.length - 1]
          const seen = person.items.every((x) => x.seen)
          return (
            <button key={st.user.id} onClick={() => openPerson(person)} className="flex w-16 shrink-0 flex-col items-center gap-1">
              <span className={`relative rounded-full p-[3px] ${seen ? 'bg-line' : 'bg-gradient-to-tr from-amber-400 via-primary to-orchid'}`}>
                <span className="block rounded-full bg-surface p-[2px]">
                  <UserAvatar user={st.user} size={54} />
                </span>
                {/* Meu círculo: "+" posta outro treino (novo ou do histórico); a foto abre o meu story */}
                {st.is_me && (
                  <span
                    role="button"
                    aria-label="Postar um treino"
                    onClick={(e) => {
                      e.stopPropagation()
                      setPosting(true)
                    }}
                    className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full border-2 border-surface bg-primary text-white"
                  >
                    <Plus className="size-3.5" strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className={`w-full truncate text-center text-xs ${seen ? 'text-muted' : 'font-semibold'}`}>{st.is_me ? 'Seu treino' : st.user.name.split(' ')[0]}</span>
            </button>
          )
        })}
      </div>
      )}

      <AnimatePresence>
        {viewing !== null && <StoryViewer stories={stories} start={viewing} onClose={() => setViewing(null)} onChange={updateStory} />}
      </AnimatePresence>
      <PostWorkoutSheet open={posting} onClose={() => setPosting(false)} onNew={() => window.setTimeout(registerWorkout, 300)} onPosted={notifyChanged} />
    </>
  )
}
