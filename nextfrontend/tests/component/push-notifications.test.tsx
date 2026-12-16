import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PushSettings } from '@/components/dashboard/shared/PushSettings'
import { NotificationBell } from '@/components/dashboard/shell/NotificationBell'
import { releasePushSubscription, syncPushSubscription } from '@/lib/push/client'

const ENDPOINT = 'https://push.example/este-dispositivo'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1'

const fetchMock = vi.fn()
const getSubscription = vi.fn()
const subscribe = vi.fn()

function fakeSubscription(key: number[] = [1, 2, 3]) {
  return {
    endpoint: ENDPOINT,
    options: { applicationServerKey: new Uint8Array(key).buffer },
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p', auth: 'a' } }),
    unsubscribe: vi.fn(async () => true),
  }
}

function setPermission(permission: NotificationPermission) {
  vi.stubGlobal('Notification', { permission, requestPermission: vi.fn(async () => permission) })
}

function pushCalls() {
  return fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith('/api/push/'))
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'AQID') // bytes 1, 2, 3
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('PushManager', class {})
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  setPermission('granted')

  const registration = { pushManager: { getSubscription, subscribe } }
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { ready: Promise.resolve(registration), getRegistration: async () => registration },
  })

  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ items: [], nextCursor: null, unreadCount: 0 }) })
  getSubscription.mockReset().mockResolvedValue(null)
  subscribe.mockReset().mockImplementation(async () => fakeSubscription())
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('activación de notificaciones', () => {
  it('en iPhone sin instalar explica cómo añadir la app, en Ajustes y en la campana', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE)
    vi.unstubAllGlobals() // Safari sin instalar: no existen PushManager ni Notification.
    vi.stubGlobal('fetch', fetchMock)

    const settings = render(<PushSettings />)
    expect(await screen.findByText(/Añadir a pantalla de inicio/)).toBeInTheDocument()
    settings.unmount()

    render(<NotificationBell />)
    await userEvent.click(screen.getByRole('button', { name: 'Notificaciones' }))
    expect(await screen.findByText(/Añadir a pantalla de inicio/)).toBeInTheDocument()
  })

  it('activa y guarda la suscripción en el servidor', async () => {
    getSubscription.mockResolvedValueOnce(null).mockResolvedValue(fakeSubscription())
    render(<PushSettings />)

    await userEvent.click(await screen.findByRole('button', { name: 'Activar en este dispositivo' }))

    expect(await screen.findByText('Activadas en este dispositivo.')).toBeInTheDocument()
    expect(pushCalls()).toEqual(['/api/push/subscribe'])
  })

  it('muestra el error si el servidor no guarda la suscripción', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchMock.mockResolvedValue({ ok: false, status: 500 })
    render(<PushSettings />)

    await userEvent.click(await screen.findByRole('button', { name: 'Activar en este dispositivo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron activar')
    expect(screen.queryByText('Activadas en este dispositivo.')).not.toBeInTheDocument()
  })

  it('explica el bloqueo del permiso', async () => {
    setPermission('denied')
    render(<PushSettings />)
    expect(await screen.findByText(/están bloqueadas/)).toBeInTheDocument()
  })
})

describe('sincronización y cierre de sesión', () => {
  it('reenvía la suscripción existente al abrir el dashboard', async () => {
    getSubscription.mockResolvedValue(fakeSubscription())
    await syncPushSubscription()
    expect(pushCalls()).toEqual(['/api/push/subscribe'])
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('no activa nada si la persona no estaba suscrita', async () => {
    await syncPushSubscription()
    expect(pushCalls()).toEqual([])
    expect(subscribe).not.toHaveBeenCalled()
  })

  it('renueva la suscripción creada con otra clave VAPID', async () => {
    const old = fakeSubscription([9, 9, 9])
    getSubscription.mockResolvedValue(old)
    await syncPushSubscription()
    expect(old.unsubscribe).toHaveBeenCalled()
    expect(pushCalls()).toEqual(['/api/push/unsubscribe', '/api/push/subscribe'])
  })

  it('al salir desvincula el dispositivo pero conserva la suscripción del navegador', async () => {
    const current = fakeSubscription()
    getSubscription.mockResolvedValue(current)
    await releasePushSubscription()
    expect(pushCalls()).toEqual(['/api/push/unsubscribe'])
    expect(current.unsubscribe).not.toHaveBeenCalled()
  })

  it('no bloquea la salida si el servidor no responde', async () => {
    vi.useFakeTimers()
    try {
      getSubscription.mockResolvedValue(fakeSubscription())
      fetchMock.mockReturnValue(new Promise(() => {}))
      const done = vi.fn()
      void releasePushSubscription().then(done)
      await vi.advanceTimersByTimeAsync(2_000)
      expect(done).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
