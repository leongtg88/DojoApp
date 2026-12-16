import { describe, expect, it } from 'vitest'
import { buildCotizacionText } from '@/lib/whatsapp'
import { buildQuote, formatRD, type QuoteCounts } from '@/lib/pricing/quote'

const BASE = {
  nombre: 'María Pérez',
  whatsapp: '+1 829 000 0000',
  email: 'maria@test.dev',
  plan_seleccionado: 'Niños 8+ / Adultos',
  plan_precio: 'RD$3,300/mes',
  protecciones: 'Sin protecciones',
  protecciones_precio: 'RD$0',
  descuento_seleccionado: 'Ninguno',
  acuerdo_pago: false,
}

describe('texto de cotización por WhatsApp', () => {
  it('incluye la inscripción y el total del primer mes', () => {
    const text = buildCotizacionText(BASE)

    expect(text).toContain('Inscripción')
    expect(text).toContain('RD$3,000')
    expect(text).toContain('Total estimado primer mes: RD$11,300')
    expect(text).toContain('Total desde el segundo mes: RD$3,300')
  })

  it('no presenta los cargos únicos como incluidos', () => {
    expect(buildCotizacionText(BASE)).not.toContain('Incluido')
    expect(buildCotizacionText(BASE)).toContain('Cargos únicos')
  })

  it('respeta las cantidades ajustadas en el resumen', () => {
    const counts: QuoteCounts = {
      mensualidades: 1,
      uniformes: 2,
      protecciones: 1,
      guantines: 1,
      espinilleras: 1,
    }
    const text = buildCotizacionText({ ...BASE, counts })
    const expected = buildQuote({ planId: 'kids8plus', counts })

    expect(text).toContain(`Total estimado primer mes: ${formatRD(expected.totals.primerMes)}`)
    expect(expected.totals.primerMes).toBe(14300)
  })

  it('cuadra el total familiar con el desglose', () => {
    const text = buildCotizacionText({
      ...BASE,
      plan_seleccionado: 'Niños 5-7 años',
      plan_precio: 'RD$3,500/mes',
      descuento_seleccionado: '2 hermanos ambos 5-7',
    })
    const expected = buildQuote({ planId: 'kids57', descuento: '2 hermanos ambos 5-7' })

    expect(expected.totals.primerMes).toBe(18800)
    expect(text).toContain(`Total estimado primer mes: ${formatRD(expected.totals.primerMes)}`)
    expect(text).toContain('Inscripción (2): RD$3,000')
  })

  it('desglosa ambas protecciones por separado', () => {
    const text = buildCotizacionText({
      ...BASE,
      protecciones: 'Ambas protecciones (RD$5,400)',
      protecciones_precio: 'RD$5,400',
    })

    expect(text).toContain('Guantines manos: RD$2,500')
    expect(text).toContain('Espinilleras pies: RD$2,900')
  })

  it('marca el acuerdo de pago cuando se solicita', () => {
    expect(buildCotizacionText({ ...BASE, acuerdo_pago: true })).toContain('Necesito acuerdo de pago')
  })
})
