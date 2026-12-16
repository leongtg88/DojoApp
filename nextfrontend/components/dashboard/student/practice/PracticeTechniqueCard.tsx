import { useState } from 'react'
import { Minus } from 'lucide-react'
import type { StudentPracticeTechniqueOption } from '@/types/dashboard'
import { REPS_INCREMENTS } from '@/lib/dashboard/practice-draft'
import { PracticeCycleBar } from './PracticeCycleBar'

interface PracticeTechniqueCardProps {
  technique: StudentPracticeTechniqueOption
  reps: number
  onRepsChange: (techniqueId: string, reps: number) => void
}

/** Técnica con suma rápida: tocar un incremento la anota; volver a 0 la quita. */
export function PracticeTechniqueCard({ technique, reps, onRepsChange }: PracticeTechniqueCardProps) {
  const increments = REPS_INCREMENTS[technique.category]
  const hasReps = reps > 0
  // Al borrar el número para escribir otro no se quita la técnica hasta salir del campo.
  const [isCleared, setIsCleared] = useState(false)

  return (
    <li className={`rounded-lg border p-3 transition-colors ${hasReps ? 'border-cyan-500/60 bg-cyan-500/5' : 'border-edge-strong bg-surface-1'}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">
            {technique.name}
            {technique.japaneseName && <span className="ml-1.5 text-xs font-normal text-ink-3">{technique.japaneseName}</span>}
          </p>
          {technique.assigned && technique.cycleThreshold > 0 ? (
            <PracticeCycleBar cycleReps={technique.cycleReps} threshold={technique.cycleThreshold} />
          ) : (
            <p className="mt-0.5 text-xs text-ink-3">{technique.assigned ? 'Asignada por tu sensei' : 'Práctica libre'}</p>
          )}
        </div>
        <input
          aria-label={`Repeticiones de ${technique.name}`}
          className={`h-11 w-16 shrink-0 rounded-md border border-edge-strong bg-surface-2 text-center text-lg font-extrabold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none placeholder:text-ink-4 focus:border-cyan-500 ${hasReps ? 'text-accent-text' : 'text-ink'}`}
          inputMode="numeric"
          min={0}
          onBlur={() => {
            if (!isCleared) return
            setIsCleared(false)
            onRepsChange(technique.id, 0)
          }}
          onChange={(event) => {
            const value = Number.parseInt(event.target.value, 10)
            const isEmpty = !Number.isFinite(value) || value <= 0
            setIsCleared(isEmpty)
            if (!isEmpty) onRepsChange(technique.id, value)
          }}
          placeholder="0"
          type="number"
          value={hasReps && !isCleared ? reps : ''}
        />
      </div>
      <div className="mt-3 flex gap-2">
        <button
          aria-label={`Restar ${increments[0]} a ${technique.name}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-edge-strong bg-surface-2 text-ink-2 transition-colors hover:bg-surface-3 disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!hasReps}
          onClick={() => onRepsChange(technique.id, reps - increments[0])}
          type="button"
        >
          <Minus aria-hidden="true" className="size-4" />
        </button>
        {increments.map((increment) => (
          <button
            aria-label={`Sumar ${increment} a ${technique.name}`}
            className="h-11 min-w-11 flex-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 text-sm font-bold text-accent-text transition-[transform,background-color] duration-100 hover:bg-cyan-500/20 active:scale-95 motion-reduce:transform-none"
            key={increment}
            onClick={() => onRepsChange(technique.id, reps + increment)}
            type="button"
          >
            +{increment}
          </button>
        ))}
      </div>
    </li>
  )
}
