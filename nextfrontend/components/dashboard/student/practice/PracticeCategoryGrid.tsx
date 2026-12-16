import type { TechniqueCategory } from '@/types/dashboard'
import { TECHNIQUE_CATEGORY_LABELS } from '@/lib/dashboard/technique-format'
import { TECHNIQUE_CATEGORY_ACCENTS } from '@/lib/dashboard/technique-sections'

/** Orden de los botones y su kanji (decorativo). */
const CATEGORY_BUTTONS: ReadonlyArray<{ id: TechniqueCategory; kanji: string }> = [
  { id: 'KATA', kanji: '形' },
  { id: 'KIHON', kanji: '基本' },
  { id: 'KUMITE', kanji: '組手' },
  { id: 'BUNKAI', kanji: '分解' },
]

interface PracticeCategoryGridProps {
  techniques: ReadonlyArray<{ category: TechniqueCategory; assigned: boolean }>
  draftReps: Record<TechniqueCategory, number>
  onSelect: (category: TechniqueCategory) => void
  buttonRef: (category: TechniqueCategory, element: HTMLButtonElement | null) => void
}

/** Paso 1: botones grandes para elegir qué se entrenó. */
export function PracticeCategoryGrid({ techniques, draftReps, onSelect, buttonRef }: PracticeCategoryGridProps) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {CATEGORY_BUTTONS.map(({ id, kanji }) => {
        const available = techniques.filter((technique) => technique.category === id)
        const assignedCount = available.filter((technique) => technique.assigned).length
        const isEmpty = available.length === 0
        const hint = isEmpty
          ? 'Sin técnicas aún'
          : assignedCount > 0 ? `${assignedCount} tuya${assignedCount === 1 ? '' : 's'}` : `${available.length} en el catálogo`

        return (
          <button
            className="relative flex min-h-32 scroll-mt-24 flex-col items-start justify-between gap-3 rounded-xl border border-edge-strong bg-surface-1 p-4 text-left transition-[transform,border-color] duration-150 hover:border-cyan-500/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 motion-reduce:transform-none"
            disabled={isEmpty}
            key={id}
            onClick={() => onSelect(id)}
            ref={(element) => buttonRef(id, element)}
            type="button"
          >
            <span aria-hidden="true" className={`flex h-12 min-w-12 items-center justify-center rounded-lg px-2 text-2xl font-bold ${id === 'BUNKAI' ? 'text-[#0d1117]' : 'text-white'} ${TECHNIQUE_CATEGORY_ACCENTS[id]}`} lang="ja">{kanji}</span>
            <span>
              <span className="block font-display text-lg font-extrabold text-ink">{TECHNIQUE_CATEGORY_LABELS[id]}</span>
              <span className="block text-xs text-ink-3">{hint}</span>
            </span>
            {draftReps[id] > 0 && (
              <span className="absolute right-3 top-3 rounded-full bg-cyan-500 px-2 py-0.5 text-xs font-bold text-[#0d1117]">+{draftReps[id]}<span className="sr-only"> repeticiones anotadas</span></span>
            )}
          </button>
        )
      })}
    </div>
  )
}
