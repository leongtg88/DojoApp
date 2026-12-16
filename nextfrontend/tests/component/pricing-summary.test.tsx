import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import PricingSummaryCard from '@/components/assistant/PricingSummaryCard'
import type { EnrollmentDraft } from '@/lib/flow'

const DRAFT: EnrollmentDraft = {
  tipo: 'cotizacion',
  tipo_alumno: '',
  edad: '',
  programa: '',
  horario_pref: '',
  nombre: 'María Pérez',
  whatsapp: '+1 829 000 0000',
  email: 'maria@test.dev',
  nota: '',
  utm: 'asistente_web',
  plan_seleccionado: 'Niños 8+ / Adultos',
  plan_precio: 'RD$3,300/mes',
  protecciones: 'Sin protecciones',
  protecciones_precio: 'RD$0',
  descuento_seleccionado: 'Ninguno',
  acuerdo_pago: false,
  from_cotizacion: false,
  cotizacion_nombre: '',
}

function total(label: string): string {
  return screen.getByText(label).parentElement?.textContent ?? ''
}

describe('PricingSummaryCard', () => {
  it('muestra la inscripción y el total con ella incluida', () => {
    render(<PricingSummaryCard draft={DRAFT} />)

    expect(screen.getByText('Inscripción')).toBeInTheDocument()
    expect(total('Total (primer mes)')).toContain('11,300')
    expect(total('Total (segundo mes)')).toContain('3,300')
  })

  it('reporta las cantidades al hook con el descuento actual', async () => {
    const onChange = vi.fn()
    render(<PricingSummaryCard draft={DRAFT} onQuoteChange={onChange} />)

    await waitFor(() => expect(onChange).toHaveBeenCalled())
    expect(onChange.mock.calls.at(-1)?.[0]).toMatchObject({
      descuento: 'Ninguno',
      counts: { mensualidades: 1, uniformes: 1, protecciones: 0 },
    })
  })

  it('cuadra el total familiar con el desglose', () => {
    render(
      <PricingSummaryCard
        draft={{
          ...DRAFT,
          plan_seleccionado: 'Niños 5-7 años',
          plan_precio: 'RD$3,500/mes',
          descuento_seleccionado: '2 hermanos ambos 5-7',
        }}
      />,
    )

    expect(screen.getByText('Inscripción')).toBeInTheDocument()
    expect(total('Total (primer mes)')).toContain('18,800')
    expect(total('Total (segundo mes)')).toContain('6,400')
  })
})
