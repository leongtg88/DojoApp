import { describe, expect, it } from 'vitest'
import { applicantRole, requiredDocumentsFor } from '@/lib/enrollment-documents'

describe('documentos obligatorios de la inscripción', () => {
  it('no exige el pasaporte a los menores', () => {
    expect(requiredDocumentsFor('menor')).toEqual(['PROFILE_PHOTO', 'BIRTH_CERTIFICATE'])
  })

  it('sigue exigiendo el pasaporte a los adultos', () => {
    expect(requiredDocumentsFor('adulto')).toEqual(['PROFILE_PHOTO', 'IDENTITY', 'PASSPORT'])
  })

  it('en una inscripción familiar solo el tutor necesita pasaporte', () => {
    expect(requiredDocumentsFor(applicantRole('familiar', 0))).toContain('PASSPORT')
    expect(requiredDocumentsFor(applicantRole('familiar', 1))).not.toContain('PASSPORT')
  })
})
