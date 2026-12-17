'use client'

import { useEffect } from 'react'
import { syncPushSubscription } from '@/lib/push/client'

/**
 * Reafirma la suscripción push al abrir el dashboard. Va aparte de la campana
 * porque esta se monta dos veces (móvil y escritorio).
 */
export function PushSync() {
    useEffect(() => {
        syncPushSubscription().catch((error) => {
            console.error('[push] No fue posible sincronizar la suscripción', error)
        })
    }, [])

    return null
}
