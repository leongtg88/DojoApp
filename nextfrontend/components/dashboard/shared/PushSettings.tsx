'use client'

import { BellRing, Loader2 } from 'lucide-react'
import { PUSH_INSTALL_HINT, usePushNotifications } from '@/lib/push/client'

export function PushSettings() {
    const { state, busy, error, subscribe, unsubscribe } = usePushNotifications()
    const subscribed = state === 'subscribed'

    return (
        <section className="mt-6 rounded-2xl border border-edge bg-surface-2 p-6 shadow-sm">
            <header className="flex items-start gap-3">
                <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-cyan-500/15 text-accent-text">
                    <BellRing className="size-5" />
                </span>
                <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-ink">Notificaciones</h2>
                    <p className="mt-1 text-xs leading-relaxed text-ink-3">
                        Recibe los avisos importantes del dojo en este dispositivo, aunque no tengas la app abierta.
                    </p>
                </div>
            </header>

            {error && <p className="mt-5 text-xs text-danger-text" role="alert">{error}</p>}

            {(subscribed || state === 'unsubscribed') && (
                <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                        className={`inline-flex min-h-11 items-center gap-2 rounded-md px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60 ${subscribed ? 'border border-edge text-ink hover:bg-surface-3' : 'bg-cyan-500 text-[#0d1117] hover:bg-cyan-400'}`}
                        disabled={busy}
                        onClick={() => void (subscribed ? unsubscribe() : subscribe())}
                        type="button"
                    >
                        {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
                        {subscribed ? 'Desactivar en este dispositivo' : 'Activar en este dispositivo'}
                    </button>
                    {subscribed && <p className="text-xs text-ok-text">Activadas en este dispositivo.</p>}
                </div>
            )}

            {state === 'needs-install' && <p className="mt-5 rounded-xl border border-edge bg-surface-1 p-3 text-xs text-ink-3">{PUSH_INSTALL_HINT}</p>}

            {state === 'denied' && (
                <p className="mt-5 rounded-xl border border-edge bg-surface-1 p-3 text-xs text-ink-3">
                    Las notificaciones están bloqueadas. Permítelas para este sitio en los ajustes del teléfono o del navegador y vuelve a abrir esta pantalla.
                </p>
            )}

            {state === 'unsupported' && (
                <p className="mt-5 rounded-xl border border-edge bg-surface-1 p-3 text-xs text-ink-3">
                    Este navegador no permite recibir notificaciones. Prueba con Chrome o Edge, o con un iPhone actualizado.
                </p>
            )}
        </section>
    )
}
