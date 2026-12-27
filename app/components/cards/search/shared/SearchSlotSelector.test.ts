import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import SearchSlotSelector from './SearchSlotSelector.vue'

// 選択通知テスト専用。Vuetify overlayの遷移・フォーカス・外側クリックは再現しない。
const selectionOverlay = defineComponent({
  inheritAttrs: false,
  props: { modelValue: Boolean },
  emits: ['update:modelValue'],
  setup(props, { slots }) {
    return () => props.modelValue ? h('div', slots.default?.()) : null
  },
})

const items = [
  { label: '火', value: 'fire', color: 'red' },
] as const

describe('SearchSlotSelector', () => {
  it('選択数を slots model へ通知する', async () => {
    const updateSlots = vi.fn()
    const wrapper = await mountSuspended(SearchSlotSelector, {
      props: {
        label: 'スロットを選択',
        items,
        slots: {},
        match: 'or',
        'onUpdate:slots': updateSlots,
      },
      global: {
        stubs: {
          VDialog: selectionOverlay,
          VBottomSheet: selectionOverlay,
        },
      },
    })

    const clickButton = async (label: string) => {
      const button = wrapper.findAll('button').find(button => button.text() === label)
      if (!button) throw new Error(`「${label}」ボタンが見つかりません`)
      await button.trigger('click')
    }
    const incrementButtons = () => wrapper.findAllComponents({ name: 'VBtn' })
      .filter(button => button.props('icon') === 'mdi-plus')

    try {
      expect(wrapper.find('.selector-list').exists()).toBe(false)
      expect(incrementButtons()).toHaveLength(0)
      expect(updateSlots).not.toHaveBeenCalled()

      await clickButton('スロットを選択')
      expect(wrapper.findAll('.selector-list')).toHaveLength(1)
      const row = wrapper.get('.selector-list > div')
      expect(row.get('span').text()).toBe('火')
      const incrementButton = incrementButtons().find(button => row.element.contains(button.element))
      expect(incrementButton).toBeDefined()
      await incrementButton!.trigger('click')
      expect(updateSlots).toHaveBeenCalledWith({ fire: 1 })
      expect(updateSlots).toHaveBeenCalledTimes(1)

      await clickButton('完了')
      expect(wrapper.find('.selector-list').exists()).toBe(false)
      expect(incrementButtons()).toHaveLength(0)
      expect(updateSlots).toHaveBeenCalledTimes(1)
    } finally {
      wrapper.unmount()
    }
  })

  it('論理条件を match model へ通知する', async () => {
    const updateMatch = vi.fn()
    const wrapper = await mountSuspended(SearchSlotSelector, {
      props: {
        label: 'スロットを選択',
        items,
        slots: {},
        match: 'or',
        'onUpdate:match': updateMatch,
      },
      global: { stubs: { teleport: true } },
    })

    const andButton = wrapper.findAllComponents({ name: 'VBtn' })
      .find(button => button.props('value') === 'and')
    expect(andButton).toBeDefined()
    await andButton!.trigger('click')

    expect(updateMatch).toHaveBeenCalledWith('and')
  })
})
