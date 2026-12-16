interface PracticeCycleBarProps {
  cycleReps: number
  threshold: number
}

/** Avance del ciclo de dominio de una técnica asignada. */
export function PracticeCycleBar({ cycleReps, threshold }: PracticeCycleBarProps) {
  const percent = Math.min(100, Math.round((cycleReps / threshold) * 100))
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <span aria-hidden="true" className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-3">
        <span className={`block h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${percent >= 100 ? 'bg-success' : 'bg-cyan-500'}`} style={{ width: `${percent}%` }} />
      </span>
      <span className="shrink-0 text-xs tabular-nums text-ink-3">Ciclo {cycleReps} / {threshold}</span>
    </div>
  )
}
