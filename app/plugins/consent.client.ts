import { defineNuxtPlugin, onNuxtReady } from '#app'
import { consentKey, purposes, readConsentRecord, sameSelection, type Purpose } from '../utils/consent/consent-record'
import { createConsentState } from '../utils/consent/consent-state'
import { resolveConsentRegion } from '../utils/consent/region-client'

type CmpUI = typeof import('../utils/consent/cmp-ui')
type ModalName = 'consentModal' | 'preferencesModal'
type Action = 'auto' | 'settings' | 'retry'

interface Operation {
  before: Purpose[]
  retry: boolean
  confirmation?: {
    firstChoice: boolean
    effectiveBefore?: Readonly<Record<Purpose, boolean>>
  }
}

function editable(element: Element | null) {
  return element instanceof HTMLElement
    && (element.isContentEditable || element.matches('input:not([type="button"]):not([type="checkbox"]):not([type="radio"]), textarea'))
}

function readStored() {
  let raw: string | null | undefined
  const read = readConsentRecord(() => {
    raw = window.localStorage.getItem(consentKey)
    return raw
  })
  return { raw, read }
}

type Snapshot = ReturnType<typeof readStored>

function sameSnapshot(a: Snapshot, b: Snapshot) {
  return a.raw === b.raw && a.read.kind === b.read.kind
}

