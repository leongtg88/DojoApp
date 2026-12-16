import 'server-only'

import { db } from '@/lib/db'

/** Campos que el asistente (clase de prueba, cotización) guarda en su solicitud. */
export interface AssistantLeadFields {
  applicantName: string
  interest: string
  schedule?: string | null
  quote: string | null
  contactPhone: string | null
  notes: string | null
  schoolId: string
  branchId: string
}

export type AssistantLeadResult =
  /** Se creó o actualizó la solicitud del asistente. */
  | { status: 'saved'; id: string }
  /**
   * Ya hay una inscripción pendiente del formulario con ese correo. Solo puede
   * haber una PENDING por correo (@@unique([contactEmail, status])), así que el
   * asistente NO la toca: la inscripción real manda sobre el lead.
   */
  | { status: 'form-pending'; id: string }

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002'
}

/**
 * Guarda la solicitud del asistente para `email` sin sobrescribir nunca una
 * inscripción del formulario (origin FORM) que siga pendiente.
 *
 * El caso contrario sí se permite: el formulario de inscripción convierte un
 * lead pendiente en inscripción (app/api/enrollments/family).
 */
export async function saveAssistantLead(email: string, fields: AssistantLeadFields, retry = true): Promise<AssistantLeadResult> {
  const existing = await db.enrollment.findUnique({
    where: { contactEmail_status: { contactEmail: email, status: 'PENDING' } },
    select: { id: true, origin: true },
  })

  if (existing?.origin === 'FORM') {
    return { status: 'form-pending', id: existing.id }
  }

  if (existing) {
    // Condicionado a origin ASSISTANT: si el formulario la convirtió entre la
    // lectura y aquí, no se actualiza nada.
    const { count } = await db.enrollment.updateMany({
      where: { id: existing.id, origin: 'ASSISTANT', status: 'PENDING' },
      data: fields,
    })
    if (count > 0) return { status: 'saved', id: existing.id }
    return retry ? saveAssistantLead(email, fields, false) : { status: 'form-pending', id: existing.id }
  }

  try {
    const created = await db.enrollment.create({
      data: { ...fields, origin: 'ASSISTANT', contactEmail: email },
      select: { id: true },
    })
    return { status: 'saved', id: created.id }
  } catch (error) {
    // Otra petición creó la PENDING de este correo en paralelo: se reevalúa.
    if (retry && isUniqueViolation(error)) return saveAssistantLead(email, fields, false)
    throw error
  }
}
