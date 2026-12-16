import type { StudentProfile } from '@/types/dashboard'

interface StudentGreetingProps {
    profile: StudentProfile
}

export function StudentGreeting({ profile }: StudentGreetingProps) {
    // `gender` ya incluye el sexo declarado en la inscripción (ver
    // getStudentDashboardSummary). Sin ningún dato queda "Bienvenido".
    const saludo = profile.gender === 'FEMALE' ? 'Bienvenida' : 'Bienvenido'

    return (
        <section className="flex flex-col justify-between gap-5 border-b border-edge pb-6 sm:flex-row sm:items-end">
            <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-accent">Portal del estudiante</p>
                <h1 className="mt-2 font-display text-2xl font-extrabold text-ink sm:text-3xl">{saludo}, {profile.firstName}</h1>
                <p className="mt-2 hidden text-xs text-ink-3 md:block">Sigue tu avance marcial y mantente preparado para el próximo entrenamiento.</p>
            </div>
        </section>
    )
}