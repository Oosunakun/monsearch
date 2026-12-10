<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useNuxtApp } from '#app'

const { $consent } = useNuxtApp()
const view = computed(() => $consent?.view.value)
const starts = ref({ analytics: 0, calendar: 0 })
const observed = ref<string[]>([])

watch(() => view.value?.allowed.analytics, (allowed) => {
  observed.value.push(allowed ? 'analytics-on' : 'analytics-off')
}, { flush: 'sync' })

onMounted(() => {
  window.addEventListener('cc:onChange', (event) => {
    if (!(event instanceof CustomEvent)) return
    const detail: unknown = event.detail
    if (!detail || typeof detail !== 'object' || !('changedCategories' in detail) || !('cookie' in detail)) return
    const { changedCategories, cookie } = detail
    if (!cookie || typeof cookie !== 'object' || !('categories' in cookie)) return
    observed.value.push('callback-change:' + JSON.stringify([changedCategories, cookie.categories]))
  })
  starts.value = { analytics: 0, calendar: 0 }
})

function attempt() {
  if ($consent?.canStart('analytics')) starts.value.analytics++
  if ($consent?.canStart('calendar')) starts.value.calendar++
}
</script>

<template>
  <main>
    <h1>Consent browser fixture</h1>
    <button type="button" data-testid="settings" @click="$consent?.showSettings()">Consent settings</button>
    <button type="button" data-testid="retry" @click="$consent?.retry()">Retry consent</button>
    <button type="button" data-testid="attempt" @click="attempt">Attempt both purposes</button>
    <label>
      Search
      <input type="search" data-testid="search" />
    </label>
    <output data-testid="analytics-starts">{{ starts.analytics }}</output>
    <output data-testid="calendar-starts">{{ starts.calendar }}</output>
    <output data-testid="region">{{ view?.region ?? 'pending' }}</output>
    <output data-testid="analytics">{{ view?.allowed.analytics ?? false }}</output>
    <output data-testid="calendar">{{ view?.allowed.calendar ?? false }}</output>
    <output data-testid="error">{{ view?.error ?? 'none' }}</output>
    <output data-testid="events">{{ JSON.stringify(observed) }}</output>
    <output data-testid="persisted">no</output>
  </main>
</template>
