import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type TestClient } from './utils/client'

describe('Application routes', () => {
  let client: TestClient

  beforeAll(async () => { client = await createClient() }, 300_000)
  afterAll(async () => { await client?.close() })

  // The app is a single-view Nuxt app (app.vue) - every route renders the timer.
  it.each(['/', '/timer'])('GET %s returns rendered HTML', async (path) => {
    const res = await client.get(path)
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/text\/html/)
    expect(res.text).toContain('id="__nuxt"')
  })

  it('GET an unknown route is handled gracefully (rendered page or 404)', async () => {
    const res = await client.get(`/does-not-exist-${Date.now()}`)
    expect([200, 404]).toContain(res.status)
    expect(res.headers['content-type']).toMatch(/text\/html|application\/json/)
  })

  it('GET /_payload.json serves the Nuxt hydration payload as JSON', async () => {
    const res = await client.get('/_payload.json')
    // Only present for prerendered routes; tolerate 404 on other deployments
    expect([200, 404]).toContain(res.status)
    if (res.status === 200) {
      expect(res.headers['content-type']).toMatch(/json/)
      expect(res.text.length).toBeGreaterThan(2)
    }
  })

  it('GET / does not leak a server error page', async () => {
    const res = await client.get('/')
    expect(res.status).toBeLessThan(400)
    expect(res.text).not.toMatch(/Internal Server Error/i)
    expect(res.text).not.toMatch(/500 \(Server Error\)/i)
  })
})
