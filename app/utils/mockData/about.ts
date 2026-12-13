import finderReleaseNoteFile from '~~/app/utils/mockData/items/about_release_note.json'

export const mockAboutItems = [
  {
    id: 'overview',
    subheading: '概要',
    text: '本サイトは「モンスター・コレクション」関連作品のカード検索および各種情報を扱う非公式ファンサイトです。'
  },
  {
    id: 'independence',
    subheading: '本サイトの位置づけ',
    text: '本サイトは個人が独自に制作・運営するものであり、他の検索サイト等とは関係ありません。'
  },
  {
    id: 'contentPolicy',
    subheading: '掲載方針',
    text: '公式資料の文章を一部引用しています。見出しや関連カード情報等は、当サイトでカードデータに基づき整理しています。'
  },
  {
    id: 'copyright',
    subheading: '著作権・商標',
    text: '掲載しているテキスト・各種データおよび名称等の権利は、各権利者に帰属します。'
  },
  {
    id: 'disclaimer',
    subheading: '免責事項',
    text: '掲載情報の完全性・最新性を保証するものではありません。正確な情報は必ず公式情報をご確認ください。'
  }
]

export const mockAboutThanksItems = [
  {
    id: 'creators',
    subheading: '開発・歴代運営元',
    text: '作品を生み出し、長年にわたりその歩みを支えてこられた開発元・歴代運営元の皆さまに、心より感謝申し上げます。'
  },
  {
    id: 'monsachi',
    subheading: 'モンサチ 様',
    text: '長年プレイヤーに愛された検索サイト「モンサチ」様より着想を得て開発いたしました。その存在に、心より感謝申し上げます。'
  },
  {
    id: 'players',
    subheading: 'プレイヤー・コミュニティ',
    text: '日々ゲームを支え盛り上げている皆さまに感謝いたします。本サイトも、その一助となれば幸いです。'
  }
]

export const mockAboutHistoryHeaders = [
  { title: '日付', key: 'date', sortable: false },
  { title: 'バージョン', key: 'version', sortable: false },
  { title: '更新内容', key: 'update', sortable: false }
]
export interface FinderReleaseNote {
  id: string,
  date: string,
  version: string,
  update: string,
}
export const mockAboutHistorySourceRows: FinderReleaseNote[] = finderReleaseNoteFile as unknown as FinderReleaseNote[]

export interface AboutAnalyticsItem {
  id: string
  subheading: string
  text: string
}
export const mockAboutAnalyticsItems: AboutAnalyticsItem[] = [
  {
    'id': 'purpose',
    'subheading': '利用目的',
    'text': '当サイトでは、検索機能の改善とサイト運営の参考とするため、Google Analytics 4（GA4）を利用します。'
  },
  {
    'id': 'collection',
    'subheading': '収集情報',
    'text': 'Cookie等を利用し、閲覧ページや検索条件を含むURL、検索機能の利用状況、アクセス環境（地域・ブラウザーなど）に関する情報をGoogleへ送信します。'
  },
  {
    'id': 'retention',
    'subheading': 'データ保持',
    'text': 'GA4のユーザー単位・イベント単位データの保持期間は14か月に設定しています。この設定は標準の集計レポートやCookieには適用されません。'
  },
  {
    'id': 'personal-information',
    'subheading': '個人情報',
    'text': 'GA4の標準データ除去機能を利用しますが、個人情報の送信を完全に防ぐものではありません。検索欄に個人情報を入力しないでください。'
  },
  {
    'id': 'details',
    'subheading': '詳細情報',
    'text': '[Googleによる情報の利用](https://policies.google.com/technologies/partner-sites)および[Googleのプライバシーポリシー](https://policies.google.com/privacy)をご確認ください。'
  },
  {
    'id': 'google-calendar',
    'subheading': 'Googleカレンダー',
    'text': '大会情報ページでは、Googleカレンダーの読み込みに伴い、IPアドレス等の情報がGoogleへ送信されます。詳しくは[Googleのプライバシーポリシー](https://policies.google.com/privacy)をご確認ください。'
  },
  {
    'id': 'external',
    'subheading': 'その他の外部通信',
    'text': '表示に使うフォントとアイコンの取得時に、[Google Fonts](https://developers.google.com/fonts/faq/privacy)と[jsDelivr](https://www.jsdelivr.com/terms/privacy-policy)へIPアドレス等が送られることがあります。この通信は同意設定の対象外です。'
  },
  {
    'id': 'opt-out',
    'subheading': '停止方法',
    'text': '[Google公式のオプトアウト案内](https://support.google.com/analytics/answer/181881?hl=ja)をご参照ください。利用できるブラウザーには制限があります。'
  }
]

export const mockAboutAnalyticsItemsEn: AboutAnalyticsItem[] = [
  {
    'id': 'purpose',
    'subheading': 'Purpose',
    'text': 'We use Google Analytics 4 (GA4) to improve card search and help operate this site.'
  },
  {
    'id': 'collection',
    'subheading': 'Data sent to Google',
    'text': 'When GA4 is enabled on the production site, it uses cookies and receives information about page visits, reporting URLs that can include search terms, search usage, and your access environment, such as region and browser.'
  },
  {
    'id': 'region',
    'subheading': 'Region and consent',
    'text': 'Depending on your region, you may be asked whether to allow Google Analytics and the embedded Google Calendar; your choices are stored for 182 days and can be changed in Consent settings.'
  },
  {
    'id': 'retention',
    'subheading': 'Analytics data retention',
    'text': 'Google Analytics 4 user- and event-level data is retained for 14 months. This setting does not apply to standard aggregated reports or cookies. Consent choices are stored for 182 days.'
  },
  {
    'id': 'personal-information',
    'subheading': 'Personal information',
    'text': 'GA4 data redaction cannot catch every instance of personal information. Do not enter personal information in search fields.'
  },
  {
    'id': 'details',
    'subheading': 'More about Google',
    'text': 'See [how Google uses information from sites that use its services](https://policies.google.com/technologies/partner-sites) and the [Google Privacy Policy](https://policies.google.com/privacy).'
  },
  {
    'id': 'google-calendar',
    'subheading': 'Google Calendar',
    'text': 'The embedded calendar loads only on the Tournaments page when enabled and sends information such as your IP address to Google. The external link opens Google Calendar in a new tab regardless of your choice and does not change your consent for the embedded calendar. The [Google Privacy Policy](https://policies.google.com/privacy) applies there.'
  },
  {
    'id': 'external',
    'subheading': 'Other external requests',
    'text': 'Google Fonts and jsDelivr supply fonts and icons. Loading them may send information such as your IP address independently of these consent settings. See the privacy information for [Google Fonts](https://developers.google.com/fonts/faq/privacy) and [jsDelivr](https://www.jsdelivr.com/terms/privacy-policy).'
  },
  {
    'id': 'opt-out',
    'subheading': 'GA4 opt-out',
    'text': 'Google also provides [opt-out instructions](https://support.google.com/analytics/answer/181881?hl=en) for supported browsers.'
  }
]

export const mockAboutContactItems = [
  {
    id: '1',
    title: 'X（旧Twitter）',
    subtitle: '@Oosunakun',
    iconSrc: '/images/brands/x/logo-black.png',
    iconSize: 16,
    href: 'https://x.com/Oosunakun'
  },
  {
    id: '2',
    title: 'GitHub',
    subtitle: 'Oosunakun/monsearch',
    iconSrc: '/images/brands/github/GitHub_Invertocat_Black.svg',
    iconSize: 20,
    href: 'https://github.com/Oosunakun/monsearch'
  },
]
