import { AnimatePresence } from 'framer-motion'
import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { Story } from '../lib/groups'
import { notifyChanged, openTrain } from './Layout'
import { PostWorkoutSheet } from './PostWorkoutSheet'
import { StoryViewer } from './StoryViewer'
import { UserAvatar } from './UserAvatar'

/** Fileira de stories dos grupos (aba Grupos e início de quem usa Treinos e Grupos): ver, e postar pelo "+". */
export function StoriesRow() {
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

  return (
    <>
      <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {!mine && (
          <button onClick={() => setPosting(true)} className="flex w-16 shrink-0 flex-col items-center gap-1">
            <span className="relative flex size-16 items-center justify-center rounded-full bg-soft text-link">
              <Plus className="size-7" />
            </span>
            <span className="w-full truncate text-center text-xs">Seu treino</span>
          </button>
        )}
        {people.map((person) => {
          const st = person.items[person.items.length - 1]
          const seen = person.items.every((x) => x.seen)
          return (
            <button key={st.user.id} onClick={() => openPerson(person)} className="flex w-16 shrink-0 flex-col items-center gap-1">
              <span className={`relative rounded-full p-[3px] ${seen ? 'bg-line' : 'bg-gradient-to-tr from-amber-400 via-primary to-orchid'}`}>
                <span className="block rounded-full bg-bg p-[2px]">
                  <UserAvatar user={st.user} size={56} />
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
                    className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full border-2 border-bg bg-primary text-white"
                  >
                    <Plus className="size-3.5" strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className={`w-full truncate text-center text-xs ${seen ? 'text-muted' : 'font-semibold'}`}>{st.is_me ? 'Seu treino' : st.user.name.split(' ')[0]}</span>
            </button>
          )
        })}
        {stories?.length === 0 && <p className="self-center text-xs text-muted">Os treinos postados aparecem aqui como stories por 24 h.</p>}
      </div>

      <AnimatePresence>
        {viewing !== null && stories && <StoryViewer stories={stories} start={viewing} onClose={() => setViewing(null)} onChange={updateStory} />}
      </AnimatePresence>
      <PostWorkoutSheet open={posting} onClose={() => setPosting(false)} onNew={() => window.setTimeout(registerWorkout, 300)} onPosted={notifyChanged} />
    </>
  )
}
