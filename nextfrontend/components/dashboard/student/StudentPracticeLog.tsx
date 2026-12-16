'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarDays, Repeat, Search } from 'lucide-react'
import type { PracticePlace, StudentPracticeTechniqueOption, TechniqueCategory } from '@/types/dashboard'
import { KIHON_CATEGORY_SHORT_LABELS } from '@/lib/dashboard/kihon-categories'
import { KUMITE_CATEGORY_SHORT_LABELS } from '@/lib/dashboard/kumite-categories'
import { TECHNIQUE_CATEGORIES, TECHNIQUE_CATEGORY_LABELS } from '@/lib/dashboard/technique-format'
import {
  MAX_PRACTICE_REPS,
  MAX_PRACTICE_TECHNIQUES,
  draftRepsByCategory,
  draftToPracticeLines,
  draftTotalReps,
  setDraftReps,
  type PracticeDraft,
  type PracticeDraftLimit,
} from '@/lib/dashboard/practice-draft'
import { formatCalendarDate } from '@/lib/format/datetime'
import { COPY } from '@/lib/ui/copy'
import { DatePicker } from '@/components/ui/date-picker'
import { EmptyState } from '@/components/common/EmptyState'
import { PracticeCategoryGrid } from './practice/PracticeCategoryGrid'
import { PracticeSaveBar } from './practice/PracticeSaveBar'
import { PracticeSuccess, type SavedPracticeLine } from './practice/PracticeSuccess'
import { PracticeSectionList, PracticeTechniquePicker } from './practice/PracticeTechniquePicker'

interface StudentPracticeLogProps {
  techniques: StudentPracticeTechniqueOption[]
  program: 'ADULT' | 'YOUTH'
  studentId?: string
}

interface SavedPractice {
  lines: SavedPracticeLine[]
  date: string
  place: PracticePlace
  warning: string | null
}

interface PracticeResponse {
  practiceWarning?: string
  logs?: Array<{ logId: string; techniqueId: string; repetitions: number }>
}

const PLACE_LABELS: Record<PracticePlace, string> = { DOJO: 'En el dojo', FUERA: 'Fuera del dojo' }

const LIMIT_MESSAGES: Record<PracticeDraftLimit, string> = {
  TECHNIQUES: `Puedes guardar hasta ${MAX_PRACTICE_TECHNIQUES} técnicas a la vez. Guarda estas y sigue con las demás.`,
  REPS: `Llegaste al máximo de ${MAX_PRACTICE_REPS} repeticiones por registro.`,
}

const CATEGORY_PARAM = 'categoria'

const pad = (value: number) => String(value).padStart(2, '0')
const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

function matchesSearch(technique: StudentPracticeTechniqueOption, search: string): boolean {
  return [
    technique.name,
    technique.japaneseName ?? '',
    TECHNIQUE_CATEGORY_LABELS[technique.category],
    technique.kihonCategory ? KIHON_CATEGORY_SHORT_LABELS[technique.kihonCategory] : '',
    technique.kumiteCategory ? KUMITE_CATEGORY_SHORT_LABELS[technique.kumiteCategory] : '',
  ].some((value) => value.toLocaleLowerCase('es').includes(search))
}

/**
 * Registro de repeticiones: elegir categoría → sumar repeticiones → guardar.
 * Lo anotado vive en un borrador que se envía en una sola petición (la API
 * limita los registros por hora), y la categoría vive en la URL para que el
 * gesto «atrás» del móvil vuelva al inicio sin perder el borrador.
 */
