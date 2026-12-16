import { useState, type Ref } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import type { StudentPracticeTechniqueOption, TechniqueCategory } from '@/types/dashboard'
import { TECHNIQUE_CATEGORY_LABELS } from '@/lib/dashboard/technique-format'
import { KIHON_CATEGORIES, KIHON_CATEGORY_SHORT_LABELS } from '@/lib/dashboard/kihon-categories'
import { KUMITE_CATEGORIES, KUMITE_CATEGORY_SHORT_LABELS } from '@/lib/dashboard/kumite-categories'
import { buildTechniqueSections } from '@/lib/dashboard/technique-sections'
import { KATA_BANDS, bandForOrder, beltChipsForLevels, type BandBeltChip } from '@/lib/dashboard/kata-bands'
import type { PracticeDraft } from '@/lib/dashboard/practice-draft'
import { PracticeTechniqueCard } from './PracticeTechniqueCard'

type Program = 'YOUTH' | 'ADULT'
type ProgramFilter = 'ALL' | Program
type Option = StudentPracticeTechniqueOption

const PROGRAM_LABELS: Record<Program, string> = { YOUTH: 'Niños', ADULT: 'Adultos' }

interface KataGroup {
  key: string
  label: string
  belts: BandBeltChip[]
  items: Option[]
}

function kataLevelOrder(kata: Option, program: Program): number {
  const level = kata.kataLevels.find((entry) => entry.program === program) ?? kata.kataLevels[0]
  return level?.order ?? Number.MAX_SAFE_INTEGER
}

function sortKatas(katas: Option[], program: Program): Option[] {
  return [...katas].sort((a, b) =>
    kataLevelOrder(a, program) - kataLevelOrder(b, program) || a.order - b.order || a.name.localeCompare(b.name, 'es'),
  )
}

/** Katas del catálogo por tramo de cinturón; las que no tienen grado van al final. */
function buildKataGroups(katas: Option[], filter: ProgramFilter): KataGroup[] {
  const programs: Program[] = filter === 'ALL' ? ['YOUTH', 'ADULT'] : [filter]
  const groups: KataGroup[] = []

  for (const program of programs) {
    for (const { band, label } of KATA_BANDS[program]) {
      const items = katas.filter((kata) =>
        kata.kataLevels.some((level) => level.program === program && bandForOrder(program, level.order) === band),
      )
      if (items.length === 0) continue
      const levels = items.flatMap((kata) => kata.kataLevels)
        .filter((level) => level.program === program)
        .map((level) => ({ gradeOrder: level.order, beltColor: level.beltColor }))
      groups.push({
        key: `${program}:${band}`,
        label: filter === 'ALL' ? `${PROGRAM_LABELS[program]} · ${label}` : label,
        belts: beltChipsForLevels(levels),
        items: sortKatas(items, program),
      })
    }
  }

  const ungraded = katas.filter((kata) => kata.kataLevels.length === 0)
  if (ungraded.length > 0) groups.push({ key: 'UNGRADED', label: 'Otras katas', belts: [], items: ungraded })
  return groups
}

function subCategoryOptions(category: TechniqueCategory, techniques: Option[]): Array<{ id: string; label: string }> {
  if (category === 'KIHON') {
    return KIHON_CATEGORIES.filter((id) => techniques.some((technique) => technique.kihonCategory === id))
      .map((id) => ({ id, label: KIHON_CATEGORY_SHORT_LABELS[id] }))
  }
  if (category === 'KUMITE') {
    return KUMITE_CATEGORIES.filter((id) => techniques.some((technique) => technique.kumiteCategory === id))
      .map((id) => ({ id, label: KUMITE_CATEGORY_SHORT_LABELS[id] }))
  }
  return []
}

interface PracticeListProps {
  techniques: Option[]
  draft: PracticeDraft
  onRepsChange: (techniqueId: string, reps: number) => void
}

/** Lista agrupada por sub-categoría. También la usa el buscador del inicio. */
export function PracticeSectionList({ techniques, draft, onRepsChange }: PracticeListProps) {
  const sections = buildTechniqueSections(techniques)
  return (
    <div className="space-y-5">
      {sections.map((section) => (
        <div key={section.key}>
          <div className="flex items-center gap-2 px-1">
            <span aria-hidden="true" className={`h-3 w-1 rounded-full ${section.accent}`} />
            <h5 className="text-xs font-bold text-ink-2">{section.label}</h5>
          </div>
          <PracticeCards draft={draft} onRepsChange={onRepsChange} techniques={section.items} />
        </div>
      ))}
    </div>
  )
}

function PracticeCards({ techniques, draft, onRepsChange }: PracticeListProps) {
  return (
    <ul className="mt-2 grid gap-2 md:grid-cols-2">
      {techniques.map((technique) => (
        <PracticeTechniqueCard key={technique.id} onRepsChange={onRepsChange} reps={draft[technique.id] ?? 0} technique={technique} />
      ))}
    </ul>
  )
}

const chipClass = (active: boolean) =>
  `min-h-11 shrink-0 whitespace-nowrap rounded-md border px-3.5 text-xs font-bold transition-colors ${active ? 'border-cyan-500/50 bg-cyan-500/15 text-accent-text' : 'border-edge-strong bg-surface-1 text-ink-3 hover:text-ink'}`

