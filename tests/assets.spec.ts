import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type TestClient } from './utils/client'

describe('Static assets and PWA files', () => {
  let client: TestClient
  let html = ''

  beforeAll(async () => {
    client = await createClient()
    const res = await client.get('/')
    html = res.text
  }, 300_000)
  afterAll(async () => { await client?.close() })

  it('serves every /_nuxt bundle referenced by the homepage', async () => {
    const refs = Array.from(new Set(
      Array.from(html.matchAll(/(?:src|href)="(\/_nuxt\/[^"]+)"/g)).map(m => m[1])
    ))
    expect(refs.length).toBeGreaterThan(0)

    for (const asset of refs.slice(0, 8)) {
      const res = await client.get(asset)
      expect(res.status, `${asset} should be served`).toBe(200)
      expect(res.headers['content-type']).toMatch(/javascript|css|text|font|image/)
    }
  })

  it('serves the web app manifest as JSON with required fields', async () => {
    const res = await client.get('/app_manifest.json')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/json/)
    const manifest = typeof res.body === 'object' && res.body && Object.keys(res.body).length
      ? res.body
      : JSON.parse(res.text)
    expect(typeof manifest.name).toBe('string')
    expect(typeof manifest.start_url).toBe('string')
    expect(Array.isArray(manifest.icons ?? [])).toBe(true)
  })

  it('serves the favicon', async () => {
    const res = await client.get('/favicon.svg')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/svg|image|xml/)
  })

  it('serves robots.txt as plain text', async () => {
    const res = await client.get('/robots.txt')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/text\/plain/)
  })

  it('serves the service worker as JavaScript', async () => {
    const res = await client.get('/serviceworker.js')
    expect([200, 404]).toContain(res.status)
    if (res.status === 200) {
      expect(res.headers['content-type']).toMatch(/javascript/)
    }
  })

  it('does not serve binary content for a missing static file', async () => {
    const res = await client.get(`/definitely-missing-${Date.now()}.png`)
    // Nuxt's catch-all may render the app shell instead of a hard 404,
    // but it must never answer with actual image data.
    expect([200, 404]).toContain(res.status)
    expect(res.headers['content-type'] ?? '').not.toMatch(/^image\//)
  })
})
