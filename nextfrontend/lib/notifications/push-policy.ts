import type { NotificationType } from '@/lib/generated/prisma'

/**
 * Qué avisos, además de quedar en la campana, se envían como push al teléfono.
 * Es un `Record` completo a propósito: al añadir un `NotificationType` nuevo,
 * TypeScript obliga a decidir aquí si interrumpe a la persona o no.
 */
const SENDS_PUSH: Record<NotificationType, boolean> = {
  TECHNIQUES_ASSIGNED: true,
  TECHNIQUES_REMOVED: false,
  RANK_PROMOTED: true,
  KATAS_UNLOCKED: true,
  CLASS_ENROLLED: true,
  CLASS_REMOVED: true,
  PLAN_ASSIGNED: false,
  SCHOLARSHIP_ASSIGNED: false,
  DOCUMENT_APPROVED: true,
  DOCUMENT_REJECTED: true,
  DOCUMENT_UPLOADED: true,
  // Saldría en cada clase de cada alumno: solo en la campana.
  ATTENDANCE_CONFIRMED: false,
  ATTENDANCE_PUNCHED: false,
  ATTENDANCE_ABSENCE_REPORTED: true,
  ATTENDANCE_JUSTIFICATION_REVIEWED: true,
  ONLINE_RECOVERY_SCHEDULED: true,
  ONLINE_RECOVERY_RESCHEDULED: true,
  ONLINE_RECOVERY_COMPLETED: true,
  ONLINE_RECOVERY_CANCELLED: true,
  ONLINE_RECOVERY_NO_SHOW: true,
  ONLINE_RECOVERY_COST_INFORMED: true,
  ONLINE_RECOVERY_ASSIGNED: true,
  TECHNIQUE_APPROVED: false,
  TECHNIQUE_EVALUATED: true,
  REVIEW_SUBMITTED: true,
}

export function sendsPush(type: NotificationType): boolean {
  return SENDS_PUSH[type]
}
