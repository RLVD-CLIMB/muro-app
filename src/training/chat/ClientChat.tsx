import { useMemo, type ComponentProps } from 'react'
import type { Plan } from '../../data/training.ts'
import { asksText, kilosText } from '../../lib/session.ts'
import { exercisesOf } from '../../lib/training.ts'
import { useTrainingData } from '../Calendar.tsx'
import { Conversation } from './Conversation.tsx'

/** La conversación de quien entrena, con sus ejercicios de hoy para decir de cuál es un vídeo. */
export function ClientChat({ plans, today, ...talk }: { plans: Plan[]; today: string } & Omit<ComponentProps<typeof Conversation>, 'exercises'>) {
  const { details, exercises, marks, allDays } = useTrainingData(plans, talk.me)
  const todays = useMemo(() => details && allDays.filter((d) => d.date === today).flatMap((day) =>
    exercisesOf([...details.values()].flatMap((d) => d.exercises), day).flatMap((e) => {
      const x = exercises.get(e.exercise_id)
      return x ? [{ id: x.id, name: x.name, category: x.category, detail: kilosText(e, marks), text: asksText(e, marks) || 'A tu ritmo' }] : []
    })), [details, allDays, exercises, marks, today])
  return <Conversation {...talk} exercises={todays} />
}
