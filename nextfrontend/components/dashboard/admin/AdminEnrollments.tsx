'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FilePlus2, Trash2 } from 'lucide-react'
import { DatePicker } from '@/components/ui/date-picker'
import { useConfirm } from '@/components/dashboard/shared/useConfirm'
import type { AdminEnrollmentSummary } from '@/types/dashboard'
import { EmptyState } from '@/components/common/EmptyState'
import { kyuLabel } from '@/lib/curriculum/kyu-options'

interface AdminEnrollmentsProps {
    enrollments: AdminEnrollmentSummary[]
}

/** El asistente guarda las cotizaciones con este interés (app/api/assistant/quote). */
const QUOTE_INTEREST = 'Precios / Cotización'

function leadKindLabel(enrollment: AdminEnrollmentSummary): string {
    return enrollment.interest === QUOTE_INTEREST ? 'Cotización' : 'Clase de prueba'
}

export function AdminEnrollments({ enrollments }: AdminEnrollmentsProps) {
    const router = useRouter()
    const [selectedEnrollment, setSelectedEnrollment] = useState<AdminEnrollmentSummary | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const { confirm, dialog } = useConfirm()

    const [firstName, setFirstName] = useState('')
    const [lastName, setLastName] = useState('')
    const [dateOfBirth, setDateOfBirth] = useState('')
    const [gender, setGender] = useState<'FEMALE' | 'MALE' | ''>('')
    const [email, setEmail] = useState('')
    const [applicantId, setApplicantId] = useState('')

    const selectedApplicant = selectedEnrollment?.applicants.find((applicant) => applicant.id === applicantId) ?? selectedEnrollment?.applicants[0] ?? null
    const declaredKarate = (selectedApplicant?.profileData as { haPracticadoKarate?: boolean; kyu?: string } | null | undefined) ?? null

    function sexoToGender(sexo: unknown): 'FEMALE' | 'MALE' | '' {
        if (sexo === 'Femenino') return 'FEMALE'
        if (sexo === 'Masculino') return 'MALE'
        return ''
    }

    function openConversion(enrollment: AdminEnrollmentSummary) {
        const applicant = enrollment.applicants[0]
        const parts = (applicant?.name ?? enrollment.applicantName ?? '').trim().split(/\s+/)
        setSelectedEnrollment(enrollment)
        setFirstName(parts[0] ?? '')
        setLastName(parts.slice(1).join(' '))
        setDateOfBirth(applicant?.dateOfBirth.slice(0, 10) ?? '')
        setGender(sexoToGender(applicant?.profileData?.sexo))
        setEmail((applicant?.profileData as { email?: string } | null)?.email ?? '')
        setApplicantId(applicant?.id ?? '')
        setError(null)
    }

    async function deleteEnrollment(enrollment: AdminEnrollmentSummary) {
        const applicantCount = enrollment.applicants.length
        const label = enrollment.applicantName ?? 'esta inscripción'
        const confirmed = await confirm({
            title: `¿Eliminar la inscripción de ${label}?`,
            message: applicantCount > 0
                ? `Se borrarán ${applicantCount} aspirante${applicantCount === 1 ? '' : 's'} y sus documentos. Esta acción no se puede deshacer.`
                : 'Esta acción no se puede deshacer.',
            confirmLabel: 'Eliminar inscripción',
            isDestructive: true,
        })
        if (!confirmed) return

        setError(null)
        setIsSaving(true)
        try {
            const response = await fetch(`/api/dashboard/admin/enrollments/${enrollment.id}`, { method: 'DELETE' })

            const payload = await response.json().catch(() => ({})) as { error?: string }

            if (!response.ok) {
                setError(payload.error ?? 'No fue posible eliminar esta inscripción.')
                return
            }

            router.refresh()
        } catch (reason: unknown) {
            console.error('[eliminar-inscripcion] error al eliminar:', reason)
            setError(reason instanceof Error ? reason.message : 'No fue posible eliminar esta inscripción. Verifica tu conexión e inténtalo nuevamente.')
        } finally {
            setIsSaving(false)
        }
    }

    async function convertEnrollment(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()

        if (!selectedEnrollment) {
            return
        }

        if (!dateOfBirth) {
            setError('Selecciona la fecha de nacimiento del alumno.')
            return
        }

        setError(null)
        setIsSaving(true)
        try {
            const response = await fetch(`/api/dashboard/admin/enrollments/${selectedEnrollment.id}/convert`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    firstName,
                    lastName,
                    dateOfBirth,
                    gender: gender || undefined,
                    applicantId: applicantId || undefined,
                    email: email.trim() || undefined,
                    contactPhone: selectedEnrollment.contactPhone,
                    medicalInfo: null,
                    emergencyContact: null,
                }),
            })

            const payload = await response.json().catch(() => ({})) as { error?: string; declaredKyu?: string | null; rankAutoAssigned?: boolean }

            if (!response.ok) {
                setError(payload.error ?? 'No fue posible convertir esta inscripción. Verifica los datos e inténtalo nuevamente.')
                return
            }

            // Si el aspirante declaró un grado previo que no se pudo resolver al
            // programa del alumno, se avisa para que el admin ajuste el grado desde
            // la ficha en lugar de quedarse silenciosamente en cinturón blanco.
            if (payload.declaredKyu && payload.rankAutoAssigned === false) {
                setError(`El grado declarado "${payload.declaredKyu}" no se encontró para el programa del alumno; se asignó el grado inicial. Puedes cambiarlo desde la ficha del alumno.`)
                router.refresh()
                return
            }

            setSelectedEnrollment(null)
            router.refresh()
        } catch (reason: unknown) {
            console.error('[convertir-alumno] error al convertir:', reason)
            setError(reason instanceof Error ? reason.message : 'No fue posible convertir esta inscripción. Verifica tu conexión e inténtalo nuevamente.')
        } finally {
            setIsSaving(false)
        }
    }

    const formEnrollments = enrollments.filter((enrollment) => enrollment.origin === 'FORM')
    const leads = enrollments.filter((enrollment) => enrollment.origin === 'ASSISTANT')

    function renderCard(enrollment: AdminEnrollmentSummary) {
        const isLead = enrollment.origin === 'ASSISTANT'
        return (
            <li className="px-5 py-4" key={enrollment.id}>
                <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink">{enrollment.applicantName ?? 'Nombre pendiente'}</p>
                    {isLead && (
                        <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-semibold text-ink-2">{leadKindLabel(enrollment)}</span>
                    )}
                </div>
                <p className="mt-1 text-sm text-ink-2">{enrollment.contactEmail} · {enrollment.contactPhone ?? 'Sin teléfono'}</p>
                <p className="mt-2 text-xs text-ink-3">{enrollment.interest ?? 'Sin programa'} · {enrollment.schedule ?? 'Sin horario'} · {enrollment.createdAtLabel ?? enrollment.createdAt}</p>
                {isLead && enrollment.quote && <p className="mt-1 text-xs text-ink-2">Plan consultado: {enrollment.quote}</p>}
                {isLead && enrollment.notes && <p className="mt-1 line-clamp-3 whitespace-pre-line text-xs text-ink-3">{enrollment.notes}</p>}
                {enrollment.applicants.length > 0 && <p className="mt-1 text-xs font-semibold text-accent">{enrollment.applicants.length} aspirante{enrollment.applicants.length === 1 ? '' : 's'} pendiente{enrollment.applicants.length === 1 ? '' : 's'}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button className="rounded-md border border-cyan-500/40 px-3 py-2 text-sm font-semibold text-accent-text hover:bg-cyan-500/10 disabled:opacity-60" disabled={isSaving} onClick={() => openConversion(enrollment)} type="button">
                        Convertir en alumno
                    </button>
                    <button className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 px-3 py-2 text-sm font-semibold text-danger-text hover:bg-red-500/10 disabled:opacity-60" disabled={isSaving} onClick={() => deleteEnrollment(enrollment)} type="button"><Trash2 aria-hidden="true" className="size-4" />Eliminar</button>
                </div>
            </li>
        )
    }

    return (
        <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
            <header>
                <p className="text-xs font-semibold uppercase tracking-wide text-accent">Administración</p>
                <h1 className="mt-2 font-display text-2xl font-extrabold text-ink">Inscripciones pendientes</h1>
                <p className="mt-2 text-xs text-ink-3">Solicitudes recibidas desde el formulario de inscripción.</p>
            </header>
            <section aria-label="Inscripciones del formulario" id="formulario">
                {formEnrollments.length === 0 ? (
                    <EmptyState
                        action={{ label: 'Ver alumnos', href: '/dashboard/admin/alumnos' }}
                        className="mt-7"
                        description="Las nuevas solicitudes del formulario de inscripción aparecerán aquí para completar el expediente."
                        icon={FilePlus2}
                        title="No hay inscripciones pendientes"
                    />
                ) : (
                    <ul className="mt-7 divide-y divide-edge rounded-lg border border-edge bg-surface-2">
                        {formEnrollments.map(renderCard)}
                    </ul>
                )}
            </section>
            <section aria-labelledby="leads-heading" className="mt-10 scroll-mt-20" id="asistente">
                <h2 className="font-display text-lg font-bold text-ink" id="leads-heading">Clases de prueba y consultas</h2>
                <p className="mt-1 text-xs text-ink-3">Pedidos del asistente del chat: clases de prueba y cotizaciones. Se eliminan solos a los 30 días si no se atienden.</p>
                {leads.length === 0 ? (
                    <p className="mt-4 rounded-lg border border-edge bg-surface-2 px-5 py-4 text-sm text-ink-3">No hay solicitudes del asistente.</p>
                ) : (
                    <ul className="mt-4 divide-y divide-edge rounded-lg border border-edge bg-surface-2">
                        {leads.map(renderCard)}
                    </ul>
                )}
            </section>
            {selectedEnrollment && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setSelectedEnrollment(null)} role="dialog" aria-modal="true" aria-label="Completar expediente de alumno">
                    <form className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-edge bg-surface-2 p-5" onClick={(event) => event.stopPropagation()} onSubmit={convertEnrollment}>
                        <h2 className="font-display text-lg font-bold text-ink">Completar expediente de alumno</h2>
                        <p className="mt-1 text-xs text-ink-3">Se creará el expediente sin cuenta de acceso. La cuenta se invita en un paso posterior.</p>
                        <p className={`mt-3 rounded-md border px-3 py-2 text-xs ${declaredKarate?.haPracticadoKarate === true && declaredKarate?.kyu ? 'border-cyan-900/40 bg-cyan-950/20 text-accent-text' : 'border-edge bg-surface-1 text-ink-3'}`}>
                            {declaredKarate?.haPracticadoKarate === true && declaredKarate?.kyu
                                ? <>Karate previo declarado: <span className="font-bold">{kyuLabel(declaredKarate.kyu)}</span> — se asignará ese grado al convertir.</>
                                : 'Sin karate previo declarado — se asignará el grado inicial (blanco).'}
                        </p>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                            {selectedEnrollment.applicants.length > 1 && <label className="sm:col-span-2 text-sm font-semibold text-ink" htmlFor="applicantId">Aspirante
                                <select className="mt-1.5 block w-full rounded-md border border-edge-strong bg-surface-1 px-3 py-2 text-xs text-ink" id="applicantId" onChange={(event) => { const applicant = selectedEnrollment.applicants.find(({ id }) => id === event.target.value); setApplicantId(event.target.value); const parts = applicant?.name.split(/\s+/) ?? []; setFirstName(parts[0] ?? ''); setLastName(parts.slice(1).join(' ')); setDateOfBirth(applicant?.dateOfBirth.slice(0, 10) ?? ''); setGender(sexoToGender(applicant?.profileData?.sexo)); setEmail((applicant?.profileData as { email?: string } | null)?.email ?? '') }} value={applicantId}>{selectedEnrollment.applicants.map((applicant) => <option key={applicant.id} value={applicant.id}>{applicant.name}</option>)}</select>
                            </label>}
                            <label className="text-sm font-semibold text-ink" htmlFor="firstName">Nombre
                                <input className="mt-1.5 block w-full rounded-md border border-edge-strong bg-surface-1 px-3 py-2 text-xs text-ink" id="firstName" onChange={(event) => setFirstName(event.target.value)} required value={firstName} />
                            </label>
                            <label className="text-sm font-semibold text-ink" htmlFor="lastName">Apellido
                                <input className="mt-1.5 block w-full rounded-md border border-edge-strong bg-surface-1 px-3 py-2 text-xs text-ink" id="lastName" onChange={(event) => setLastName(event.target.value)} required value={lastName} />
                            </label>
                            <label className="text-sm font-semibold text-ink" htmlFor="dateOfBirth">Fecha de nacimiento
                                <DatePicker className="mt-1.5" captionLayout="dropdown" id="dateOfBirth" onChange={setDateOfBirth} value={dateOfBirth} />
                            </label>
<label className="text-sm font-semibold text-ink" htmlFor="gender">Sexo
<select className="mt-1.5 block w-full rounded-md border border-edge-strong bg-surface-1 px-3 py-2 text-xs text-ink" id="gender" onChange={(event) => setGender(event.target.value as 'FEMALE' | 'MALE' | '')} value={gender}>
                                    <option value="">Seleccionar</option>
                                    <option value="FEMALE">Femenino</option>
                                    <option value="MALE">Masculino</option>
                                </select>
                            </label>
                            <label className="sm:col-span-2 text-sm font-semibold text-ink" htmlFor="email">Correo (opcional)
                                <input className="mt-1.5 block w-full rounded-md border border-edge-strong bg-surface-1 px-3 py-2 text-xs text-ink" id="email" onChange={(event) => setEmail(event.target.value)} placeholder="correo@ejemplo.com" type="email" value={email} />
                            </label>
                        </div>
                        {error && <p className="mt-4 text-sm font-medium text-danger-text">{error}</p>}
                        <div className="mt-5 flex gap-3">
                            <button className="rounded-md bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-[#0d1117] disabled:opacity-60" disabled={isSaving} type="submit">{isSaving ? 'Convirtiendo...' : 'Crear alumno'}</button>
                            <button className="rounded-md border border-edge-strong px-4 py-2.5 text-sm font-semibold text-ink-2 hover:bg-surface-3" onClick={() => setSelectedEnrollment(null)} type="button">Cancelar</button>
                        </div>
                    </form>
                </div>
            )}
            {dialog}
        </main>
    )
}