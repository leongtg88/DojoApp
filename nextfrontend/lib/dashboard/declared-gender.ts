/**
 * Género del alumno: manda el del expediente y, si está vacío, el sexo que se
 * declaró en el formulario de inscripción.
 *
 * `forms` son los JSON de inscripción del propio alumno, en orden de prioridad.
 * No pasar los de otros aspirantes: en una inscripción familiar hay hermanos.
 */
export function resolveDeclaredGender<G extends string>(
  gender: G | null,
  forms: unknown[],
): G | 'FEMALE' | 'MALE' | null {
  if (gender) return gender

  for (const form of forms) {
    const sexo = form && typeof form === 'object' ? (form as { sexo?: unknown }).sexo : null
    if (sexo === 'Femenino') return 'FEMALE'
    if (sexo === 'Masculino') return 'MALE'
  }

  return null
}
