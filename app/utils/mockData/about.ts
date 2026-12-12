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
    'text': '本番サイトでGA4が有効な場合、Cookie等を利用し、閲覧ページや検索条件を含む計測用URL、検索機能の利用状況、アクセス環境（地域・ブラウザーなど）に関する情報をGoogleへ送信します。'
  },
  {
    'id': 'region',
    'subheading': '地域と同意',
    'text': '接続元に基づいて地域を判定します。日本国外の場合や地域を確認できない場合は、アクセス解析とGoogleカレンダーの埋め込みを目的ごとに選べます。日本と判定した場合は通常の設定で動作します。日本と判定されても有効な拒否設定は尊重します。'
  },
  {
    'id': 'choices',
    'subheading': '同意の保存・変更',
    'text': '許可・拒否の選択はブラウザーにまとめて182日間保存します。閲覧だけでは期限を延長せず、選択を変更して保存すると共通の期限が更新されます。「同意設定」が表示される場合は、ページ下部から目的ごとに変更・撤回できます。'
  },
  {
    'id': 'storage',
    'subheading': '保存できない場合',
    'text': '同意設定を読み取れない場合は対象の読み込みを保留します。撤回を保存できない場合は、開いているページで該当する機能の新たな通信を止めます。案内に沿って設定を再試行してください。保存できないまま手動で再読み込みすると以前の設定が適用されることがあります。'
  },
  {
    'id': 'retention',
    'subheading': 'データ保持',
    'text': 'GA4のユーザー単位・イベント単位のデータ保持期間は14か月に設定しています。ブラウザーに保存する同意の期限とは別で、標準の集計レポートやCookieには適用されません。'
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
    'text': '大会情報ページで埋め込み表示が有効な場合、読み込みに伴いIPアドレス等がGoogleへ送信されます。外部リンクは設定にかかわらず別タブで開けます。リンク操作で埋め込みへの同意は変更されません。移動先には[Googleのプライバシーポリシー](https://policies.google.com/privacy)が適用されます。'
  },
  {
    'id': 'external',
    'subheading': 'その他の外部通信',
    'text': '表示に使うフォントとアイコンの取得時に、[Google Fonts](https://developers.google.com/fonts/faq/privacy)と[jsDelivr](https://www.jsdelivr.com/terms/privacy-policy)へIPアドレス等が送られることがあります。この通信は同意設定の対象外です。'
  },
  {
    'id': 'opt-out',
    'subheading': 'GA4のオプトアウト',
    'text': '[Google公式のオプトアウト案内](https://support.google.com/analytics/answer/181881?hl=ja)も参照できます。利用できるブラウザーには制限があります。'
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
    'text': 'We estimate your region from your connection. If you are outside Japan or your region cannot be determined, you can choose separately whether to allow analytics and the embedded Google Calendar. The site uses its regular settings for Japan. A valid saved refusal is respected even when your region is Japan.'
  },
  {
    'id': 'choices',
    'subheading': 'Saving and changing your choices',
    'text': 'We store your choices together in your browser for 182 days. Browsing does not extend this period. Changing and saving a choice renews the shared expiry. If the Consent settings button is shown, you can change or withdraw each choice at the bottom of the page.'
  },
  {
    'id': 'storage',
    'subheading': 'If your choices cannot be saved',
    'text': 'If we cannot read your choices, we hold the affected features back. If we cannot save a withdrawal, we stop the affected feature from starting new requests on the open page. Use the retry option in the notice. A manual reload may restore a previous choice if saving still fails.'
  },
  {
    'id': 'retention',
    'subheading': 'Analytics data retention',
    'text': 'GA4 user and event data is set to be retained for 14 months. This is separate from the browser expiry for consent and does not apply to standard aggregate reports or cookies.'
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