interface PracticeTechniquePickerProps extends PracticeListProps {
  category: TechniqueCategory
  program: Program
  onBack: () => void
  headingRef: Ref<HTMLHeadingElement>
}

/** Paso 2: técnicas de una categoría. Las asignadas primero; el catálogo, a un toque. */
export function PracticeTechniquePicker({ category, program, techniques, draft, onRepsChange, onBack, headingRef }: PracticeTechniquePickerProps) {
  const [showCatalog, setShowCatalog] = useState(false)
  const [subCategory, setSubCategory] = useState('ALL')
  const [programFilter, setProgramFilter] = useState<ProgramFilter>(program)
  const [bandToggles, setBandToggles] = useState<Record<string, boolean>>({})

  const inCategory = techniques.filter((technique) => technique.category === category)
  const assigned = inCategory.filter((technique) => technique.assigned)
  const hasAssigned = assigned.length > 0
  const isCatalog = showCatalog || !hasAssigned
  const source = isCatalog ? inCategory : assigned

  const subCategories = subCategoryOptions(category, source)
  const visible = subCategory === 'ALL'
    ? source
    : source.filter((technique) => technique.kihonCategory === subCategory || technique.kumiteCategory === subCategory)
  const kataGroups = category === 'KATA' && isCatalog ? buildKataGroups(inCategory, programFilter) : []

  const toggleCatalog = () => {
    setShowCatalog((current) => !current)
    setSubCategory('ALL')
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button aria-label="Volver a elegir qué entrenaste" className="flex size-11 shrink-0 items-center justify-center rounded-md border border-edge-strong bg-surface-1 text-ink-2 transition-colors hover:bg-surface-3" onClick={onBack} type="button">
          <ArrowLeft aria-hidden="true" className="size-5" />
        </button>
        <div className="min-w-0">
          <h4 className="scroll-mt-24 font-display text-lg font-extrabold text-ink outline-none" ref={headingRef} tabIndex={-1}>{TECHNIQUE_CATEGORY_LABELS[category]}</h4>
          <p className="text-xs text-ink-3">{isCatalog ? 'Todo el catálogo' : 'Tus técnicas asignadas'}. Toca para sumar repeticiones.</p>
        </div>
      </div>

      {subCategories.length > 1 && (
        <div aria-label={`Tipos de ${TECHNIQUE_CATEGORY_LABELS[category]}`} className="scrollbar-thin-x flex gap-2 overflow-x-auto pb-1" role="group">
          {[{ id: 'ALL', label: 'Todas' }, ...subCategories].map(({ id, label }) => (
            <button aria-pressed={subCategory === id} className={chipClass(subCategory === id)} key={id} onClick={() => setSubCategory(id)} type="button">{label}</button>
          ))}
        </div>
      )}

      {category === 'KATA' && isCatalog && (
        <div aria-label="Programa de las katas" className="flex gap-2" role="group">
          {([['YOUTH', 'Niños'], ['ADULT', 'Adultos'], ['ALL', 'Todos']] as const).map(([value, label]) => (
            <button aria-pressed={programFilter === value} className={`${chipClass(programFilter === value)} flex-1 sm:flex-none`} key={value} onClick={() => setProgramFilter(value)} type="button">{label}</button>
          ))}
        </div>
      )}

      {category === 'KATA' && !isCatalog && <PracticeCards draft={draft} onRepsChange={onRepsChange} techniques={sortKatas(assigned, program)} />}

      {category === 'KATA' && isCatalog && (
        kataGroups.length === 0 ? (
          <p className="rounded-md border border-dashed border-edge-strong px-3 py-4 text-center text-xs text-ink-3">No hay katas de este programa. Prueba con «Todos».</p>
        ) : kataGroups.map((group, index) => {
          const isOpen = bandToggles[group.key] ?? index === 0
          return (
            <div className="overflow-hidden rounded-lg border border-edge-strong" key={group.key}>
              <button aria-expanded={isOpen} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-3/40" onClick={() => setBandToggles((current) => ({ ...current, [group.key]: !isOpen }))} type="button">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-ink-2">{group.label}</span>
                  <span aria-hidden="true" className="mt-1 flex flex-wrap gap-1.5">
                    {group.belts.map((belt) => (
                      <span className="inline-block h-3 w-5 rounded-sm border border-ink-4" key={belt.key} style={{ backgroundColor: belt.beltColor }} />
                    ))}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-ink-3">{group.items.length}</span>
                <ChevronDown aria-hidden="true" className={`size-4 shrink-0 text-ink-3 transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && <div className="border-t border-edge px-2 pb-2"><PracticeCards draft={draft} onRepsChange={onRepsChange} techniques={group.items} /></div>}
            </div>
          )
        })
      )}

      {category !== 'KATA' && <PracticeSectionList draft={draft} onRepsChange={onRepsChange} techniques={visible} />}

      {hasAssigned && inCategory.length > assigned.length && (
        <button className="min-h-11 w-full rounded-md border border-edge-strong bg-surface-1 px-4 text-xs font-bold text-ink-2 transition-colors hover:bg-surface-3" onClick={toggleCatalog} type="button">
          {showCatalog ? 'Ver solo las mías' : `Ver todo el catálogo (${inCategory.length})`}
        </button>
      )}
    </div>
  )
}
