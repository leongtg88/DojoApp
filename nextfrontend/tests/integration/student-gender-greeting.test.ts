import { beforeEach, describe, expect, it } from 'vitest'

const { db, resetDb } = await import('./db')
const { createSchool, createBranch } = await import('./fixtures')
const { getStudentDashboardSummary } = await import('@/lib/dashboard/student-queries')

beforeEach(async () => {
  await resetDb()
})

async function createStudent(firstName: string, gender: 'FEMALE' | 'MALE' | null = null) {
  const school = await createSchool()
  const branch = await createBranch(school.id)
  const student = await db.student.create({
    data: { schoolId: school.id, branchId: branch.id, firstName, lastName: 'Uno', dateOfBirth: new Date('2012-01-01T00:00:00.000Z'), gender },
    select: { id: true },
  })
  return { schoolId: school.id, branchId: branch.id, studentId: student.id }
}

const applicant = (name: string, sexo: string, studentId?: string) => ({
  name,
  dateOfBirth: new Date('2012-01-01T00:00:00.000Z'),
  profileData: { sexo },
  ...(studentId ? { studentId } : {}),
})

// El saludo del Inicio depende de este dato (Bienvenido / Bienvenida).
describe('género del alumno en el resumen', () => {
  it('sin género en el expediente usa el sexo de su propia ficha, no el de un hermano', async () => {
    const { schoolId, branchId, studentId } = await createStudent('Ana')
    await db.enrollment.create({
      data: {
        schoolId,
        branchId,
        origin: 'FORM',
        contactEmail: 'familia@test.dev',
        studentId,
        applicants: { create: [applicant('Beto Uno', 'Masculino'), applicant('Ana Uno', 'Femenino', studentId)] },
      },
    })

    expect((await getStudentDashboardSummary(studentId))?.profile.gender).toBe('FEMALE')
  })

  it('usa la ficha de una inscripción individual aunque no esté enlazada al alumno', async () => {
    const { schoolId, branchId, studentId } = await createStudent('Beto')
    await db.enrollment.create({
      data: { schoolId, branchId, studentId, origin: 'FORM', contactEmail: 'familia@test.dev', applicants: { create: [applicant('Beto Uno', 'Masculino')] } },
    })

    expect((await getStudentDashboardSummary(studentId))?.profile.gender).toBe('MALE')
  })

  it('no adivina si la inscripción tiene varios aspirantes sin enlazar', async () => {
    const { schoolId, branchId, studentId } = await createStudent('Alex')
    await db.enrollment.create({
      data: { schoolId, branchId, studentId, origin: 'FORM', contactEmail: 'familia@test.dev', applicants: { create: [applicant('Ana Uno', 'Femenino'), applicant('Beto Uno', 'Masculino')] } },
    })

    expect((await getStudentDashboardSummary(studentId))?.profile.gender).toBeNull()
  })

  it('el género del expediente manda sobre el del formulario', async () => {
    const { schoolId, branchId, studentId } = await createStudent('Ana', 'FEMALE')
    await db.enrollment.create({
      data: { schoolId, branchId, studentId, origin: 'FORM', contactEmail: 'familia@test.dev', applicants: { create: [applicant('Ana Uno', 'Masculino', studentId)] } },
    })

    expect((await getStudentDashboardSummary(studentId))?.profile.gender).toBe('FEMALE')
  })
})
