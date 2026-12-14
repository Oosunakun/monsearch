import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import DefaultLayout from './default.vue'
import ConsentSettingsAccess from '~~/app/components/layout/ConsentSettingsAccess.vue'

vi.mock('vuetify', async (original) => ({
  ...await original<typeof import('vuetify')>(),
  useDisplay: () => ({ mdAndUp: ref(true), mobile: ref(false) }),
}))

const route = ref({ name: 'cards' })
mockNuxtImport('useRoute', () => () => route.value)

mockNuxtImport('useQuickSearch', () => () => ({
  quickSearchState: ref({ selectedCardPool: '', selectedSearchType: 'name', searchText: '' }),
  cardPools: [],
  searchTypes: [],
  runQuickSearch: () => {},
}))

describe('通常レイアウト', () => {
  it.each([['tournaments', false], ['cards', true]])('%sで共通設定を配置し、フッターのライブ通知を制御する', (name, announce) => {
    route.value = { name }
    const wrapper = mount(DefaultLayout, {
      slots: { default: '<section data-testid="page">検索ページ</section>' },
      global: { stubs: {
        AppNavigationDrawer: true, AppHeader: true, NuxtLoadingIndicator: true, ConsentSettingsAccess: true,
        VApp: { template: '<div><slot /></div>' },
        VMain: { template: '<main><slot /></main>' },
        VContainer: { template: '<div><slot /></div>' },
      } },
    })
    expect(wrapper.get('[data-testid="page"]').text()).toBe('検索ページ')
    const access = wrapper.getComponent(ConsentSettingsAccess)
    expect(access.props('errorPage')).toBe(false)
    expect(access.props('announceFault')).toBe(announce)
    wrapper.unmount()
  })
})
