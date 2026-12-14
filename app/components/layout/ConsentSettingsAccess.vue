<script setup lang="ts">
import type { NuxtApp } from '#app'
import { computed, onMounted, ref } from 'vue'
import { purposes } from '~~/app/utils/consent/consent-record'

const { consent = undefined, errorPage = false, announceFault = true } = defineProps<{
  consent?: NuxtApp['$consent']
  errorPage?: boolean
  announceFault?: boolean
}>()

const reloadRequired = tryUseNuxtApp()?.$analyticsReloadRequired

const copy = {
  ja: {
    settings: '同意設定',
    retry: '同意設定を再読み込み',
    reload: 'アクセス解析の再開には、このページの再読み込みが必要です。',
    storage: '同意設定を読み取れませんでした。',
    save: '同意設定を保存できませんでした。',
    cmp: '同意設定を読み込めませんでした。',
    unavailable: '同意設定を読み込めませんでした。トップページに戻って再試行してください。',
  },
  en: {
    settings: 'Consent settings',
    retry: 'Reload consent settings',
    reload: 'Reload this page to resume analytics.',
    storage: 'Consent settings could not be read.',
    save: 'Consent settings could not be saved.',
    cmp: 'Consent settings could not load.',
    unavailable: 'Consent settings could not load. Return to the home page and try again.',
  },
}

const locale = ref<keyof typeof copy>()
onMounted(() => {
  locale.value = navigator.language.toLowerCase().split('-')[0] === 'ja' ? 'ja' : 'en'
})

const text = computed(() => locale.value && copy[locale.value])
const view = computed(() => consent?.view.value)
const fault = computed(() => {
  if (!text.value || !view.value?.error) return
  return text.value[view.value.error]
})
const unavailable = computed(() => !!text.value && errorPage && !consent)
const showSettings = computed(() => {
  if (!text.value || !view.value?.hydrated || view.value.region === 'pending') return false
  if (view.value.region !== 'jp') return true
  const read = view.value.read
  return read.kind === 'valid' && purposes.some(purpose => !read.record.categories.includes(purpose))
})
</script>

<template>
  <div
    v-if="text && (unavailable || fault || showSettings || reloadRequired)"
    class="consent-access"
    :class="{ 'consent-control-stack consent-access--fault': fault }"
  >
    <p v-if="unavailable" role="status">{{ text.unavailable }}</p>
    <p v-if="reloadRequired" role="status">{{ text.reload }}</p>
    <v-btn
      v-if="fault || showSettings"
      type="button"
      variant="flat"
      density="compact"
      :prepend-icon="fault ? 'mdi-reload' : 'mdi-cog'"
      class="consent-settings-btn font-weight-medium"
      @click="fault ? consent?.retry() : consent?.showSettings()"
    >
      {{ fault ? text.retry : text.settings }}
    </v-btn>
    <p v-if="fault" :role="announceFault ? 'status' : undefined" class="consent-notice">{{ fault }}</p>
  </div>
</template>

<style scoped>
.consent-access {
  margin-block-start: 1rem;
  font-size: 0.875rem;
}

.consent-access--fault {
  align-items: flex-start;
}

.consent-settings-btn {
  min-height: 44px;
  background-color: #ffffff;
  color: #616161;
  border: 1px solid #bdbdbd;
}

.consent-settings-btn:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}
</style>
