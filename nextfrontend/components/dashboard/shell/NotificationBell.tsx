'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Bell, BellOff, BellRing, CheckCheck, Trash2 } from 'lucide-react'
import type { NotificationView } from '@/lib/notifications/queries'
import { buildNotificationHref } from '@/lib/notifications/links'
import { NOTIFICATION_PRIORITY_STYLES, formatNotificationRelative } from '@/lib/notifications/format'
import { setUnreadBadge } from '@/lib/badge'
import { PUSH_INSTALL_HINT, usePushNotifications } from '@/lib/push/client'
import { useConfirm } from '@/components/dashboard/shared/useConfirm'

interface NotificationBellProps {
    initialUnreadCount?: number
}

interface NotificationResponse {
    items: NotificationView[]
    nextCursor: string | null
    unreadCount: number
}

export function NotificationBell({ initialUnreadCount = 0 }: NotificationBellProps) {
    const [open, setOpen] = useState(false)
    const [unreadCount, setUnreadCount] = useState(initialUnreadCount)
    const [items, setItems] = useState<NotificationView[]>([])
    const { state: pushState, busy: pushBusy, error: pushError, subscribe: subscribePush, unsubscribe: unsubscribePush } = usePushNotifications()
    const { confirm, dialog } = useConfirm()
    const containerRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        let active = true

        async function fetchNotifications() {
            try {
                const response = await fetch('/api/dashboard/notifications?limit=6', { cache: 'no-store' })

                if (!response.ok || !active) return

                const data = (await response.json()) as NotificationResponse
                if (!active) return

                setItems(data.items)
                setUnreadCount(data.unreadCount)
            } catch (error) {
                console.error('[notifications] No fue posible cargar las notificaciones', error)
            }
        }

        void fetchNotifications()

        return () => {
            active = false
        }
    }, [])

    // Sincroniza el contador de no leídas con el badge del ícono de la app
    // instalada (solo Android/desktop; en iOS no hay Badging API).
    useEffect(() => {
        setUnreadBadge(unreadCount)
    }, [unreadCount])

    useEffect(() => {
        if (!open) return

        function handleClickOutside(event: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false)
            }
        }

        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [open])

    async function handleMarkAllRead() {
        try {
            await fetch('/api/dashboard/notifications', { method: 'PATCH' })
            setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })))
            setUnreadCount(0)
        } catch (error) {
            console.error('[notifications] No fue posible marcar como leídas', error)
        }
    }

    async function handleClear() {
        const confirmed = await confirm({
            title: '¿Limpiar todas tus notificaciones?',
            message: 'Se eliminarán todos tus avisos. Esta acción no se puede deshacer.',
            confirmLabel: 'Limpiar todo',
            isDestructive: true,
        })
        if (!confirmed) return
        try {
            const response = await fetch('/api/dashboard/notifications', { method: 'DELETE' })
            if (!response.ok) throw new Error('No fue posible limpiar las notificaciones')
            setItems([])
            setUnreadCount(0)
        } catch (error) {
            console.error('[notifications] No fue posible limpiar las notificaciones', error)
        }
    }

    async function handleOpenNotification(notification: NotificationView) {
        setOpen(false)

        if (notification.readAt !== null) return

        setItems((current) =>
            current.map((item) =>
                item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item,
            ),
        )
        setUnreadCount((current) => Math.max(0, current - 1))

        try {
            await fetch(`/api/dashboard/notifications/${notification.id}`, { method: 'PATCH' })
        } catch (error) {
            console.error('[notifications] No fue posible marcar la notificación', error)
        }
    }

    const showPushRow = pushState === 'subscribed' || pushState === 'unsubscribed' || pushState === 'denied'
    const pushSubscribed = pushState === 'subscribed'
    const pushDisabled = pushBusy || pushState === 'denied'
    const pushLabel =
        pushState === 'denied'
            ? 'Notificaciones push bloqueadas en el navegador'
            : pushSubscribed
                ? 'Desactivar notificaciones push'
                : 'Activar notificaciones push'

    return (
        <div className="relative" ref={containerRef}>
            <button
                aria-label={unreadCount > 0 ? `${unreadCount} notificaciones sin leer` : 'Notificaciones'}
                className="relative flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink"
                onClick={() => setOpen((current) => !current)}
                title="Notificaciones"
                type="button"
            >
                <Bell aria-hidden="true" className="size-4" />
                {unreadCount > 0 && (
                    <span className="absolute right-0 top-0 flex min-w-4 items-center justify-center rounded-full bg-cyan-500 px-1 text-[9px] font-bold leading-4 text-[#0d1117]">
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
            </button>

            {open && (
                <div className="fixed inset-x-3 top-[4.5rem] z-50 overflow-hidden rounded-xl border border-edge bg-surface-2 shadow-[0_10px_30px_rgba(0,0,0,0.5)] md:absolute md:inset-x-auto md:right-0 md:top-auto md:mt-2 md:w-80 md:max-w-[calc(100vw-2rem)]">
                    <div className="flex items-center justify-between border-b border-edge px-3 py-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-ink-3">Notificaciones</p>
                        <div className="flex items-center gap-3">
                            {unreadCount > 0 && (
                                <button
                                    className="flex items-center gap-1 text-[11px] font-semibold text-accent transition-colors hover:text-accent"
                                    onClick={handleMarkAllRead}
                                    type="button"
                                >
                                    <CheckCheck aria-hidden="true" className="size-3.5" />
                                    Marcar leídas
                                </button>
                            )}
                            {items.length > 0 && (
                                <button
                                    className="flex items-center gap-1 text-[11px] font-semibold text-ink-3 transition-colors hover:text-danger-text"
                                    onClick={handleClear}
                                    type="button"
                                >
                                    <Trash2 aria-hidden="true" className="size-3.5" />
                                    Limpiar
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="max-h-80 overflow-y-auto">
                        {items.length === 0 && (
                            <p className="px-3 py-6 text-center text-xs text-ink-4">No tienes notificaciones.</p>
                        )}

                        {items.map((item) => (
                            <Link
                                className={`flex gap-2.5 border-b border-edge/60 px-3 py-2.5 transition-colors last:border-b-0 hover:bg-surface-3/50 ${item.readAt === null ? 'bg-cyan-500/5' : ''
                                    }`}
                                href={buildNotificationHref(item.link, item.studentId)}
                                key={item.id}
                                onClick={() => void handleOpenNotification(item)}
                            >
                                <span
                                    aria-hidden="true"
                                    className={`mt-1.5 size-2 shrink-0 rounded-full ${NOTIFICATION_PRIORITY_STYLES[item.priority]}`}
                                />
                                <span className="min-w-0">
                                    <span className="block truncate text-xs font-bold text-ink">{item.title}</span>
                                    <span className="mt-0.5 block text-[11px] leading-snug text-ink-3">{item.body}</span>
                                    <span className="mt-1 block text-[10px] font-semibold uppercase tracking-wide text-ink-4">
                                        {formatNotificationRelative(item.createdAt)}
                                    </span>
                                </span>
                            </Link>
                        ))}
                    </div>

                    {showPushRow && (
                        <button
                            className="flex w-full items-center gap-2 border-t border-edge px-3 py-2 text-left text-[11px] font-semibold text-ink-3 transition-colors hover:bg-surface-3/50 hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={pushDisabled}
                            onClick={() => void (pushSubscribed ? unsubscribePush() : subscribePush())}
                            type="button"
                        >
                            {pushState === 'denied' ? (
                                <BellOff aria-hidden="true" className="size-3.5 shrink-0" />
                            ) : pushSubscribed ? (
                                <BellRing aria-hidden="true" className="size-3.5 shrink-0 text-accent" />
                            ) : (
                                <Bell aria-hidden="true" className="size-3.5 shrink-0" />
                            )}
                            <span>{pushLabel}</span>
                        </button>
                    )}

                    {pushState === 'needs-install' && (
                        <p className="border-t border-edge px-3 py-2 text-[11px] leading-snug text-ink-3">
                            {PUSH_INSTALL_HINT}
                        </p>
                    )}

                    {pushError && (
                        <p className="border-t border-edge px-3 py-2 text-[11px] leading-snug text-danger-text" role="alert">
                            {pushError}
                        </p>
                    )}

                    <Link
                        className="block border-t border-edge px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-accent transition-colors hover:bg-surface-3/50 hover:text-accent"
                        href="/dashboard/notificaciones"
                        onClick={() => setOpen(false)}
                    >
                        Ver todas
                    </Link>
                </div>
            )}
            {dialog}
        </div>
    )
}
