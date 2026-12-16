import { describe, expect, it } from 'vitest'
import {
  buildQuote,
  buildQuoteFromDraft,
  formatRD,
  PRICING,
  type DescuentoId,
  type PlanId,
} from '@/lib/pricing/quote'

function quote(planId: PlanId, descuento: DescuentoId = 'Ninguno') {
  return buildQuote({ planId, descuento })
}

function row(result: ReturnType<typeof buildQuote>, label: string) {
  const found = result.rows.find((item) => item.label === label)
  if (!found) throw new Error(`Fila no encontrada: ${label}`)
  return found
}

describe('cotización · plan individual', () => {
  it('incluye la inscripción en el primer mes (8+ / Adultos)', () => {
    const result = quote('kids8plus')

    expect(row(result, 'Inscripción').discounted).toBe(PRICING.inscripcion)
    expect(result.totals.primerMes).toBe(11300)
  })

  it('incluye la inscripción en el primer mes (5-7 años)', () => {
    const result = quote('kids57')

    expect(result.totals.primerMes).toBe(11500)
  })

  it('el segundo mes solo lleva la mensualidad', () => {
    const result = quote('kids8plus')

    expect(result.totals.segundoMes).toBe(3300)
    expect(result.rows.filter((item) => item.category === 'mensualidad')).toHaveLength(1)
  })

  it('no cobra mensualidad ni inscripción sin miembros', () => {
    const result = buildQuote({
      planId: 'kids8plus',
      counts: { mensualidades: 0, uniformes: 0, protecciones: 0 },
    })

    expect(result.rows.some((item) => item.category === 'inscripcion')).toBe(false)
    expect(result.totals.primerMes).toBe(0)
  })

  it('suma las protecciones al primer mes', () => {
    expect(buildQuote({ planId: 'kids8plus', proteccion: 'manos' }).totals.primerMes).toBe(13800)
    expect(buildQuote({ planId: 'kids8plus', proteccion: 'pies' }).totals.primerMes).toBe(14200)
    expect(buildQuote({ planId: 'kids8plus', proteccion: 'ambas' }).totals.primerMes).toBe(16700)
  })
})

describe('cotización · familiar', () => {
  const casos: Array<[DescuentoId, PlanId, number, number]> = [
    ['2 hermanos ambos 5-7', 'kids57', 18800, 6400],
    ['3 hermanos ambos 5-7', 'kids57', 27900, 9600],
    ['(2 hermanos 8+) ó (Padre + hijo 8+)', 'kids8plus', 18400, 6000],
    ['3 hermanos 8+', 'kids8plus', 27300, 9000],
    ['Padre + hijo 5-7', 'kids8plus', 18600, 6200],
    ['Hermanos mixtos (5-7 + 8+)', 'kids57', 18600, 6200],
  ]

  for (const [descuento, planId, primerMes, segundoMes] of casos) {
    it(`cuadra el total de «${descuento}»`, () => {
      const result = quote(planId, descuento)

      expect(result.totals.primerMes).toBe(primerMes)
      expect(result.totals.segundoMes).toBe(segundoMes)
    })
  }

  it('aplica 2x1 y 1.5x a la inscripción', () => {
    expect(row(quote('kids57', '2 hermanos ambos 5-7'), 'Inscripción').discounted).toBe(3000)
    expect(row(quote('kids57', '3 hermanos ambos 5-7'), 'Inscripción').discounted).toBe(4500)
  })

  it('escala el carnet por persona adicional', () => {
    expect(row(quote('kids57', '2 hermanos ambos 5-7'), 'Carnet Federación').discounted).toBe(1800)
    expect(row(quote('kids57', '3 hermanos ambos 5-7'), 'Carnet Federación').discounted).toBe(2400)
  })

  it('al ocultar un miembro, el restante paga tarifa individual', () => {
    const result = buildQuote({
      planId: 'kids8plus',
      descuento: 'Padre + hijo 5-7',
      members: ['kids8plus'],
      counts: { uniformes: 1, protecciones: 0 },
    })

    expect(result.members).toEqual(['kids8plus'])
    expect(result.totals.segundoMes).toBe(3300)
    expect(row(result, 'Inscripción').discounted).toBe(3000)
    expect(result.totals.primerMes).toBe(11300)
  })
})

describe('cotización · desde el borrador', () => {
  it('usa el plan y el precio del borrador', () => {
    const result = buildQuoteFromDraft({
      plan_seleccionado: 'Niños 8+ / Adultos',
      plan_precio: 'RD$3,300/mes',
    })

    expect(result.totals.primerMes).toBe(11300)
  })

  it('detecta el plan 5-7 por el nombre', () => {
    const result = buildQuoteFromDraft({ plan_seleccionado: 'Niños 5-7 años', plan_precio: 'RD$3,500/mes' })

    expect(result.totals.segundoMes).toBe(3500)
  })

  it('formatea los montos en pesos', () => {
    expect(formatRD(11300)).toBe('RD$11,300')
  })
})
