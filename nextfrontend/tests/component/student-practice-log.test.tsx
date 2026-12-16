import { useSyncExternalStore } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StudentPracticeLog } from '@/components/dashboard/student/StudentPracticeLog'
import type { StudentPracticeTechniqueOption } from '@/types/dashboard'

const refresh = vi.fn()

// Como en Next: `pushState`/`replaceState` actualizan `useSearchParams`.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
  useSearchParams: () => {
    const search = useSyncExternalStore(
      (notify) => {
        window.addEventListener('popstate', notify)
        window.addEventListener('test:navigate', notify)
        return () => {
          window.removeEventListener('popstate', notify)
          window.removeEventListener('test:navigate', notify)
        }
      },
      () => window.location.search,
    )
    return new URLSearchParams(search)
  },
}))

for (const method of ['pushState', 'replaceState'] as const) {
  const original = window.history[method].bind(window.history)
  window.history[method] = (...args: Parameters<History['pushState']>) => {
    original(...args)
    window.dispatchEvent(new Event('test:navigate'))
  }
}

function technique(overrides: Partial<StudentPracticeTechniqueOption>): StudentPracticeTechniqueOption {
  return {
    id: 'age-uke',
    name: 'Age Uke',
    japaneseName: null,
    category: 'KIHON',
    order: 1,
    kihonCategory: 'UKE_WAZA',
    kumiteCategory: null,
    targetRepetitions: 20,
    practiceRepetitions: 0,
    assigned: false,
    cycleReps: 0,
    cycleThreshold: 0,
    readyForEvaluation: false,
    kataLevels: [],
    ...overrides,
  }
}

const maeGeri = technique({ id: 'mae-geri', name: 'Mae Geri', kihonCategory: 'GERI_WAZA', assigned: true, cycleReps: 50, cycleThreshold: 60 })
const ageUke = technique({})
const kata = technique({ id: 'pinan', name: 'Pinan Nidan', category: 'KATA', kihonCategory: null })
const catalog = [maeGeri, ageUke, kata]

const fetchMock = vi.fn()
const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const savedBody = { logs: [{ logId: 'log-1', techniqueId: 'mae-geri', repetitions: 10 }] }
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  refresh.mockReset()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  window.history.replaceState(null, '', '/')
})

