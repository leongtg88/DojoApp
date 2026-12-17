import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }))
vi.mock('web-push', () => ({ default: { setVapidDetails: vi.fn(), sendNotification } }))

const { db, resetDb } = await import('./db')
const { createSchool, createBranch, createStudentAccount, createUser } = await import('./fixtures')
const { notifyAssignment, notifySchoolStaff } = await import('@/lib/notifications/create')

async function addDevice(userId: string, name: string) {
  const endpoint = `https://push.example/${name}`
  await db.pushSubscription.create({ data: { userId, endpoint, p256dh: 'p', auth: 'a' } })
  return endpoint
}

function sent() {
  return sendNotification.mock.calls.map(([target, body]) => ({ endpoint: target.endpoint, ...JSON.parse(body) }))
}

async function setup() {
  const school = await createSchool()
  const branch = await createBranch(school.id)
  const account = await createStudentAccount({ schoolId: school.id, branchId: branch.id })
  const student = await addDevice(account.userId, 'alumno')
  return { school, ...account, student }
}

beforeEach(async () => {
  await resetDb()
  vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'publica')
  vi.stubEnv('VAPID_PRIVATE_KEY', 'privada')
  vi.stubEnv('VAPID_SUBJECT', 'mailto:dojo@test.dev')
  sendNotification.mockReset()
})

describe('avisos · push al teléfono', () => {
  it('una evaluación llega al alumno y a su tutor, con enlace al hijo correcto', async () => {
    const { studentId, student } = await setup()
    const guardian = await createUser({ email: 'tutor@test.dev', roles: ['GUARDIAN'] })
    await db.student.update({ where: { id: studentId }, data: { guardianId: guardian.id } })
    const guardianDevice = await addDevice(guardian.id, 'tutor')

    await notifyAssignment({ type: 'TECHNIQUE_EVALUATED', studentId, data: { techniqueName: 'Heian Shodan' } })

    const messages = sent()
    expect(messages.map((message) => message.endpoint).sort()).toEqual([student, guardianDevice].sort())
    for (const message of messages) {
      expect(message.url).toBe(`/dashboard/estudiante/progreso?estudiante=${studentId}`)
      expect(message.badge).toBe(1)
      expect(message.tag).toBeUndefined()
    }
  })

  it('la asistencia confirmada queda solo en la campana', async () => {
    const { studentId, userId } = await setup()
    await notifyAssignment({ type: 'ATTENDANCE_CONFIRMED', studentId })

    expect(await db.notification.count({ where: { userId } })).toBe(1)
    expect(sendNotification).not.toHaveBeenCalled()
  })

  it('un aviso que se actualiza en la campana también se reenvía, con el mismo tag', async () => {
    const { studentId, userId } = await setup()
    const type = 'ATTENDANCE_JUSTIFICATION_REVIEWED' as const
    await notifyAssignment({ type, studentId, data: { status: 'REJECTED' } })
    await notifyAssignment({ type, studentId, data: { status: 'APPROVED' } })

    expect(await db.notification.count({ where: { userId } })).toBe(1)
    expect(sent().map(({ title, tag }) => ({ title, tag }))).toEqual([
      { title: 'Inasistencia rechazada', tag: `${type}:${studentId}` },
      { title: 'Inasistencia justificada', tag: `${type}:${studentId}` },
    ])
  })

  it('avisa a los administradores de la escuela del alumno y no a los de otra', async () => {
    const { school, studentId } = await setup()
    const other = await createSchool('Otra escuela')
    const admin = await createUser({ email: 'admin@test.dev', roles: ['SCHOOL_ADMIN'], schoolId: school.id })
    const outsider = await createUser({ email: 'ajeno@test.dev', roles: ['SCHOOL_ADMIN'], schoolId: other.id })
    const adminDevice = await addDevice(admin.id, 'admin')
    await addDevice(outsider.id, 'ajeno')

    await notifySchoolStaff({ type: 'DOCUMENT_UPLOADED', studentId })

    expect(sent().map((message) => message.endpoint)).toEqual([adminDevice])
  })

  it('un fallo del servicio push no impide guardar el aviso', async () => {
    const { studentId, userId } = await setup()
    vi.spyOn(console, 'error').mockImplementationOnce(() => {})
    sendNotification.mockRejectedValue(new Error('sin red'))

    await expect(notifyAssignment({ type: 'RANK_PROMOTED', studentId })).resolves.toBeUndefined()
    expect(await db.notification.count({ where: { userId } })).toBe(1)
  })
})
