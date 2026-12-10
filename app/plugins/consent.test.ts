// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConsentState } from '../utils/consent/consent-state'
import type { ConsentRead, Purpose } from '../utils/consent/consent-record'

const valid = (categories: Purpose[]): ConsentRead => ({
  kind: 'valid', record: { categories, expirationTime: 2000, revision: 1,
    consentId: 'known', consentTimestamp: '2026-01-01T00:00:00.000Z', lastConsentTimestamp: '2026-01-01T00:00:00.000Z' },
})
const both: Purpose[] = ['analytics', 'calendar']
const neither = { analytics: false, calendar: false }

describe('document consent gate', () => {
  it('begins closed even for JP and shares one pending region promise', async () => {
    let finish: (value: 'jp') => void = () => {}
    let calls = 0
    const state = createConsentState(() => ({ kind: 'missing' }))
    const resolve = () => {
      calls++
      return new Promise<'jp'>(success => { finish = success })
    }
    const one = state.startRegion(resolve)
    expect(state.startRegion(resolve)).toBe(one)
    state.finishHydration()
    expect(state.view.value.allowed).toEqual(neither)
    finish('jp')
    await one
    expect(calls).toBe(1)
    expect(state.view.value.allowed).toEqual({ analytics: true, calendar: true })
  })

  it.each(['jp', 'non_jp', 'unknown'] as const)('respects recorded refusals for %s', async region => {
    const state = createConsentState(() => valid(['calendar']))
    state.finishHydration()
    await state.startRegion(async () => region)
    if (region !== 'jp') expect(state.view.value.allowed).toEqual(neither)
    state.setCmpReady(['calendar'])
    expect(state.view.value.allowed).toEqual({ analytics: false, calendar: true })
  })

  it.each(['expired', 'outdated'] as const)('uses JP defaults only for a readable %s record', async kind => {
    const saved = valid([])
    if (saved.kind !== 'valid') throw new Error('invalid fixture')
    const state = createConsentState(() => ({ kind, record: saved.record }))
    state.finishHydration()
    await state.startRegion(async () => 'jp')
    expect(state.view.value.allowed).toEqual({ analytics: true, calendar: true })
  })

  it.each(['corrupt', 'unreadable'] as const)('does not promote %s to JP defaults when a key disappears', async kind => {
    let saved: ConsentRead = { kind }
    const state = createConsentState(() => saved)
    state.finishHydration()
    await state.startRegion(async () => 'jp')
    expect(state.view.value.allowed).toEqual(neither)
    saved = { kind: 'missing' }
    state.refresh()
    expect(state.view.value.allowed).toEqual(neither)
  })

  it('holds starts during an operation and keeps failed refusal against a readable old grant', async () => {
    let saved = valid(both)
    const state = createConsentState(() => saved)
    state.finishHydration()
    await state.startRegion(async () => 'jp')
    state.holdStarts(true)
    expect(state.canStart('analytics')).toBe(false)
    state.applySelection(both, ['calendar'])
    state.holdStarts(false)
    expect(state.view.value.allowed).toEqual({ analytics: false, calendar: true })
    expect(state.view.value.error).toBe('save')
    state.refresh()
    expect(state.canStart('analytics')).toBe(false)
    saved = valid(['calendar'])
    state.applySelection(both, ['calendar'])
    expect(state.view.value.error).toBe(null)
    expect(state.view.value.allowed).toEqual({ analytics: false, calendar: true })
  })

  it('does not revive a failed refusal when a different purpose is saved', async () => {
    let saved = valid(both)
    const state = createConsentState(() => saved)
    state.finishHydration()
    await state.startRegion(async () => 'jp')
    state.applySelection(both, ['calendar'])
    saved = valid(['analytics'])
    state.applySelection(both, ['analytics'])
    expect(state.view.value.allowed).toEqual(neither)
    expect(state.view.value.error).toBe('save')
    saved = valid([])
    state.applySelection(['analytics'], [])
    expect(state.view.value.error).toBe(null)
  })

  it('keeps an unaffected choice while waiting to verify a new external grant', async () => {
    let saved = valid(['calendar'])
    const state = createConsentState(() => saved)
    state.finishHydration()
    await state.startRegion(async () => 'non_jp')
    state.setCmpReady(['calendar'])
    const version = state.view.value.generation.calendar
    saved = valid(both)
    expect(state.canStart('analytics')).toBe(false)
    expect(state.canStart('calendar')).toBe(true)
    state.setCmpReady(both)
    expect(state.canStart('analytics')).toBe(true)
    expect(state.view.value.generation.calendar).toBe(version)
  })

  it('restores an unchanged valid choice only after explicit read recovery confirmation', async () => {
    let saved: ConsentRead = { kind: 'unreadable' }
    const state = createConsentState(() => saved)
    state.finishHydration()
    await state.startRegion(async () => 'non_jp')
    saved = valid(['calendar'])
    state.setCmpReady(['calendar'])
    state.applySelection(['calendar'], ['calendar'])
    expect(state.view.value.allowed).toEqual(neither)
    expect(state.view.value.error).toBe('storage')
    state.applySelection(['calendar'], ['calendar'], false, true)
    expect(state.view.value.allowed).toEqual({ analytics: false, calendar: true })
    expect(state.view.value.error).toBe(null)
  })

  it('preserves a failed refusal even if read recovery confirms an unchanged stored grant', async () => {
    let saved = valid(both)
    const state = createConsentState(() => saved)
    state.finishHydration()
    await state.startRegion(async () => 'non_jp')
    state.setCmpReady(both)
    state.applySelection(both, ['calendar'])
    saved = { kind: 'unreadable' }
    state.refresh()
    saved = valid(both)
    state.setCmpReady(both)
    state.applySelection(both, both, false, true)
    expect(state.view.value.allowed).toEqual({ analytics: false, calendar: true })
    expect(state.view.value.error).toBe('save')
  })

  it('cannot verify a grant outside the selection actually accepted by the CMP', async () => {
    const state = createConsentState(() => valid(both))
    state.finishHydration()
    await state.startRegion(async () => 'non_jp')
    state.setCmpReady(['calendar'])
    expect(state.view.value.allowed).toEqual(neither)
    state.setCmpReady(both)
    expect(state.view.value.allowed).toEqual({ analytics: true, calendar: true })
  })

  it('revokes a purpose on expiry only when its effective permission is lost', async () => {
    let saved = valid(both)
    const state = createConsentState(() => saved)
    state.finishHydration()
    await state.startRegion(async () => 'non_jp')
    state.setCmpReady(both)
    expect(state.canStart('analytics')).toBe(true)
    const version = state.view.value.generation.analytics
    if (saved.kind !== 'valid') throw new Error('invalid fixture')
    saved = { kind: 'expired', record: saved.record }
    expect(state.canStart('analytics')).toBe(false)
    expect(state.view.value.generation.analytics).toBeGreaterThan(version)
  })
})
