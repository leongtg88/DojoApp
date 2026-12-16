// Precios vigentes (2026) del dojo.
//
// Fuente única para el asistente: el resumen que ve el prospecto y el mensaje
// que se envía por WhatsApp (y se guarda en `notes`) deben salir del mismo
// cálculo. Antes cada superficie sumaba por su cuenta y la inscripción se
// perdía en el camino.

export type PlanId = 'kids57' | 'kids8plus';

export type ProteccionId = 'ninguna' | 'manos' | 'pies' | 'ambas';

export type DescuentoId =
  | 'Ninguno'
  | 'Hermanos mixtos (5-7 + 8+)'
  | '2 hermanos ambos 5-7'
  | '3 hermanos ambos 5-7'
  | '(2 hermanos 8+) ó (Padre + hijo 8+)'
  | '3 hermanos 8+'
  | 'Padre + hijo 5-7';

export const PRICING = {
  planes: { kids57: 3500, kids8plus: 3300 },
  planesFamilia: { kids57: 3200, kids8plus: 3000 },
  inscripcion: 3000,
  carnet: 1200,
  carnetAdicional: 600,
  sello: 800,
  uniforme: 3000,
  protecciones: { manos: 2500, pies: 2900 },
} as const;

export const PLAN_LABELS: Record<PlanId, string> = {
  kids57: 'Niños 5-7 años',
  kids8plus: 'Niños 8+ / Adultos',
};

export const DESCUENTOS: DescuentoId[] = [
  'Hermanos mixtos (5-7 + 8+)',
  '2 hermanos ambos 5-7',
  '3 hermanos ambos 5-7',
  '(2 hermanos 8+) ó (Padre + hijo 8+)',
  '3 hermanos 8+',
  'Padre + hijo 5-7',
  'Ninguno',
];

/** Descuentos donde cada miembro se muestra como una fila propia. */
export const MULTI_MEMBER_PLANS: Partial<Record<DescuentoId, Array<{ planId: PlanId; label: string }>>> = {
  'Padre + hijo 5-7': [
    { planId: 'kids8plus', label: 'Plan mensual (padre 8+)' },
    { planId: 'kids57', label: 'Plan mensual (hijo 5-7)' },
  ],
  'Hermanos mixtos (5-7 + 8+)': [
    { planId: 'kids57', label: 'Plan mensual (hermano 5-7)' },
    { planId: 'kids8plus', label: 'Plan mensual (hermano 8+)' },
  ],
};

export type QuoteCategory = 'mensualidad' | 'inscripcion' | 'protecciones' | 'carnet' | 'sello' | 'uniforme';

export interface QuoteRow {
  label: string;
  regular: number;
  discounted: number;
  units: number;
  category: QuoteCategory;
}

export interface QuoteCounts {
  mensualidades: number;
  uniformes: number;
  protecciones: number;
  guantines: number;
  espinilleras: number;
}

/** Cantidades ajustadas en el resumen; viajan al texto y al POST para que los totales coincidan. */
export interface QuoteSelection {
  counts: QuoteCounts;
  members?: PlanId[];
  /** Descuento al que pertenecen estas cantidades (evita usar valores de otro paso). */
  descuento?: DescuentoId;
}

export const DEFAULT_COUNTS: QuoteCounts = {
  mensualidades: 1,
  uniformes: 1,
  protecciones: 1,
  guantines: 1,
  espinilleras: 1,
};

export interface Quote {
  rows: QuoteRow[];
  totals: {
    /** Lo que se paga el primer mes: mensualidad + inscripción + cargos únicos. */
    primerMes: number;
    /** Solo la mensualidad: lo que se paga desde el segundo mes. */
    segundoMes: number;
    ahorro: number;
  };
  hasDiscount: boolean;
  members: PlanId[];
}

export interface QuoteInput {
  planId: PlanId;
  proteccion?: ProteccionId;
  descuento?: DescuentoId;
  counts?: Partial<QuoteCounts>;
  /** Miembros visibles en los casos de dos planes (padre + hijo / mixtos). */
  members?: PlanId[];
  /** Precio unitario del plan cuando solo se conoce `plan_precio`. */
  planUnitPrice?: number;
}

