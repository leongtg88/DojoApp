interface PracticeSaveBarProps {
  techniqueCount: number
  totalReps: number
  /** Nombres con sus cantidades, para repasar antes de guardar. */
  detail: string
  /** Fecha y lugar elegidos, p. ej. "Hoy · En el dojo". */
  context: string
  /** Error o tope alcanzado: aquí siempre queda a la vista. */
  message: string | null
  isSubmitting: boolean
  onSave: () => void
}

/** Barra fija con lo anotado. Queda por encima de la navegación móvil. */
export function PracticeSaveBar({ techniqueCount, totalReps, detail, context, message, isSubmitting, onSave }: PracticeSaveBarProps) {
  return (
    <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 mt-4 rounded-xl border border-cyan-500/50 bg-surface-1 p-3 shadow-lg md:bottom-4">
      <div aria-live="assertive">
        {message && <p className="mb-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-warn-text">{message}</p>}
      </div>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold tabular-nums text-ink">{techniqueCount} técnica{techniqueCount === 1 ? '' : 's'} · {totalReps} reps</p>
          <p className="truncate text-xs text-ink-3">{detail}</p>
          <p className="truncate text-xs text-ink-3">{context}</p>
        </div>
        <button className="min-h-12 shrink-0 rounded-lg bg-cyan-500 px-6 text-sm font-bold text-[#0d1117] transition-colors hover:bg-cyan-400 disabled:opacity-50" disabled={isSubmitting} onClick={onSave} type="button">
          {isSubmitting ? 'Guardando...' : 'Guardar'}
        </button>
      </div>
    </div>
  )
}
