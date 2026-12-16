import { describe, expect, it } from 'vitest'
import {
  MAX_PRACTICE_REPS,
  MAX_PRACTICE_TECHNIQUES,
  REPS_INCREMENTS,
  draftRepsByCategory,
  draftToPracticeLines,
  draftTotalReps,
  setDraftReps,
} from '@/lib/dashboard/practice-draft'

describe('borrador de práctica', () => {
  it('propone pasos pequeños en kata y por series en kihon', () => {
    expect(REPS_INCREMENTS.KATA).toEqual([1, 3, 5])
    expect(REPS_INCREMENTS.KIHON).toEqual([10, 20, 50])
  })

  it('anota, reemplaza y quita la técnica al llegar a 0', () => {
    const added = setDraftReps({}, 'a', 10)
    expect(added).toEqual({ draft: { a: 10 }, limit: null })
    expect(setDraftReps(added.draft, 'a', 30).draft).toEqual({ a: 30 })
    expect(setDraftReps(added.draft, 'a', 0).draft).toEqual({})
    expect(setDraftReps(added.draft, 'a', -5).draft).toEqual({})
    expect(setDraftReps(added.draft, 'a', Number.NaN).draft).toEqual({})
  })

  it('no admite más técnicas que la API, pero deja editar las anotadas', () => {
    const full = Object.fromEntries(Array.from({ length: MAX_PRACTICE_TECHNIQUES }, (_, index) => [`t${index}`, 1]))
    expect(setDraftReps(full, 'extra', 1)).toEqual({ draft: full, limit: 'TECHNIQUES' })
    expect(setDraftReps(full, 't0', 5)).toMatchObject({ draft: { t0: 5 }, limit: null })
  })

  it('recorta al máximo de repeticiones sumando todas las técnicas', () => {
    const result = setDraftReps({ a: MAX_PRACTICE_REPS - 10 }, 'b', 50)
    expect(result.limit).toBe('REPS')
    expect(result.draft.b).toBe(10)
    expect(draftTotalReps(result.draft)).toBe(MAX_PRACTICE_REPS)
    expect(setDraftReps(result.draft, 'c', 1)).toEqual({ draft: result.draft, limit: 'REPS' })
  })

  it('suma por categoría y arma las líneas de la API', () => {
    const draft = { a: 3, b: 10, c: 20 }
    expect(draftRepsByCategory(draft, [
      { id: 'a', category: 'KATA' },
      { id: 'b', category: 'KIHON' },
      { id: 'c', category: 'KIHON' },
      { id: 'd', category: 'BUNKAI' },
    ])).toEqual({ KATA: 3, KIHON: 30, KUMITE: 0, BUNKAI: 0 })
    expect(draftToPracticeLines({ a: 3 }, 'FUERA')).toEqual([{ techniqueId: 'a', repetitions: 3, place: 'FUERA' }])
  })
})
