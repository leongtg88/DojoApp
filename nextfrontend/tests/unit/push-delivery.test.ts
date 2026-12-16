import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sendNotification, deleteMany } = vi.hoisted(() => ({ sendNotification: vi.fn(), deleteMany: vi.fn() }))

vi.mock('web-push', () => ({ default: { setVapidDetails: vi.fn(), sendNotification } }))
vi.mock('@/lib/db', () => ({
  db: {
    pushSubscription: {
      findMany: vi.fn(async () => [{ endpoint: 'https://push.example/1', p256dh: 'p', auth: 'a', userId: 'u1' }]),
      deleteMany,
    },
    notification: { groupBy: vi.fn(async () => [{ userId: 'u1', _count: { _all: 4 } }]) },
  },
}))

import { sendPushToUsers } from '@/lib/push/web-push'

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'publica')
  vi.stubEnv('VAPID_PRIVATE_KEY', 'privada')
  vi.stubEnv('VAPID_SUBJECT', 'mailto:dojo@test.dev')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  sendNotification.mockReset()
  deleteMany.mockReset()
})

describe('web-push (entrega)', () => {
  it('envía con límite de tiempo, caducidad, tag y contador de no leídas', async () => {
    await sendPushToUsers(['u1', 'u1'], { title: 'T', body: 'B', url: '/x', tag: 'TIPO:s1' })

    expect(sendNotification).toHaveBeenCalledTimes(1)
    const [target, body, options] = sendNotification.mock.calls[0]
    expect(target.endpoint).toBe('https://push.example/1')
    expect(JSON.parse(body)).toEqual({ title: 'T', body: 'B', url: '/x', tag: 'TIPO:s1', badge: 4 })
    expect(options).toMatchObject({ timeout: 5_000, TTL: 86_400 })
  })

  it.each([404, 410])('borra la suscripción caducada (%i)', async (statusCode) => {
    sendNotification.mockRejectedValueOnce({ statusCode })
    await sendPushToUsers(['u1'], { title: 'T', body: 'B' })
    expect(deleteMany).toHaveBeenCalledWith({ where: { endpoint: 'https://push.example/1' } })
  })

  it('un fallo temporal no lanza ni borra la suscripción', async () => {
    sendNotification.mockRejectedValueOnce(new Error('Socket timeout'))
    await expect(sendPushToUsers(['u1'], { title: 'T', body: 'B' })).resolves.toBeUndefined()
    expect(deleteMany).not.toHaveBeenCalled()
  })
})
