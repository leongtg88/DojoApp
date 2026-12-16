import { useEffect, useState } from 'react';
import type { EnrollmentDraft } from '@/lib/flow';
import {
  buildQuote,
  defaultMensualidades,
  descuentoIdFromDraft,
  MULTI_MEMBER_PLANS,
  parsePrice,
  planIdFromDraft,
  proteccionIdFromDraft,
  type PlanId,
  type QuoteCounts,
  type QuoteSelection,
} from '@/lib/pricing/quote';

interface PricingSummaryCardProps {
  draft: EnrollmentDraft;
  /** El hook lo usa para que el WhatsApp y el POST usen las mismas cantidades. */
  onQuoteChange?: (selection: QuoteSelection) => void;
}

function Stepper({ label, count, max, onChange }: { label: string; count: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className="text-xs text-gray-400">{label}</span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onChange(Math.max(0, count - 1))}
          disabled={count <= 0}
          className="flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/5 text-xs font-medium text-gray-300 transition hover:bg-white/10 disabled:opacity-30"
        >
          −
        </button>
        <span className="w-4 text-center text-xs font-medium text-white">{count}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, count + 1))}
          disabled={count >= max}
          className="flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/5 text-xs font-medium text-gray-300 transition hover:bg-white/10 disabled:opacity-30"
        >
          +
        </button>
      </div>
    </div>
  );
}

const BTN_CLS = 'flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-white/5 text-xs font-medium text-gray-300 transition hover:bg-white/10 disabled:opacity-30';

