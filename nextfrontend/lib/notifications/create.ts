import { db } from '@/lib/db'
import type { NotificationType, Prisma } from '@/lib/generated/prisma'
import { buildNotificationHref } from './links'
import { sendsPush } from './push-policy'
import { buildNotificationContent } from './types'
import { dispatchStaffNotification, dispatchStudentNotification } from '@/lib/integrations/whatsapp'
import { sendPushToUsers } from '@/lib/push/web-push'

/** Tipos de asistencia que no deben acumularse: se refresca el aviso sin leer. */
const DEDUPE_NOTIFICATION_TYPES = new Set<NotificationType>([
  'ATTENDANCE_CONFIRMED',
  'ATTENDANCE_PUNCHED',
  'ATTENDANCE_ABSENCE_REPORTED',
  'ATTENDANCE_JUSTIFICATION_REVIEWED',
])

interface NotifyAssignmentParams {
  type: NotificationType
  studentId: string
  count?: number
  data?: Prisma.InputJsonValue
}

interface CreateForRecipientsParams {
  userIds: (string | null | undefined)[]
  studentId: string | null
  studentName: string
  type: NotificationType
  count: number
  data?: Prisma.InputJsonValue
}

async function createForRecipients({
  userIds,
  studentId,
  studentName,
  type,
  count,
  data,
}: CreateForRecipientsParams): Promise<void> {
  const recipients = [...new Set(userIds.filter((id): id is string => Boolean(id)))]

  if (recipients.length === 0) {
    return
  }

  const jsonData = (data ?? {}) as Prisma.InputJsonValue
  const content = buildNotificationContent(type, {
    studentName,
    studentId: studentId ?? '',
    count,
    data: (jsonData ?? {}) as Record<string, unknown>,
  })

  // Para avisos de asistencia evitamos duplicados del mismo alumno/día: si el
  // destinatario ya tiene uno sin leer del mismo tipo, se actualiza en su lugar
  // (evita que cada corrección del pase de lista sume una notificación nueva).
  const dedupes = studentId !== null && DEDUPE_NOTIFICATION_TYPES.has(type)
  let newRecipients = recipients

  if (dedupes) {
    const existing = await db.notification.findMany({
      where: { userId: { in: recipients }, studentId, type, readAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, userId: true },
    })
    const existingByUser = new Map<string, string>()
    for (const row of existing) {
      if (!existingByUser.has(row.userId)) existingByUser.set(row.userId, row.id)
    }

    for (const notificationId of existingByUser.values()) {
      await db.notification.update({
        where: { id: notificationId },
        data: { title: content.title, body: content.body, link: content.link, priority: content.priority, data: jsonData, createdAt: new Date() },
      })
    }

    newRecipients = recipients.filter((userId) => !existingByUser.has(userId))
  }

  if (newRecipients.length > 0) {
    await db.notification.createMany({
      data: newRecipients.map((userId) => ({
        userId,
        studentId,
        type,
        title: content.title,
        body: content.body,
        link: content.link,
        priority: content.priority,
        data: jsonData,
      })),
    })
  }

  if (!sendsPush(type)) return

  // Va después de guardar para que el contador del ícono incluya este aviso.
  // Best-effort: `sendPushToUsers` nunca lanza.
  await sendPushToUsers(recipients, {
    title: content.title,
    body: content.body,
    url: buildNotificationHref(content.link, studentId),
    // Los avisos que se refrescan en la campana también se reemplazan en el teléfono.
    ...(dedupes ? { tag: `${type}:${studentId}` } : {}),
  })
}

/**
 * Crea notificaciones in-app para un alumno y sus tutores.
 * Es "best-effort": nunca lanza error para no romper el flujo de negocio que la invoca.
 */
export async function notifyAssignment({
  type,
  studentId,
  count = 1,
  data,
}: NotifyAssignmentParams): Promise<void> {
  try {
    const student = await db.student.findUnique({
      where: { id: studentId },
      select: {
        id: true,
        firstName: true,
        userId: true,
        guardianId: true,
        guardians: { select: { guardianId: true } },
      },
    })

    if (!student) {
      return
    }

    const recipients = [
      student.userId,
      student.guardianId,
      ...student.guardians.map((entry) => entry.guardianId),
    ]

    await createForRecipients({
      userIds: recipients,
      studentId: student.id,
      studentName: student.firstName,
      type,
      count,
      data,
    })

    await dispatchStudentNotification({
      type,
      studentId: student.id,
      studentName: student.firstName,
      count,
      data: (data ?? {}) as Record<string, unknown>,
    })
  } catch (error) {
    console.error('[notifications] No fue posible crear la notificación', type, studentId, error)
  }
}

/**
 * Crea notificaciones in-app para los administradores de la escuela del alumno.
 * Es "best-effort": nunca lanza error para no romper el flujo de negocio que la invoca.
 */
export async function notifySchoolStaff({
  type,
  studentId,
  count = 1,
  data,
}: NotifyAssignmentParams): Promise<void> {
  try {
    const student = await db.student.findUnique({
      where: { id: studentId },
      select: { id: true, firstName: true, schoolId: true },
    })

    if (!student) {
      return
    }

    const staff = await db.user.findMany({
      where: { roles: { has: 'SCHOOL_ADMIN' }, schoolId: student.schoolId },
      select: { id: true },
    })

    await createForRecipients({
      userIds: staff.map((member) => member.id),
      studentId: student.id,
      studentName: student.firstName,
      type,
      count,
      data,
    })

    await dispatchStaffNotification({
      type,
      studentName: student.firstName,
      data: (data ?? {}) as Record<string, unknown>,
    })
  } catch (error) {
    console.error('[notifications] No fue posible crear la notificación al staff', type, studentId, error)
  }
}

/**
 * Crea una notificación in-app para un usuario concreto (p. ej. el instructor
 * asignado a una reposición). Best-effort: nunca lanza.
 */
export async function notifyUser({
  userId,
  type,
  studentId,
  studentName,
  data,
}: {
  userId: string
  type: NotificationType
  studentId: string
  studentName: string
  data?: Prisma.InputJsonValue
}): Promise<void> {
  try {
    await createForRecipients({
      userIds: [userId],
      studentId,
      studentName,
      type,
      count: 1,
      data,
    })
  } catch (error) {
    console.error('[notifications] No fue posible crear la notificación al usuario', type, userId, error)
  }
}

/**
 * Crea notificaciones in-app para el staff cuando se recibe una reseña pública:
 * los administradores de la escuela dueña de la reseña y todos los superadmins.
 * Es "best-effort": nunca lanza error para no romper el flujo público.
 */
export async function notifyReviewSubmitted({
  schoolId,
  reviewId,
  authorName,
  rating,
}: {
  schoolId: string | null
  reviewId: string
  authorName: string
  rating: number
}): Promise<void> {
  try {
    const orClauses: Prisma.UserWhereInput[] = [{ roles: { has: 'SUPERADMIN' } }]

    if (schoolId) {
      orClauses.push({ roles: { has: 'SCHOOL_ADMIN' }, schoolId })
    }

    const staff = await db.user.findMany({
      where: { OR: orClauses },
      select: { id: true },
    })

    await createForRecipients({
      userIds: staff.map((member) => member.id),
      studentId: null,
      studentName: authorName,
      type: 'REVIEW_SUBMITTED',
      count: 1,
      data: { reviewId, authorName, rating },
    })
  } catch (error) {
    console.error('[notifications] No fue posible crear la notificación de reseña', reviewId, error)
  }
}
