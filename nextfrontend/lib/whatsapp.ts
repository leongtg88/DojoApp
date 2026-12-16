import {
  buildQuoteFromDraft,
  formatRD,
  type PlanId,
  type QuoteCounts,
} from '@/lib/pricing/quote';

const WHATSAPP_NUMBER = '18296378733';

type WhatsAppPayload = {
  nombre: string;
  edad: string;
  horario_pref: string;
  programa: string;
  whatsapp: string;
  nota?: string;
};

type CotizacionPayload = {
  nombre: string;
  whatsapp: string;
  email: string;
  plan_seleccionado: string;
  plan_precio: string;
  protecciones: string;
  protecciones_precio: string;
  descuento_seleccionado: string;
  acuerdo_pago: boolean;
  plan_id?: PlanId;
  counts?: Partial<QuoteCounts>;
  members?: PlanId[];
};

export function buildWhatsAppLink(data: WhatsAppPayload): string {
  const text = `Hola Sensei, quiero reservar una clase de prueba en Tosei Gusoku.\nNombre: ${data.nombre}.\nEdad: ${data.edad}.\nHorario preferido: ${data.horario_pref}.\nPrograma: ${data.programa}.\nWhatsApp: ${data.whatsapp}.\nNota: ${data.nota || 'Sin notas'}`;

  return buildWhatsAppTextLink(text);
}

export function buildTrialClassLink(data: {
  parentName: string;
  name: string;
  email: string;
  phone: string;
  programName: string;
  trialDay: string;
  howFound?: string;
}): string {
  const lines = [
    'Hola Sensei, quiero reservar mi clase de prueba gratuita en Tosei Gusoku ',
    '',
    ' Participante:',
    `- Nombre: ${data.name}`,
  ];

  if (data.parentName) lines.push(`- Padre / Madre / Representante: ${data.parentName}`);

  lines.push(
    '',
    ` Programa: ${data.programName}`,
    ` Día sugerido para demo: ${data.trialDay}`,
    `Email: ${data.email}`,
    `WhatsApp: ${data.phone}`,
  );

  if (data.howFound) lines.push(` ¿Cómo nos conociste?: ${data.howFound}`);

  return buildWhatsAppTextLink(lines.join('\n'));
}

export function buildCotizacionLink(data: CotizacionPayload): string {
  return buildWhatsAppTextLink(buildCotizacionText(data));
}

export function buildCotizacionText(data: CotizacionPayload): string {
  const quote = buildQuoteFromDraft(
    {
      plan_seleccionado: data.plan_seleccionado,
      plan_precio: data.plan_precio,
      protecciones: data.protecciones,
      descuento_seleccionado: data.descuento_seleccionado,
    },
    { counts: data.counts, members: data.members, planId: data.plan_id },
  );

  const lines = [
    'Hola Sensei, quiero información de precios en Tosei Gusoku ',
    '',
    ' Datos:',
    `- Nombre: ${data.nombre}`,
    `- WhatsApp: ${data.whatsapp}`,
  ];

  if (data.email) lines.push(`- Email: ${data.email}`);

  lines.push('', ` Plan: ${data.plan_seleccionado} — ${data.plan_precio}`);

  const uniqueCharges = quote.rows.filter((row) => row.category !== 'mensualidad');
  if (uniqueCharges.length > 0) {
    lines.push('', ' Cargos únicos (primer mes):');
    for (const row of uniqueCharges) {
      const units = row.units > 1 ? ` (${row.units})` : '';
      lines.push(`• ${row.label}${units}: ${formatRD(row.discounted)}`);
    }
  }

  if (data.descuento_seleccionado && data.descuento_seleccionado !== 'Ninguno') {
    lines.push('', ` Descuento solicitado: ${data.descuento_seleccionado}`);
  }

  lines.push(
    '',
    ` Total estimado primer mes: ${formatRD(quote.totals.primerMes)}`,
    ` Total desde el segundo mes: ${formatRD(quote.totals.segundoMes)}`,
  );

  if (data.acuerdo_pago) lines.push(' Necesito acuerdo de pago');

  return lines.join('\n');
}

export function buildEnrollmentWithCotizacionLink(enrollment: WhatsAppPayload, cotizacion: CotizacionPayload): string {
  const enrollmentText = `Hola Sensei, quiero reservar una clase de prueba en Tosei Gusoku.\nNombre: ${enrollment.nombre}.\nEdad: ${enrollment.edad}.\nHorario preferido: ${enrollment.horario_pref}.\nPrograma: ${enrollment.programa}.\nWhatsApp: ${enrollment.whatsapp}.\nNota: ${enrollment.nota || 'Sin notas'}`;

  const cotizacionText = buildCotizacionText(cotizacion);

  return buildWhatsAppTextLink(`${enrollmentText}\n\n---\n\nPrecios previos:\n${cotizacionText}`);
}

export function buildWhatsAppTextLink(text: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export const WA_GENERIC_TEXT = 'Hola Sensei, quiero información sobre las clases de Tosei Gusoku 🙏';
export const WA_QUOTE_TEXT = 'Hola Sensei, me gustaría recibir los precios de los planes de Tosei Gusoku 🙏';