export default function PricingSummaryCard({ draft, onQuoteChange }: PricingSummaryCardProps) {
  const descuento = descuentoIdFromDraft(draft);
  const hasDiscount = descuento !== 'Ninguno';
  const planId = planIdFromDraft(draft);
  const proteccion = proteccionIdFromDraft(draft);
  const multiplan = MULTI_MEMBER_PLANS[descuento];
  const isAmbas = proteccion === 'ambas';
  const hasProtecciones = proteccion !== 'ninguna';

  const familySize = defaultMensualidades(descuento);
  const initialMembers = multiplan ? multiplan.length : familySize;

  const [mensualidadCount, setMensualidadCount] = useState(initialMembers);
  const [uniformeCount, setUniformeCount] = useState(initialMembers);
  const [proteccionCount, setProteccionCount] = useState(hasProtecciones ? familySize : 0);
  const [guantinesCount, setGuantinesCount] = useState(1);
  const [espinillerasCount, setEspinillerasCount] = useState(1);
  const [hiddenMensualidades, setHiddenMensualidades] = useState<Set<PlanId>>(new Set());

  const members = multiplan
    ? multiplan.filter((member) => !hiddenMensualidades.has(member.planId)).map((member) => member.planId)
    : undefined;

  const counts: QuoteCounts = {
    mensualidades: multiplan ? (members ?? []).length : mensualidadCount,
    uniformes: uniformeCount,
    protecciones: proteccionCount,
    guantines: guantinesCount,
    espinilleras: espinillerasCount,
  };

  const quote = buildQuote({
    planId,
    proteccion,
    descuento,
    planUnitPrice: parsePrice(draft.plan_precio),
    counts,
    members,
  });

  useEffect(() => {
    onQuoteChange?.({
      counts: {
        mensualidades: multiplan ? (members ?? []).length : mensualidadCount,
        uniformes: uniformeCount,
        protecciones: proteccionCount,
        guantines: guantinesCount,
        espinilleras: espinillerasCount,
      },
      members,
      descuento,
    });
    // `members` se deriva de `hiddenMensualidades` y `descuento`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onQuoteChange, descuento, mensualidadCount, uniformeCount, proteccionCount, guantinesCount, espinillerasCount, hiddenMensualidades]);

  const toggleMensualidad = (label: string) => {
    const entry = multiplan?.find((member) => member.label === label);
    if (!entry) return;
    setHiddenMensualidades((prev) => {
      const next = new Set(prev);
      if (next.has(entry.planId)) next.delete(entry.planId);
      else next.add(entry.planId);
      return next;
    });
  };

  const rows = quote.rows;
  const totalRegular = rows.reduce((sum, row) => sum + row.regular, 0);
  const totalDiscounted = quote.totals.primerMes;
  const totalSegundoMes = quote.totals.segundoMes;
  const savings = quote.totals.ahorro;
  const savingsSegundoMes = rows
    .filter((row) => row.category === 'mensualidad')
    .reduce((sum, row) => sum + (row.regular - row.discounted), 0);
  const hiddenMensualidadRows = multiplan ? multiplan.filter((member) => hiddenMensualidades.has(member.planId)) : [];
  const maxMensualidades = multiplan ? 0 : familySize;
  const maxUniforme = familySize;
  const multiRow = Boolean(multiplan);

  return (
    <div className="max-w-[100%]  md:max-w-[85%] rounded-2xl border border-white/10 bg-zinc-800 p-3 text-sm shadow-sm">
      <h4 className="font-semibold text-white">Resumen de precios</h4>

      <div className="mt-3 space-y-3 text-gray-300">
        <section>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-500">Datos personales</p>
          <dl className="space-y-1">
            <Row label="Nombre" value={draft.nombre} />
            <Row label="WhatsApp" value={draft.whatsapp} />
            {draft.email && <Row label="Email" value={draft.email} />}
          </dl>
        </section>

        {hasDiscount && (
          <section>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-500">Descuento aplicado</p>
            <p className="text-sm text-green-400">{descuento}</p>
            <p className="text-xs text-gray-500">Sujeto a verificación por el Sensei</p>
          </section>
        )}

        <section>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-500">
            {hasDiscount ? 'Desglose familiar' : 'Desglose'}
          </p>

          <div className="relative">
            <div className="overflow-x-auto rounded-lg border border-white/10 pr-4">
              <table className="w-full min-w-[420px] text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/5 text-left text-gray-400">
                  <th className="px-2 py-1.5 font-medium">Concepto</th>
                  <th className="px-2 py-1.5 text-center font-medium">Cant.</th>
                  {hasDiscount && <th className="px-2 py-1.5 text-right font-medium">Original</th>}
                  <th className="px-2 py-1.5 text-right font-medium">Final</th>
                  {multiRow && <th className="w-8" />}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.label} className="border-b border-white/5">
                    <td className="px-2 py-1.5 text-gray-300">{row.label}</td>
                    <td className="px-2 py-1.5 text-center font-medium text-white">{row.units}</td>
                    {hasDiscount && (
                      <td className={`px-2 py-1.5 text-right ${row.regular !== row.discounted ? 'text-gray-500 line-through' : 'text-gray-500'}`}>
                        RD${row.regular.toLocaleString('es-DO')}
                      </td>
                    )}
                    <td className="px-2 py-1.5 text-right font-medium text-white">
                      RD${row.discounted.toLocaleString('es-DO')}
                    </td>
                    {multiRow && row.category === 'mensualidad' && (
                      <td className="px-1 py-1.5 text-center">
                        <button type="button" onClick={() => toggleMensualidad(row.label)} className={BTN_CLS}>
                          ✕
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-4 rounded-r-lg bg-gradient-to-l from-zinc-800 to-transparent sm:hidden" />
          </div>
          <p className="mt-1 text-[10px] text-gray-500 sm:hidden">Desliza para ver más →</p>
        </section>

        <section>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-gray-500">Ajustar cantidades</p>
          <div className="rounded-lg border border-white/10 bg-white/5 px-3">
            {multiRow ? (
              <>
                {hiddenMensualidadRows.length > 0 && (
                  <>
                    {hiddenMensualidadRows.map((member) => (
                      <div key={member.label} className="flex items-center justify-between py-1.5">
                        <span className="text-xs text-gray-500 line-through">{member.label}</span>
                        <button type="button" onClick={() => toggleMensualidad(member.label)} className={BTN_CLS}>
                          +
                        </button>
                      </div>
                    ))}
                    <div className="border-t border-white/5" />
                  </>
                )}
              </>
            ) : (
              <>
                <Stepper label="Mensualidades" count={mensualidadCount} max={maxMensualidades} onChange={setMensualidadCount} />
                <div className="border-t border-white/5" />
              </>
            )}
            <Stepper label="Uniformes" count={uniformeCount} max={maxUniforme} onChange={setUniformeCount} />
            {hasProtecciones && !isAmbas && (
              <>
                <div className="border-t border-white/5" />
                <Stepper label="Protecciones" count={proteccionCount} max={maxUniforme} onChange={setProteccionCount} />
              </>
            )}
            {isAmbas && (
              <>
                <div className="border-t border-white/5" />
                <Stepper label="Guantines manos" count={guantinesCount} max={5} onChange={setGuantinesCount} />
                <div className="border-t border-white/5" />
                <Stepper label="Espinilleras pies" count={espinillerasCount} max={5} onChange={setEspinillerasCount} />
              </>
            )}
          </div>
        </section>

        <div className="border-t border-white/10 pt-2 space-y-1">
          {hasDiscount && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-500 line-through">Sin descuento</span>
              <span className="text-xs text-gray-500 line-through">RD${totalRegular.toLocaleString('es-DO')}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">Total (primer mes)</span>
            <span className={`text-lg font-bold ${hasDiscount ? 'text-green-400' : 'text-brand-accent'}`}>
              RD${totalDiscounted.toLocaleString('es-DO')}
            </span>
          </div>
          {hasDiscount && savings > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-green-400">Ahorras</span>
              <span className="text-sm font-bold text-green-400">-RD${savings.toLocaleString('es-DO')}</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-400">Total (segundo mes)</span>
            <span className="text-sm font-semibold text-white">
              RD${totalSegundoMes.toLocaleString('es-DO')}
            </span>
          </div>
            {hasDiscount && savingsSegundoMes > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-green-400">Ahorro mensual</span>
              <span className="text-sm font-bold text-green-400">-RD${savingsSegundoMes.toLocaleString('es-DO')}</span>
            </div>
          )}


        </div>

        {draft.acuerdo_pago && (
          <p className="rounded-lg bg-brand-accent/10 px-3 py-2 text-xs font-medium text-brand-accent">
            ✓ Solicita acuerdo de pago
          </p>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-gray-400">{label}</dt>
      <dd className="text-right font-medium text-white">{value}</dd>
    </div>
  );
}