export default defineNuxtPlugin({
  name: 'consent',
  setup() {
    const state = createConsentState(() => readStored().read)
    const operations = new Map<ModalName, Operation>()
    let ui: CmpUI | undefined
    let initialized = false
    let observed: Snapshot | undefined
    let storageGeneration = 0
    let tail = Promise.resolve()
    let expiry: ReturnType<typeof setTimeout> | undefined
    let pendingHides = 0
    let uiGeneration = 0
    let retryOpening = false
    let banner: HTMLElement | undefined
    let autoFocusTimer: ReturnType<typeof setTimeout> | undefined
    let composing = false

    function scheduleExpiry() {
      clearTimeout(expiry)
      const read = state.view.value.read
      if (read.kind === 'valid') {
        expiry = setTimeout(refresh, Math.min(2 ** 31 - 1, Math.max(1, read.record.expirationTime - Date.now())))
      }
    }

    function resetUI(eraseCorrupt?: Snapshot) {
      uiGeneration++
      operations.clear()
      pendingHides = 0
      state.holdStarts(false)
      clearTimeout(autoFocusTimer)
      autoFocusTimer = undefined
      if (banner) banner.inert = false
      banner = undefined
      initialized = false
      ui?.reset(eraseCorrupt?.read.kind === 'corrupt' && sameSnapshot(eraseCorrupt, readStored()))
    }

    const accepted = () => purposes.filter(purpose => ui?.acceptedCategory(purpose))

    function lifecycle(generation: number): Parameters<CmpUI['run']>[0] {
      const current = () => generation === uiGeneration
      const refreshChoice = () => { if (current()) state.refresh() }
      return {
        onModalReady({ modalName, modal }) {
          if (!current()) return
          if (modalName === 'consentModal') banner = modal
          // 標準ボタンの確定を、単なる閉じる通知や別モーダルの連動から区別する。
          modal.addEventListener('click', (event) => {
            const operation = operations.get(modalName)
            if (!current() || !operation || !ui?.isSelectionConfirmation(event.target)) return
            // CMPが保存する前に、失効・削除を含む最新の実効許可を確認する。
            const { read } = readStored()
            const firstChoice = !ui.validConsent()
              || read.kind === 'missing' || read.kind === 'expired' || read.kind === 'outdated'
            if (firstChoice) state.refresh(read)
            operation.confirmation = {
              firstChoice,
              effectiveBefore: firstChoice ? state.view.value.allowed : undefined,
            }
          }, { capture: true })
        },
        onModalShow({ modalName }) {
          if (!current()) return
          operations.set(modalName, {
            before: accepted(), retry: retryOpening,
          })
        },
        onModalHide({ modalName }) {
          if (!current()) return
          const operation = operations.get(modalName)
          operations.delete(modalName)
          if (!operation) return
          pendingHides++
          state.holdStarts(true)
          // 標準UIの選択保存と非表示通知は同一操作内。描画後のcallbackは待たない。
          queueMicrotask(() => {
            if (!current() || !ui) return
            if (operation.confirmation) {
              state.applySelection(
                operation.before, accepted(), operation.confirmation.firstChoice, operation.retry,
                operation.confirmation.effectiveBefore,
              )
            }
            observed = readStored()
            if (--pendingHides === 0) state.holdStarts(false)
            scheduleExpiry()
          })
        },
        onFirstConsent: refreshChoice,
        onConsent: refreshChoice,
        onChange: refreshChoice,
      }
    }

    async function reconcile(action: Action) {
      state.refresh()
      const view = state.view.value
      if (!view.hydrated || view.region === 'pending') return
      if (action === 'auto' && (view.region === 'jp' || view.error)) return

      ui ??= await import('../utils/consent/cmp-ui')
      const before = readStored()
      state.refresh(before.read)
      if (before.read.kind === 'expired' && Date.now() === before.read.record.expirationTime) {
        // v3.3.1 の初期化は期限と等しい瞬間を有効とする。
        expiry = setTimeout(refresh, 1)
        return
      }
      if (initialized && (action === 'retry' || (observed && !sameSnapshot(observed, before)))) resetUI()

      if (!initialized) {
        const generation = storageGeneration
        await ui.run(lifecycle(uiGeneration))
        const after = readStored()
        state.refresh(after.read)
        observed = after
        if (generation !== storageGeneration || !sameSnapshot(before, after)) {
          // 別タブの更新またはライブラリによる失効済みキーの除去。古い初期化結果は使わない。
          resetUI()
          void request(action)
          return
        }
        if (action === 'retry' && after.read.kind === 'corrupt' && ui.validConsent()) {
          // 有効な正規レコードには触れず、CMPにだけ有効に見える破損値から選び直す。
          resetUI(after)
          observed = readStored()
          state.refresh(observed.read)
          if (observed.read.kind !== 'corrupt') void request(action)
          return
        }
        const choice = accepted()
        if (after.read.kind === 'valid' && (!ui.validConsent() || !sameSelection(after.read.record.categories, choice))) {
          throw new Error('CMP consent differs from the stored selection')
        }
        initialized = true
        state.setCmpReady(choice, false, after.read)
        scheduleExpiry()
      }
      if (action !== 'auto') {
        retryOpening = action === 'retry'
        try {
          ui.showPreferences()
        } finally {
          retryOpening = false
        }
      } else if (!ui.validConsent() && !composing && !editable(document.activeElement)) {
        if (operations.has('consentModal')) return
        ui.show(true)
        // 標準バナーは表示200ms後にフォーカスする。その直前に入力を始めた利用者を保護する。
        autoFocusTimer = setTimeout(() => {
          if (banner) banner.inert = false
          autoFocusTimer = undefined
        }, 250)
      }
    }

    function request(action: Action) {
      tail = tail.then(() => reconcile(action)).catch(() => {
        resetUI()
        state.setCmpReady(null, true)
      })
      return tail
    }

    function refresh() {
      const fresh = readStored()
      state.refresh(fresh.read)
      if (observed && !sameSnapshot(observed, fresh) && initialized) resetUI()
      observed = fresh
      scheduleExpiry()
      void request('auto')
    }

    const region = state.startRegion(resolveConsentRegion)
    void region.then(refresh)
    onNuxtReady(() => {
      state.finishHydration()
      refresh()
    })
    window.addEventListener('storage', (event) => {
      if (event.key === null || event.key === consentKey) {
        storageGeneration++
        refresh()
      }
    })
    window.addEventListener('pageshow', (event) => { if (event.persisted) refresh() })
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh() })
    document.addEventListener('focusin', (event) => {
      if (banner && autoFocusTimer && editable(event.target instanceof Element ? event.target : null)) {
        banner.inert = true
      }
    })
    document.addEventListener('focusout', () => queueMicrotask(() => { void request('auto') }))
    document.addEventListener('compositionstart', () => { composing = true })
    document.addEventListener('compositionend', () => {
      composing = false
      void request('auto')
    })

    return { provide: { consent: {
      view: state.view,
      analyticsWithdrawal: state.analyticsWithdrawal,
      canStart: state.canStart,
      showSettings: () => request('settings'),
      retry: () => request('retry'),
    } } }
  },
})