describe('registro de repeticiones', () => {
  it('registra en tres toques: categoría, suma rápida y guardar', async () => {
    fetchMock.mockResolvedValue(ok(savedBody, 201))
    render(<StudentPracticeLog program="ADULT" studentId="ana" techniques={catalog} />)

    click(/^Kihon/)
    click('Sumar 10 a Mae Geri')
    click('Guardar')

    expect(await screen.findByRole('heading', { name: '¡Buen entrenamiento!' })).toHaveFocus()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/dashboard/student/practice')
    expect(init.headers).toMatchObject({ 'X-Student-Id': 'ana' })
    expect(JSON.parse(init.body).practiceLogs).toEqual([{ techniqueId: 'mae-geri', repetitions: 10, place: 'DOJO' }])
    expect(refresh).toHaveBeenCalled()
  })

  it('muestra primero las asignadas y el catálogo a un toque', () => {
    render(<StudentPracticeLog program="ADULT" techniques={catalog} />)

    click(/^Kihon/)
    expect(screen.getByRole('heading', { name: 'Kihon' })).toHaveFocus()
    expect(screen.getByText('Mae Geri')).toBeInTheDocument()
    expect(screen.queryByText('Age Uke')).not.toBeInTheDocument()

    click(/Ver todo el catálogo/)
    expect(screen.getByText('Age Uke')).toBeInTheDocument()
    expect(screen.getByText('Práctica libre')).toBeInTheDocument()
  })

  it('abre el catálogo directamente si no hay asignadas, incluidas las katas sin grado', () => {
    render(<StudentPracticeLog program="ADULT" techniques={catalog} />)

    click(/^Kata/)
    expect(screen.getByText('Otras katas')).toBeInTheDocument()
    expect(screen.getByText('Pinan Nidan')).toBeInTheDocument()
  })

  it('deshabilita las categorías sin técnicas', () => {
    render(<StudentPracticeLog program="ADULT" techniques={catalog} />)
    expect(screen.getByRole('button', { name: /^Kumite/ })).toBeDisabled()
  })

  it('conserva lo anotado al cambiar de categoría y devuelve el foco al botón', async () => {
    render(<StudentPracticeLog program="ADULT" techniques={catalog} />)

    click(/^Kihon/)
    click('Sumar 20 a Mae Geri')
    click('Volver a elegir qué entrenaste')
    await waitFor(() => expect(screen.getByRole('button', { name: /^Kihon/ })).toHaveFocus())
    click(/^Kata/)
    click('Sumar 3 a Pinan Nidan')

    expect(screen.getByText('2 técnicas · 23 reps')).toBeInTheDocument()
  })

  it('permite reescribir la cantidad sin perder la tarjeta y la quita al dejarla vacía', async () => {
    render(<StudentPracticeLog program="ADULT" techniques={catalog} />)
    click(/^Kihon/)
    click('Sumar 10 a Mae Geri')
    click('Volver a elegir qué entrenaste')
    await screen.findByText('Lo que llevas anotado')

    const input = screen.getByRole('spinbutton', { name: 'Repeticiones de Mae Geri' })
    fireEvent.change(input, { target: { value: '' } })
    expect(input).toBeInTheDocument()
    fireEvent.change(input, { target: { value: '35' } })
    expect(screen.getByText('1 técnica · 35 reps')).toBeInTheDocument()

    fireEvent.change(input, { target: { value: '' } })
    fireEvent.blur(input)
    expect(screen.queryByRole('button', { name: 'Guardar' })).not.toBeInTheDocument()
  })

  it('muestra el error de red, conserva lo anotado y deja reintentar', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce(ok(savedBody, 201))
    render(<StudentPracticeLog program="ADULT" techniques={catalog} />)

    click(/^Kihon/)
    click('Sumar 10 a Mae Geri')
    click('Guardar')
    expect(await screen.findByText(/Revisa tu conexión/)).toBeInTheDocument()

    click('Guardar')
    expect(await screen.findByText('¡Buen entrenamiento!')).toBeInTheDocument()
  })

  it('corregir borra lo guardado y restaura cantidades y lugar, aunque un registro ya no exista', async () => {
    fetchMock.mockResolvedValueOnce(ok(savedBody, 201)).mockResolvedValueOnce(ok({ error: 'no existe' }, 404))
    render(<StudentPracticeLog program="ADULT" techniques={catalog} />)

    click('Cambiar fecha y lugar')
    click('Fuera del dojo')
    click(/^Kihon/)
    click('Sumar 10 a Mae Geri')
    click('Guardar')
    await screen.findByText('¡Buen entrenamiento!')
    click('Corregir')

    expect(await screen.findByText('1 técnica · 10 reps')).toBeInTheDocument()
    expect(screen.getAllByText('Hoy · Fuera del dojo').length).toBeGreaterThan(0)
    expect(fetchMock.mock.calls[1][0]).toBe('/api/dashboard/student/techniques/mae-geri/practice?logId=log-1')
  })

  it('celebra el ciclo solo cuando el servidor confirma que pasó a estar lista', async () => {
    fetchMock.mockResolvedValue(ok(savedBody, 201))
    const { rerender } = render(<StudentPracticeLog program="ADULT" techniques={catalog} />)

    click(/^Kihon/)
    click('Sumar 10 a Mae Geri')
    click('Guardar')
    await screen.findByText('¡Buen entrenamiento!')
    expect(screen.queryByText(/Ciclo completo/)).not.toBeInTheDocument()

    rerender(<StudentPracticeLog program="ADULT" techniques={[{ ...maeGeri, cycleReps: 60, readyForEvaluation: true }, ageUke, kata]} />)
    expect(screen.getByText(/Ciclo completo/)).toBeInTheDocument()
  })

  it('no repite la celebración si la técnica ya estaba lista', async () => {
    fetchMock.mockResolvedValue(ok(savedBody, 201))
    render(<StudentPracticeLog program="ADULT" techniques={[{ ...maeGeri, cycleReps: 60, readyForEvaluation: true }]} />)

    click(/^Kihon/)
    click('Sumar 10 a Mae Geri')
    click('Guardar')
    await screen.findByText('¡Buen entrenamiento!')
    expect(screen.queryByText(/Ciclo completo/)).not.toBeInTheDocument()
  })

  it('busca en todo el catálogo desde el inicio', () => {
    render(<StudentPracticeLog program="ADULT" techniques={catalog} />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'pinan' } })
    expect(screen.getByText('Pinan Nidan')).toBeInTheDocument()
    expect(screen.queryByText('Mae Geri')).not.toBeInTheDocument()
  })
})