export interface QuoteDraftLike {
  plan_seleccionado?: string;
  plan_precio?: string;
  protecciones?: string;
  protecciones_precio?: string;
  descuento_seleccionado?: string;
}

export function parsePrice(price: string | undefined): number {
  return Number((price ?? '').replace(/[^0-9]/g, '')) || 0;
}

export function formatRD(value: number): string {
  return `RD$${Math.round(value).toLocaleString('es-DO')}`;
}

export function isThreeSiblings(descuento: DescuentoId): boolean {
  return descuento === '3 hermanos ambos 5-7' || descuento === '3 hermanos 8+';
}

/** Mensualidades que se muestran por defecto según el descuento elegido. */
export function defaultMensualidades(descuento: DescuentoId): number {
  if (isThreeSiblings(descuento)) return 3;
  if (descuento !== 'Ninguno') return 2;
  return 1;
}

function sameAgeLabel(descuento: DescuentoId, planId: PlanId): string {
  switch (descuento) {
    case '2 hermanos ambos 5-7':
      return 'Plan mensual (2 hermanos 5-7)';
    case '3 hermanos ambos 5-7':
      return 'Plan mensual (3 hermanos 5-7)';
    case '(2 hermanos 8+) ó (Padre + hijo 8+)':
      return 'Plan mensual (2 hermanos/padre+hijo 8+)';
    case '3 hermanos 8+':
      return 'Plan mensual (3 hermanos 8+)';
    default:
      return PLAN_LABELS[planId];
  }
}

/**
 * Construye el desglose y los totales de una cotización.
 *
 * Reglas:
 * - La inscripción es un pago único por persona; en familiar es 2x1 y 1.5x para 3.
 * - Los cargos únicos (inscripción, carnet, sello, uniforme, protecciones) nunca
 *   forman parte del total a partir del segundo mes.
 */