export function StudentPracticeLog({ techniques, program, studentId }: StudentPracticeLogProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const studentHeader: Record<string, string> = studentId ? { 'X-Student-Id': studentId } : {}

  const now = new Date()
  const today = dateKey(now)
  const minDate = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6))

  const [draft, setDraft] = useState<PracticeDraft>({})
  const [practiceDate, setPracticeDate] = useState(today)
  const [place, setPlace] = useState<PracticePlace>('DOJO')
  const [isContextOpen, setIsContextOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isCorrecting, setIsCorrecting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [saved, setSaved] = useState<SavedPractice | null>(null)

  const categoryParam = searchParams.get(CATEGORY_PARAM)?.toUpperCase()
  const category = TECHNIQUE_CATEGORIES.find((id) =>
    id === categoryParam && techniques.some((technique) => technique.category === id),
  ) ?? null

  const pickerHeadingRef = useRef<HTMLHeadingElement>(null)
  const categoryButtons = useRef(new Map<TechniqueCategory, HTMLButtonElement>())
  const previousCategory = useRef(category)
  const hasPushedCategory = useRef(false)

  // El foco acompaña el cambio de paso: al título al entrar, al botón al volver.
  useEffect(() => {
    if (previousCategory.current === category) return
    if (category) {
      pickerHeadingRef.current?.focus()
    } else {
      hasPushedCategory.current = false
      if (previousCategory.current) categoryButtons.current.get(previousCategory.current)?.focus()
    }
    previousCategory.current = category
  }, [category])

  const techniqueById = new Map(techniques.map((technique) => [technique.id, technique]))
  const techniqueCount = Object.keys(draft).length
  const contextLabel = `${practiceDate === today ? 'Hoy' : formatCalendarDate(practiceDate)} · ${PLACE_LABELS[place]}`
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('es')
  const searchResults = normalizedSearch ? techniques.filter((technique) => matchesSearch(technique, normalizedSearch)) : []

  function openCategory(next: TechniqueCategory) {
    const params = new URLSearchParams(searchParams.toString())
    params.set(CATEGORY_PARAM, next.toLowerCase())
    hasPushedCategory.current = true
    window.history.pushState(null, '', `?${params.toString()}`)
  }

  function closeCategory() {
    if (!category) return
    if (hasPushedCategory.current) {
      window.history.back()
      return
    }
    // Se entró con la categoría en el enlace: no hay un paso anterior al que volver.
    const params = new URLSearchParams(searchParams.toString())
    params.delete(CATEGORY_PARAM)
    const query = params.toString()
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname)
  }

  function changeReps(techniqueId: string, reps: number) {
    const update = setDraftReps(draft, techniqueId, reps)
    setDraft(update.draft)
    setMessage(update.limit ? LIMIT_MESSAGES[update.limit] : null)
  }

  async function handleSave() {
    if (isSubmitting || techniqueCount === 0) return
    setIsSubmitting(true)
    setMessage(null)

    try {
      const response = await fetch('/api/dashboard/student/practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...studentHeader },
        body: JSON.stringify({
          practiceLogs: draftToPracticeLines(draft, place),
          date: new Date(`${practiceDate}T12:00:00`).toISOString(),
        }),
      })

      if (!response.ok) {
        const body = await response.json().catch(() => null) as { error?: string } | null
        setMessage(body?.error ?? COPY.errors.generic)
        return
      }

      const payload = await response.json() as PracticeResponse
      const logs = payload.logs ?? []
      if (logs.length === 0) {
        setMessage(payload.practiceWarning ?? COPY.errors.generic)
        return
      }

      setSaved({
        lines: logs.map((log) => ({ ...log, wasReady: techniqueById.get(log.techniqueId)?.readyForEvaluation ?? false })),
        date: practiceDate,
        place,
        warning: payload.practiceWarning ?? null,
      })
      setDraft({})
      setSearchTerm('')
      setPracticeDate(today)
      setPlace('DOJO')
      setIsContextOpen(false)
      closeCategory()
      router.refresh()
    } catch {
      setMessage(COPY.errors.network)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Corregir lo recién guardado: elimina esos registros y devuelve las
  // cantidades al borrador. Un 404 significa que ya se borró en otro intento.
  async function handleCorrect() {
    if (!saved || isCorrecting) return
    setIsCorrecting(true)
    setMessage(null)

    try {
      const responses = await Promise.all(saved.lines.map((line) =>
        fetch(`/api/dashboard/student/techniques/${line.techniqueId}/practice?logId=${encodeURIComponent(line.logId)}`, {
          method: 'DELETE',
          headers: { ...studentHeader },
        }),
      ))

      if (responses.some((response) => !response.ok && response.status !== 404)) {
        setMessage('No se pudieron deshacer todas las repeticiones. Toca «Corregir» otra vez.')
        return
      }

      setDraft(Object.fromEntries(saved.lines.map((line) => [line.techniqueId, line.repetitions])))
      setPracticeDate(saved.date)
      setPlace(saved.place)
      setSaved(null)
      router.refresh()
    } catch {
      setMessage(COPY.errors.network)
    } finally {
      setIsCorrecting(false)
    }
  }

  // Se repasa y edita desde el inicio, sin volver a buscar cada técnica.
  const draftedTechniques = techniques.filter((technique) => technique.id in draft)

  return (
    <section className="rounded-xl border border-edge bg-surface-2 p-4 shadow-sm sm:p-5">
      <h3 className="flex items-center gap-2 font-display text-lg font-extrabold text-ink">
        <Repeat aria-hidden="true" className="size-5 shrink-0 text-accent" />
        Registrar repeticiones
      </h3>
      {techniques.length > 0 && !saved && !category && (
        <p className="mt-0.5 text-xs text-ink-3">Elige una categoría. Puedes combinar varias antes de guardar.</p>
      )}

      {techniques.length === 0 ? (
        <p className="mt-4 rounded-md border border-dashed border-edge-strong px-3 py-4 text-center text-xs text-ink-3">Aún no hay técnicas en el catálogo de la escuela. Pídele a tu sensei que las cree para poder registrar repeticiones.</p>
      ) : (
        <div className="mt-4">
          {saved ? (
            <PracticeSuccess
              isCorrecting={isCorrecting}
              lines={saved.lines}
              message={message}
              onContinue={() => {
                setSaved(null)
                setMessage(null)
              }}
              onCorrect={handleCorrect}
              techniqueById={techniqueById}
              warning={saved.warning}
            />
          ) : category ? (
            <PracticeTechniquePicker
              category={category}
              draft={draft}
              headingRef={pickerHeadingRef}
              key={category}
              onBack={closeCategory}
              onRepsChange={changeReps}
              program={program}
              techniques={techniques}
            />
          ) : (
            <div className="space-y-4">
              <PracticeCategoryGrid
                buttonRef={(id, element) => {
                  if (element) categoryButtons.current.set(id, element)
                  else categoryButtons.current.delete(id)
                }}
                draftReps={draftRepsByCategory(draft, techniques)}
                onSelect={openCategory}
                techniques={techniques}
              />

              <label className="relative block">
                <span className="sr-only">Buscar en todas las técnicas</span>
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-accent" />
                <input className="h-11 w-full rounded-md border border-edge-strong bg-surface-1 pl-10 pr-3 text-sm text-ink outline-none placeholder:text-ink-3 focus:border-cyan-500" onChange={(event) => setSearchTerm(event.target.value)} placeholder="Buscar en todas las técnicas" type="search" value={searchTerm} />
              </label>

              {normalizedSearch && (
                searchResults.length === 0 ? (
                  <EmptyState
                    action={{ label: 'Borrar búsqueda', onClick: () => setSearchTerm('') }}
                    description="Prueba con otro nombre o elige una categoría."
                    title="No encontramos esa técnica"
                    variant="inline"
                  />
                ) : <PracticeSectionList draft={draft} onRepsChange={changeReps} techniques={searchResults} />
              )}

              {!normalizedSearch && draftedTechniques.length > 0 && (
                <div>
                  <h4 className="text-sm font-bold text-ink">Lo que llevas anotado</h4>
                  <div className="mt-3">
                    <PracticeSectionList draft={draft} onRepsChange={changeReps} techniques={draftedTechniques} />
                  </div>
                </div>
              )}

              <div className="rounded-md border border-edge-strong bg-surface-1">
                <div className="flex min-h-12 items-center justify-between gap-3 pl-3 pr-1">
                  <p className="flex min-w-0 items-center gap-2 text-sm text-ink-2">
                    <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-accent" />
                    <span className="truncate">{contextLabel}</span>
                  </p>
                  <button aria-controls="practice-context" aria-expanded={isContextOpen} aria-label={isContextOpen ? 'Cerrar fecha y lugar' : 'Cambiar fecha y lugar'} className="min-h-11 shrink-0 rounded-md px-3 text-xs font-bold text-accent transition-colors hover:bg-surface-3" onClick={() => setIsContextOpen((open) => !open)} type="button">
                    {isContextOpen ? 'Listo' : 'Cambiar'}
                  </button>
                </div>
                {isContextOpen && (
                  <div className="grid gap-3 border-t border-edge p-3 sm:grid-cols-2" id="practice-context">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-ink-2" htmlFor="practice-date">Fecha de la práctica</label>
                      <DatePicker className="min-h-11" id="practice-date" max={today} min={minDate} onChange={setPracticeDate} value={practiceDate} />
                    </div>
                    <div aria-labelledby="practice-place-label" role="group">
                      <p className="mb-1.5 text-xs font-semibold text-ink-2" id="practice-place-label">Lugar</p>
                      <div className="flex gap-2">
                        {(['DOJO', 'FUERA'] as const).map((value) => (
                          <button aria-pressed={place === value} className={`min-h-11 flex-1 rounded-md border px-2 text-xs font-bold transition-colors ${place === value ? 'border-cyan-500/50 bg-cyan-500/15 text-accent-text' : 'border-edge-strong text-ink-3 hover:text-ink'}`} key={value} onClick={() => setPlace(value)} type="button">{PLACE_LABELS[value]}</button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {!saved && techniqueCount > 0 && (
        <PracticeSaveBar
          context={contextLabel}
          detail={draftedTechniques.map((technique) => `${technique.name} ×${draft[technique.id]}`).join(' · ')}
          isSubmitting={isSubmitting}
          message={message}
          onSave={handleSave}
          techniqueCount={techniqueCount}
          totalReps={draftTotalReps(draft)}
        />
      )}
    </section>
  )
}
