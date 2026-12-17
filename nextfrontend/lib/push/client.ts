'use client'

import { useCallback, useEffect, useState } from 'react'
import { isStandalone } from '@/lib/pwa'

export type PushState = 'loading' | 'unsupported' | 'needs-install' | 'denied' | 'subscribed' | 'unsubscribed'

export const PUSH_INSTALL_HINT =
  'Para recibir avisos en iPhone, toca Compartir → «Añadir a pantalla de inicio» y abre la app desde ese ícono.'

// La campana y Ajustes pueden estar montados a la vez: se avisan los cambios.
const PUSH_CHANGED_EVENT = 'tosei:push-changed'
const SIGN_OUT_TIMEOUT_MS = 2_000

function vapidPublicKey(): string | undefined {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64Url.length % 4)) % 4)
  const raw = atob((base64Url + padding).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (char) => char.charCodeAt(0))
}

function isIos(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  )
}

async function postJson(url: string, body: unknown): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  })
  if (!response.ok) throw new Error(`${url} respondió ${response.status}`)
}

async function createSubscription(registration: ServiceWorkerRegistration, key: string): Promise<void> {
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(key),
  })
  await postJson('/api/push/subscribe', subscription.toJSON())
}

function usesKey(subscription: PushSubscription, key: string): boolean {
  const current = subscription.options?.applicationServerKey
  if (!current) return true // El navegador no la expone: se asume vigente.
  const currentBytes = new Uint8Array(current)
  const expected = keyBytes(key)
  return currentBytes.length === expected.length && currentBytes.every((byte, index) => byte === expected[index])
}

export async function readPushState(): Promise<PushState> {
  if (!vapidPublicKey()) return 'unsupported'
  // En Safari de iPhone `PushManager` no existe hasta instalar la PWA, así que
  // esto se comprueba antes que el soporte.
  if (isIos() && !isStandalone()) return 'needs-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'

  try {
    const registration = await navigator.serviceWorker.ready
    const subscription = await registration.pushManager.getSubscription()
    return subscription ? 'subscribed' : 'unsubscribed'
  } catch {
    return 'unsupported'
  }
}

/**
 * Reenvía al servidor la suscripción del navegador. Repara el caso en que el
 * servidor la perdió o la tenía otra cuenta del mismo dispositivo. No activa
 * nada por su cuenta: sin suscripción previa no hace nada.
 */
export async function syncPushSubscription(): Promise<void> {
  const key = vapidPublicKey()
  if (!key || (await readPushState()) !== 'subscribed') return

  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return

  if (usesKey(subscription, key)) {
    await postJson('/api/push/subscribe', subscription.toJSON())
    return
  }

  // Suscripción creada con otra clave VAPID: el servidor ya no puede usarla.
  await subscription.unsubscribe()
  try {
    await postJson('/api/push/unsubscribe', { endpoint: subscription.endpoint })
    await createSubscription(registration, key)
  } finally {
    window.dispatchEvent(new Event(PUSH_CHANGED_EVENT))
  }
}

/**
 * Al cerrar sesión, el servidor deja de enviar avisos a este dispositivo. La
 * suscripción del navegador se conserva para reactivarse al volver a entrar.
 * Nunca lanza ni retrasa la salida más de dos segundos.
 */
export async function releasePushSubscription(): Promise<void> {
  async function release() {
    if (!('serviceWorker' in navigator)) return
    const registration = await navigator.serviceWorker.getRegistration()
    const subscription = await registration?.pushManager?.getSubscription()
    if (subscription) await postJson('/api/push/unsubscribe', { endpoint: subscription.endpoint })
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      release(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, SIGN_OUT_TIMEOUT_MS)
      }),
    ])
  } catch (error) {
    console.error('[push] No fue posible desvincular el dispositivo', error)
  } finally {
    clearTimeout(timer)
  }
}

export function usePushNotifications() {
  const [state, setState] = useState<PushState>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function refresh() {
      const next = await readPushState()
      if (active) setState(next)
    }

    void refresh()
    window.addEventListener(PUSH_CHANGED_EVENT, refresh)
    return () => {
      active = false
      window.removeEventListener(PUSH_CHANGED_EVENT, refresh)
    }
  }, [])

  const subscribe = useCallback(async () => {
    const key = vapidPublicKey()
    if (!key) return
    setBusy(true)
    setError(null)
    try {
      const permission = await Notification.requestPermission()
      if (permission === 'granted') {
        await createSubscription(await navigator.serviceWorker.ready, key)
      }
      window.dispatchEvent(new Event(PUSH_CHANGED_EVENT))
    } catch (cause) {
      console.error('[push] Error al activar las notificaciones', cause)
      setError('No se pudieron activar las notificaciones. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }, [])

  const unsubscribe = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription()
      if (subscription) {
        await postJson('/api/push/unsubscribe', { endpoint: subscription.endpoint })
        await subscription.unsubscribe()
      }
      window.dispatchEvent(new Event(PUSH_CHANGED_EVENT))
    } catch (cause) {
      console.error('[push] Error al desactivar las notificaciones', cause)
      setError('No se pudieron desactivar las notificaciones. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setBusy(false)
    }
  }, [])

  return { state, busy, error, subscribe, unsubscribe }
}
