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
    external: '別タブで開くと、アクセスに関する情報がGoogleへ送信されます。詳しくは',
    privacy: 'Googleのプライバシーポリシー',
    externalEnd: 'をご確認ください。',
  },
  en: {
    hidden: 'The embedded calendar is hidden. To show it, allow Calendar in Consent settings.',
    external: 'Opening Google Calendar in a new tab sends information about your visit to Google. See ',
    privacy: "Google's Privacy Policy",
    externalEnd: ' for details.',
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
            <p v-if="!showCalendar && !consent?.view.value.error" class="consent-notice">{{ text.hidden }}</p>
            <ConsentSettingsAccess :consent="consent" />
          </div>
        </div>
        <div class="consent-control-stack">
          <ExternalLinkCard
            :title="mockCalendarExternalLink.title"
            :subtitle="mockCalendarExternalLink.subtitle"
            :href="mockCalendarExternalLink.href"
            :icon-src="mockCalendarExternalLink.iconSrc"
            :icon-size="mockCalendarExternalLink.iconSize"
          />
          <p class="calendar-link-note consent-notice">
            {{ text.external }}<a
              href="https://policies.google.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
            >{{ text.privacy }}</a>{{ text.externalEnd }}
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

.calendar-frame {
  display: block;
  width: 100%;
  height: 600px;
  border: 0;
}
</style>
