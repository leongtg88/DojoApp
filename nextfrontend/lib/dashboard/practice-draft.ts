import { ATTENDANCE_LIMITS } from '@/lib/dashboard/attendance-limits'
import type { PracticePlace, TechniqueCategory } from '@/types/dashboard'

/**
 * Borrador del registro de repeticiones (alumno): técnica → repeticiones.
 * Solo contiene cantidades mayores que 0; llegar a 0 quita la técnica.
 * Módulo puro: lo comparten la UI y las pruebas.
 */
export type PracticeDraft = Readonly<Record<string, number>>

/**
 * Botones de suma rápida. En kata una repetición es una ejecución completa, por
 * eso los pasos son pequeños; en kihon se practica por series.
 */
export const REPS_INCREMENTS: Readonly<Record<TechniqueCategory, readonly [number, number, number]>> = {
  KATA: [1, 3, 5],
  KIHON: [10, 20, 50],
  KUMITE: [1, 5, 10],
  BUNKAI: [1, 5, 10],
}

/** Topes que valida `POST /api/dashboard/student/practice` en cada petición. */
export const MAX_PRACTICE_TECHNIQUES = 30
export const MAX_PRACTICE_REPS = ATTENDANCE_LIMITS.maxDailySelfReportedReps

export type PracticeDraftLimit = 'TECHNIQUES' | 'REPS'

export interface PracticeDraftUpdate {
  draft: PracticeDraft
  /** Tope alcanzado con este cambio; `null` si se aplicó completo. */
  limit: PracticeDraftLimit | null
}

export function draftTotalReps(draft: PracticeDraft): number {
  return Object.values(draft).reduce((total, reps) => total + reps, 0)
}

/** Fija las repeticiones de una técnica respetando los topes de la API. */
export function setDraftReps(draft: PracticeDraft, techniqueId: string, value: number): PracticeDraftUpdate {
  const requested = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0
  const { [techniqueId]: current, ...rest } = draft

  if (requested === 0) return { draft: rest, limit: null }
  if (current === undefined && Object.keys(rest).length >= MAX_PRACTICE_TECHNIQUES) {
    return { draft, limit: 'TECHNIQUES' }
  }

  const reps = Math.min(requested, MAX_PRACTICE_REPS - draftTotalReps(rest))
  const limit = reps < requested ? 'REPS' : null
  return { draft: reps > 0 ? { ...draft, [techniqueId]: reps } : rest, limit }
}

/** Repeticiones anotadas por categoría (para la insignia de los botones grandes). */
export function draftRepsByCategory(
  draft: PracticeDraft,
  techniques: ReadonlyArray<{ id: string; category: TechniqueCategory }>,
): Record<TechniqueCategory, number> {
  const totals: Record<TechniqueCategory, number> = { KATA: 0, KIHON: 0, KUMITE: 0, BUNKAI: 0 }
  for (const technique of techniques) totals[technique.category] += draft[technique.id] ?? 0
  return totals
}

/** Líneas que espera la API de práctica. */
export function draftToPracticeLines(draft: PracticeDraft, place: PracticePlace) {
  return Object.entries(draft).map(([techniqueId, repetitions]) => ({ techniqueId, repetitions, place }))
}
