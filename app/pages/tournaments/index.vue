<script setup lang="ts">
import ContentMaxWidthContainer from '~~/app/components/common/layout/ContentMaxWidthContainer.vue'
import SectionCardShell from '~~/app/components/common/layout/SectionCardShell.vue'
import SectionHeader from '~~/app/components/common/layout/SectionHeader.vue'
import ExternalLinkCard from '~~/app/components/common/links/ExternalLinkCard.vue'
import ConsentSettingsAccess from '~~/app/components/layout/ConsentSettingsAccess.vue'
import {
  TOURNAMENT_CALENDAR_URL,
  mockCalendarExternalLink
} from '~~/app/utils/mockData'

const consent = tryUseNuxtApp()?.$consent
const showCalendar = ref(false)

watch(
  [() => consent?.view.value.allowed.calendar, () => consent?.view.value.held],
  ([allowed, held]) => {
    if (!allowed) {
      showCalendar.value = false
    } else if (!showCalendar.value && !held) {
      showCalendar.value = consent?.canStart('calendar') === true
    }
  },
  { immediate: true },
)

const copy = {
  ja: {
    hidden: '埋め込みカレンダーは現在表示していません。表示するには、同意設定でカレンダーを許可してください。',
    external: '別タブで開く場合は、Googleの',
    privacy: 'プライバシーポリシー',
  },
  en: {
    hidden: 'The embedded calendar is hidden. To show it, allow the tournament calendar in Consent settings.',
    external: 'When you open the calendar in a new tab,',
    privacy: "Google's Privacy Policy",
  },
}

const language = ref<keyof typeof copy>('ja')
onMounted(() => {
  language.value = navigator.language.toLowerCase().split('-')[0] === 'ja' ? 'ja' : 'en'
})
const text = computed(() => copy[language.value])
</script>
<template>
  <ContentMaxWidthContainer>
    <SectionCardShell :margin-bottom="false">
      <template #header>
        <SectionHeader title="大会情報" color="primary" text-class="text-white" />
      </template>
      <div class="tournament-content">
        <p class="calendar-credit">制作：<a href="https://twitter.com/kawamanohito">かわまのひと</a> 様</p>
        <div id="tournament-calendar" class="calendar-region">
          <iframe
            v-if="showCalendar"
            :src="TOURNAMENT_CALENDAR_URL"
            title="モンコレスケジュール（Googleカレンダー）"
            referrerpolicy="no-referrer"
            class="calendar-frame"
          ></iframe>
          <div v-if="!showCalendar || consent?.view.value.error" class="calendar-placeholder">
            <p v-if="!showCalendar">{{ text.hidden }}</p>
            <ConsentSettingsAccess :consent="consent" />
          </div>
        </div>
        <div>
          <ExternalLinkCard
            :title="mockCalendarExternalLink.title"
            :subtitle="mockCalendarExternalLink.subtitle"
            :href="mockCalendarExternalLink.href"
            :icon-src="mockCalendarExternalLink.iconSrc"
            :icon-size="mockCalendarExternalLink.iconSize"
          />
          <p class="calendar-link-note">
            {{ text.external }}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
              {{ text.privacy }}
            </a>{{ language === 'ja' ? 'が適用されます。' : ' applies.' }}
          </p>
        </div>
      </div>
    </SectionCardShell>
  </ContentMaxWidthContainer>
</template>
<style scoped>
.tournament-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.calendar-credit {
  margin-top: 0px;
}

.calendar-region {
  min-width: 0;
  width: 100%;
  border: 1px solid #b6cddc;
}

.calendar-placeholder {
  padding: 16px;
}

.calendar-placeholder > p,
.calendar-link-note {
  font-size: 0.8rem;
  line-height: 1.5;
  color: #757575;
}

.calendar-link-note {
  margin-top: 8px;
}

.calendar-frame {
  display: block;
  width: 100%;
  height: 600px;
  border: 0;
}
</style>
