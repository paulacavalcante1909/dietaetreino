import { useState } from 'react'
import type { Exercise } from '../lib/types'
import { ExercisePicker } from './ExercisePicker'
import { SetsSheet, type SetsValue } from './SetsSheet'

/** Incluir um exercício no treino de hoje: escolhe na biblioteca e diz séries, repetições ou tempo. `onClose` é só desistir; quem usa fecha no `onAdd`. */
export function AddExercise({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (exercise: Exercise, value: SetsValue) => void }) {
  const [picked, setPicked] = useState<Exercise | null>(null)
  return (
    <>
      <ExercisePicker
        open={open && !picked}
        onClose={onClose}
        onPick={setPicked}
      />
      <SetsSheet
        item={picked ? { exercise: picked, sets: 3, reps: '12', notes: null } : null}
        isNew
        withDistance
        onClose={() => setPicked(null)}
        onSave={(v) => {
          const exercise = picked!
          setPicked(null)
          onAdd(exercise, v)
        }}
      />
    </>
  )
}