export function buildQuote(input: QuoteInput): Quote {
  const descuento = input.descuento ?? 'Ninguno';
  const hasDiscount = descuento !== 'Ninguno';
  const multiplan = MULTI_MEMBER_PLANS[descuento];
  const familySize = defaultMensualidades(descuento);

  const counts: QuoteCounts = {
    mensualidades: input.counts?.mensualidades ?? familySize,
    uniformes: input.counts?.uniformes ?? (multiplan ? 2 : familySize),
    protecciones: input.counts?.protecciones ?? (hasDiscount ? familySize : 1),
    guantines: input.counts?.guantines ?? 1,
    espinilleras: input.counts?.espinilleras ?? 1,
  };

  const members: PlanId[] =
    input.members ??
    (multiplan
      ? multiplan.map((member) => member.planId)
      : Array.from({ length: Math.max(counts.mensualidades, 0) }, () => input.planId));
  const memberCount = members.length;
  const applyFamily = hasDiscount && memberCount >= 2;

  const rows: QuoteRow[] = [];

  if (multiplan) {
    for (const planId of members) {
      const entry = multiplan.find((member) => member.planId === planId);
      const regular = PRICING.planes[planId];
      rows.push({
        label: entry?.label ?? PLAN_LABELS[planId],
        regular,
        discounted: applyFamily ? PRICING.planesFamilia[planId] : regular,
        units: 1,
        category: 'mensualidad',
      });
    }
  } else if (memberCount > 0) {
    const regularUnit = !hasDiscount && input.planUnitPrice ? input.planUnitPrice : PRICING.planes[input.planId];
    const discountedUnit = applyFamily ? PRICING.planesFamilia[input.planId] : regularUnit;
    rows.push({
      label: sameAgeLabel(descuento, input.planId),
      regular: regularUnit * memberCount,
      discounted: discountedUnit * memberCount,
      units: memberCount,
      category: 'mensualidad',
    });
  }

  if (memberCount > 0) {
    const regular = PRICING.inscripcion * memberCount;
    const discounted = applyFamily
      ? memberCount >= 3
        ? PRICING.inscripcion * 1.5
        : PRICING.inscripcion
      : regular;
    rows.push({ label: 'Inscripción', regular, discounted, units: memberCount, category: 'inscripcion' });
  }

  const proteccion = input.proteccion ?? 'ninguna';
  if (proteccion === 'ambas') {
    if (counts.guantines > 0) {
      const total = PRICING.protecciones.manos * counts.guantines;
      rows.push({ label: 'Guantines manos', regular: total, discounted: total, units: counts.guantines, category: 'protecciones' });
    }
    if (counts.espinilleras > 0) {
      const total = PRICING.protecciones.pies * counts.espinilleras;
      rows.push({ label: 'Espinilleras pies', regular: total, discounted: total, units: counts.espinilleras, category: 'protecciones' });
    }
  } else if (proteccion === 'manos' || proteccion === 'pies') {
    if (counts.protecciones > 0) {
      const unit = PRICING.protecciones[proteccion];
      const total = unit * counts.protecciones;
      rows.push({
        label: proteccion === 'manos' ? 'Guantines manos' : 'Espinilleras pies',
        regular: total,
        discounted: total,
        units: counts.protecciones,
        category: 'protecciones',
      });
    }
  }

  if (memberCount > 0) {
    const regular = PRICING.carnet * memberCount;
    const discounted = applyFamily ? PRICING.carnet + PRICING.carnetAdicional * (memberCount - 1) : regular;
    rows.push({ label: 'Carnet Federación', regular, discounted, units: memberCount, category: 'carnet' });
  }

  if (memberCount > 0) {
    const total = PRICING.sello * memberCount;
    rows.push({ label: 'Sello Uniforme', regular: total, discounted: total, units: memberCount, category: 'sello' });
  }

  if (counts.uniformes > 0) {
    const total = PRICING.uniforme * counts.uniformes;
    rows.push({ label: 'Uniforme Principiante', regular: total, discounted: total, units: counts.uniformes, category: 'uniforme' });
  }

  const primerMes = rows.reduce((sum, row) => sum + row.discounted, 0);
  const segundoMes = rows
    .filter((row) => row.category === 'mensualidad')
    .reduce((sum, row) => sum + row.discounted, 0);
  const ahorro = rows.reduce((sum, row) => sum + (row.regular - row.discounted), 0);

  return { rows, totals: { primerMes, segundoMes, ahorro }, hasDiscount, members };
}

export function planIdFromDraft(draft: QuoteDraftLike): PlanId {
  if (draft.plan_seleccionado?.includes('5-7')) return 'kids57';
  if (draft.plan_seleccionado) return 'kids8plus';
  const price = parsePrice(draft.plan_precio);
  return price > 0 && price < PRICING.planes.kids8plus + 100 ? 'kids57' : 'kids8plus';
}

export function proteccionIdFromDraft(draft: QuoteDraftLike): ProteccionId {
  const value = draft.protecciones ?? '';
  if (value.includes('Ambas')) return 'ambas';
  if (value.toLowerCase().includes('manos')) return 'manos';
  if (value.toLowerCase().includes('pies')) return 'pies';
  return 'ninguna';
}

export function descuentoIdFromDraft(draft: QuoteDraftLike): DescuentoId {
  const value = draft.descuento_seleccionado ?? '';
  return (DESCUENTOS as string[]).includes(value) ? (value as DescuentoId) : 'Ninguno';
}

export function buildQuoteFromDraft(
  draft: QuoteDraftLike,
  options: { counts?: Partial<QuoteCounts>; members?: PlanId[]; planId?: PlanId } = {},
): Quote {
  return buildQuote({
    planId: options.planId ?? planIdFromDraft(draft),
    proteccion: proteccionIdFromDraft(draft),
    descuento: descuentoIdFromDraft(draft),
    planUnitPrice: parsePrice(draft.plan_precio) || undefined,
    counts: options.counts,
    members: options.members,
  });
}
