import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type TestClient } from './utils/client'

describe('FocusTide SSR homepage', () => {
  let client: TestClient

  beforeAll(async () => { client = await createClient() }, 300_000)
  afterAll(async () => { await client?.close() })

  it('GET / returns 200 with an HTML document', async () => {
    const res = await client.get('/')
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toMatch(/text\/html/)
    expect(res.text).toMatch(/<!DOCTYPE html>/i)
    expect(res.text).toContain('<html')
    expect(res.text).toContain('</html>')
  })

  it('GET / server-renders the Nuxt app root with markup', async () => {
    const res = await client.get('/')
    expect(res.status).toBe(200)
    // Nuxt mounts into #__nuxt and inlines its hydration payload
    expect(res.text).toContain('id="__nuxt"')
    expect(res.text).toMatch(/__NUXT__|__NUXT_DATA__/)
    // SSR should produce a non-trivial body, not an empty shell
    const body = res.text.split('<body')[1] ?? ''
    expect(body.length).toBeGreaterThan(1000)
  })

  it('GET / includes the app metadata in the document head', async () => {
    const res = await client.get('/')
    expect(res.status).toBe(200)
    expect(res.text).toMatch(/<title>[^<]+<\/title>/)
    expect(res.text).toContain('<meta charset="utf-8">')
    expect(res.text).toMatch(/name="viewport"/)
    expect(res.text).toMatch(/rel="manifest"/)
  })

  it('GET / renders localised timer UI text from the i18n bundle', async () => {
    const res = await client.get('/')
    expect(res.status).toBe(200)
    // Strings that come from i18n/en.json and are rendered during SSR
    expect(res.text).toMatch(/Settings/i)
    expect(res.text).toMatch(/minutes/i)
  })

  it('GET / responds to HEAD-like repeated requests consistently', async () => {
    const first = await client.get('/')
    const second = await client.get('/')
    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(typeof second.text).toBe('string')
    expect(second.text).toContain('id="__nuxt"')
  })
})
