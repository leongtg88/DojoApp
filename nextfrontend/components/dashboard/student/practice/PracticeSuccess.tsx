import { useEffect, useRef } from 'react'
import { CheckCircle2, Pencil, Trophy } from 'lucide-react'
import type { StudentPracticeTechniqueOption } from '@/types/dashboard'
import { PracticeCycleBar } from './PracticeCycleBar'

export interface SavedPracticeLine {
  logId: string
  techniqueId: string
  repetitions: number
  /** Ya estaba lista para evaluar antes de guardar: no se vuelve a celebrar. */
  wasReady: boolean
}

interface PracticeSuccessProps {
  lines: SavedPracticeLine[]
  /** Técnicas actuales: el avance del ciclo siempre sale del servidor. */
  techniqueById: ReadonlyMap<string, StudentPracticeTechniqueOption>
  warning: string | null
  /** Error al corregir. */
  message: string | null
  isCorrecting: boolean
  onContinue: () => void
  onCorrect: () => void
}

/** Paso 3: celebración con lo guardado y el avance de cada técnica. */
export function PracticeSuccess({ lines, techniqueById, warning, message, isCorrecting, onContinue, onCorrect }: PracticeSuccessProps) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const totalReps = lines.reduce((total, line) => total + line.repetitions, 0)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <div className="space-y-5">
      <div className="text-center">
        <CheckCircle2 aria-hidden="true" className="practice-success-pop mx-auto size-14 text-ok-text" />
        <h4 className="mt-3 scroll-mt-40 font-display text-xl font-extrabold text-ink outline-none" ref={headingRef} tabIndex={-1}>¡Buen entrenamiento!</h4>
        <p className="mt-1 text-sm text-ink-2">Guardaste {totalReps} repeticion{totalReps === 1 ? '' : 'es'} en {lines.length} técnica{lines.length === 1 ? '' : 's'}.</p>
      </div>

      {warning && <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-warn-text">{warning}</p>}

      <ul aria-live="polite" className="space-y-2">
        {lines.map((line) => {
          const technique = techniqueById.get(line.techniqueId)
          const completedCycle = Boolean(technique?.readyForEvaluation) && !line.wasReady
          return (
            <li className={`rounded-lg border p-3 ${completedCycle ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-edge-strong bg-surface-1'}`} key={line.logId}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 text-sm font-bold text-ink">{technique?.name ?? 'Técnica'}</p>
                <p className="shrink-0 text-sm font-extrabold tabular-nums text-accent-text">+{line.repetitions}</p>
              </div>
              {technique?.assigned && technique.cycleThreshold > 0 && <PracticeCycleBar cycleReps={technique.cycleReps} threshold={technique.cycleThreshold} />}
              {technique && !technique.assigned && <p className="mt-0.5 text-xs text-ink-3">Práctica libre</p>}
              {completedCycle && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-ok-text">
                  <Trophy aria-hidden="true" className="practice-success-pop size-4 shrink-0" />
                  ¡Ciclo completo! Tu sensei ya puede evaluarla.
                </p>
              )}
            </li>
          )
        })}
      </ul>

      <div aria-live="assertive">
        {message && <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-warn-text">{message}</p>}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button className="min-h-12 flex-1 rounded-lg bg-cyan-500 px-5 text-sm font-bold text-[#0d1117] transition-colors hover:bg-cyan-400 disabled:opacity-50" disabled={isCorrecting} onClick={onContinue} type="button">Registrar más</button>
        <button className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-lg border border-edge-strong bg-surface-1 px-5 text-sm font-bold text-ink-2 transition-colors hover:bg-surface-3 disabled:opacity-50" disabled={isCorrecting} onClick={onCorrect} type="button">
          <Pencil aria-hidden="true" className="size-4" />
          {isCorrecting ? 'Corrigiendo...' : 'Corregir'}
        </button>
      </div>
    </div>
  )
}
