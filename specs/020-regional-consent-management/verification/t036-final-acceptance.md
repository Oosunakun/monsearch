# T036 リリース前の最終検証結果（Feature 020／Issue #19）

**判定**　現行の公開前受入条件を満たす。developの証跡照合を完了し、T001〜T036の36/36件（100%、未完了0件）。

**対象**　v1.2.0、develop SHA `ae9ec6ef04d9af3cc33dca793bcd4cb97fe365aa`。PR #39・#40・#41で反映された実装と、2026-12-14 JSTのHuman承認・タスク再編を根拠とする。今回は既存結果とコード・テスト・記録を照合した。

## 受入範囲とタスク再編

Human Decision（2026-12-14 JST）により、受入はLocal・CI・Develop Previewの既存証跡を使って公開前にdevelopで完結させる。旧T036（Production Human QA）と旧T037（実GA4送信試験）は未実施・取り下げ。旧T038（最終検証結果の集約）を新T036として実施した。T001〜T035の判定は当時のまま保持する。[タスク再編履歴](../tasks.md#タスク再編履歴2026-12-14-jst)を参照。

## 既存証跡

| 証跡 | 観測・判定 |
| --- | --- |
| L1 [固定版CMP・T009](t009-go.md) | 自動検証・コードレビューと固定版fixtureの実機IME 5項目PASSでHuman GO。実機情報・生ログは未共有 |
| L2 [Phase 3](phase-3-human-review.md)・[Phase 4](phase-4-calendar.md) | 共通設定・404・合成IME、Calendarの目的別制御、明示リンク・外部通信の模擬、表示と操作へのHuman承認 |
| L3 [Phase 5](phase-5-analytics-withdrawal.md) | 実transportの停止・保存失敗と旧許可、次文書への拒否の持続、Cookie削除処理の独立検証。外部タグと通信は模擬 |
| L4 [Phase 6](phase-6-analytics-delivery.md) | 3イベント・URL加工・SPA・検索回帰、撤回や失効後の模擬要求の増分0、静的監査・配信入力照合。Preview相当はタグ取得・模擬計測0件 |
| L5 [Phase 7 Local](phase-7-local.md) | 当時の全Vitest 62ファイル1,654件、固定版CMP 11ケース、実アプリ16ケース、lint・typecheck、両相当の静的生成・監査、Functionsビルド・PII事故机上検証を記録 |
| C [PR・developのCIと配信記録](t035-preview-plan.md#t035の完了記録2026-12-14-jst) | PR #40の品質ゲート 49214438903、develop 49216678722、PR #41の品質ゲート 49244114716、develop 49244828616 はPASS。PR #41では関連Vitest 56件と、静的成果物・遮断下ブラウザー試験を別途合格と記録 |
| P [Develop Preview・T035](t035-preview-plan.md#t035の完了記録2026-12-14-jst) | 初回機能QA（PR #39）、詳細なUI・文言QA（PR #40）、最終候補のHuman確認（PR #41）をそれぞれPASSとして記録。PR #41後の全項目再試験や未共有の実測値は含めない |

## 全23要件の照合

各行は現行の受入範囲に対応するコード・試験と過去の結果を確認したもの。L1〜L5はLocal、CはCI／Preview配信の記録、PはDevelop PreviewのHuman報告を指す。Production相当の試験はLocal成果物とダミーID・模擬応答を使用した。

| 要件 | 実装・試験の参照先 | 確認した証跡と範囲 |
| --- | --- | --- |
| FR-001 地域判定 | [Function](../../../functions/api/consent-region.ts)・[クライアント試験](../../../app/utils/consent/region-client.test.ts) | L1・L5・P。no-store、query／referrer抑止、文書内共有、異常応答・静的fallback。ヘッダーの観測はLocal証跡を根拠とする。 |
| FR-002 対象と既存UX | [同意状態](../../../app/utils/consent/consent-state.ts)・[共通設定](../../../app/components/layout/ConsentSettingsAccess.vue) | L2・L5・P。通常JP、保存済み拒否、非JP・不明、破損からの復旧を区別。 |
| FR-003 共通CMP | [CMP設定](../../../app/utils/consent/cmp-ui.ts)・[固定版ブラウザー試験](../../../scripts/verify-cmp-browser.mjs) | L1・L2・L5・P。許可・拒否、設定変更、日英と英語fallback、環境共通のカテゴリ。Production相当はLocalで照合。 |
| FR-004 保存と再同意 | [レコード試験](../../../app/utils/consent/consent-record.test.ts)・[同意状態試験](../../../app/plugins/consent.test.ts) | L1・L3・L5・P。単一レコード、182日、revision、無変更保存、失効、別タブ・復帰・破損時の扱い。 |
| FR-005 通信許可の境界 | [同意プラグイン](../../../app/plugins/consent.client.ts)・[統合ブラウザー試験](../../../scripts/verify-analytics-browser.mjs) | L3〜L5。未許可、失効、撤回、保存障害、古い通知での開始・再開を遮断／模擬下で確認。 |
| FR-006 GA4環境・基本動作 | [環境条件](../../../app/utils/analytics/policy.ts)・[transport試験](../../../app/utils/analytics/transport.test.ts) | L3〜L5・C。Production相当の模擬タグと広告抑止、Preview相当のタグ・模擬計測0件、CIの環境ゲート。Google実タグのping・beaconは未検証。 |
| FR-007 計測契約 | [計測回帰試験](../../../app/utils/analytics/analytics.test.ts)・[統合ブラウザー試験](../../../scripts/verify-analytics-browser.mjs) | L4・L5。手動3イベント、固定title・referrer、初回・SPAのPV、重複・遡及の抑止。Google標準の自動イベントは未検証。 |
| FR-008 GA4撤回と保存不能 | [撤回試験](../../../app/plugins/analytics.test.ts)・[transport試験](../../../app/utils/analytics/transport.test.ts) | L3〜L5。同期停止、旧世代破棄、同URL再読込・他目的維持・保存失敗時の再読込抑止。Cookie削除はLocal試験の範囲で確認。 |
| FR-009 Calendar埋め込み | [大会ページ](../../../app/pages/tournaments/index.vue)・[大会ページ試験](../../../app/pages/tournaments/index.test.ts) | L2・L4・L5・P。許可・離脱・撤回・失効とiframe、title・referrer。Calendar要求はLocalで模擬。Google配信内容の個別証跡は未提示。 |
| FR-010 Calendar案内・外部リンク | [大会ページ試験](../../../app/pages/tournaments/index.test.ts)・[共通設定試験](../../../app/components/layout/ConsentSettingsAccess.test.ts) | L2・L5・P。未許可・障害時の案内、再試行、別タブ・安全属性・同意非連動、先行要求抑止。最終文言や障害UIはPR #40後のHuman QA。 |
| FR-011 既存PII対策 | [URLとreferrer加工](../../../app/utils/analytics/pageContext.ts)・[transport試験](../../../app/utils/analytics/transport.test.ts) | L4・L5。Allowlist、上限、hash除外、共有コンテキストと模擬送信、公開URL維持。Google側の実受信・標準除去結果は未検証。 |
| FR-012 PII事故対応 | [GA4運用手順](../../../docs/analytics.md) | L5の机上検証。停止、影響範囲、権限者の削除検討、再発防止と再開。実PII・実削除依頼は対象外。 |
| FR-013 開示と帰属 | [About試験](../../../app/pages/about/index.test.ts)・[第三者表示](../../../public/third-party-notices.txt) | L5・C・P。最終開示の日英・表示条件・大会ページ誘導とCookieConsentの帰属を照合。 |
| NFR-001 検索への非干渉 | [検索hook試験](../../../app/composables/useCardSearch.test.ts)・[実データ検索試験](../../../tests/integration/cardSearchRealData.test.ts) | L2・L4・L5。結果・件数・URL・履歴・ページ送り・再試行、計測例外と検索の分離、503模擬での静的検索。 |
| NFR-002 移植性 | [共通型](../../../shared/consent/region.ts)・[Function試験](../../../tests/integration/consentRegionFunction.test.ts) | L1・L5。Cloudflare依存をFunctionに分離。クライアントは共通の三値を扱い、APIなしを模擬。IP・生の国コード非保存。 |
| NFR-003 アクセシビリティ | [CMP設定](../../../app/utils/consent/cmp-ui.ts)・[実アプリブラウザー試験](../../../scripts/verify-cmp-browser.mjs) | L1・L2・L5・P。非モーダル、キーボード・フォーカス、固定版の実機IMEと実アプリの合成イベント、Previewの操作報告を区別。 |
| NFR-004 配信の継承 | [成果物監査](../../../scripts/verify-pages-artifact.mjs)・[配信入力照合](../../../scripts/verify-pages-inputs.mjs)・[Workflow](../../../.github/workflows/pages-ci-cd.yml) | L4・L5・C・P。判定API限定、静的配信、Functions独立ビルドと配信入力照合、CMP専用JS・CSS識別、CIのPreview配信。 |
| NFR-005 保守と試験 | [依存固定](../../../package.json)・[同意レコード](../../../app/utils/consent/consent-record.ts) | L1・L5・C。単一レコード・固定版・通常JPでのCMP専用資産0件、実測と模擬の区分。 |
| SC-001 地域・既存UX | [判定試験](../../../app/utils/consent/region-client.test.ts)・[実アプリ試験](../../../scripts/verify-cmp-browser.mjs) | L1・L2・L5・P。通常JPの非表示、保存済み拒否、非JP・不明・障害、文書内共有と検索回帰。 |
| SC-002 目的別の通信制御 | [統合ブラウザー試験](../../../scripts/verify-analytics-browser.mjs) | L2・L4・L5・P。許可4組合せ、未許可の要求抑止、模擬Calendar、既存リンクとクリック前の通信。 |
| SC-003 保存・撤回の出口 | [同意プラグイン試験](../../../app/plugins/consent.test.ts)・[撤回試験](../../../app/plugins/analytics.test.ts) | L1・L3〜L5。期限境界・revision・復旧・撤回後の新規模擬要求抑止、同URL再読込の条件。 |
| SC-004 計測・環境の回帰 | [計測回帰試験](../../../app/utils/analytics/analytics.test.ts)・[統合ブラウザー試験](../../../scripts/verify-analytics-browser.mjs) | L4・L5・C・P。手動3イベント・非遡及、模擬の許可状態と共有コンテキスト、Preview相当のタグ・模擬計測0件。 |
| SC-005 証跡・開示・運用 | [静的監査](../../../scripts/verify-pages-artifact.mjs)・[運用手順](../../../docs/analytics.md) | L5・C・P。Localのヘッダー・初期資産監査、品質ゲートとPreview、日英の開示・帰属・事故対応手順。実環境の観測範囲は後記。 |

## 未検証事項・残存リスク

- Production Human QAと試験目的の実GA4送信は未実施。Google実タグ内部の自動イベント（`first_visit`、`session_start`、`user_engagement`）、ping・beacon、実CookieのDomain／Path・削除範囲、Google側の受信・標準除去、管理画面の最新値は未検証。
- Previewの承認は提供された観測範囲による。実測時刻・Deployment ID、端末・ブラウザー、個別の実地域と模擬の内訳・通信数、Calendar実表示の個別記録は未提示。fixtureでの実機IMEとmonsearch本体での合成IME・Preview報告を区別する。実枠の消費試験やProductionの実CDN・Access・地域判定は受入で測っていない。
- IPベースの地域推定（VPN・共有ネットワーク等）、撤回前に開始した通信、すべての保存が失敗した後の手動再読込、共有Cookieの帰属と自由入力に残るPIIの可能性は残存する。技術的対策の受入と法令・規約への完全適合は別の判断。

## 公開前の完了条件と運用の分離

- developの実装を対象に23/23要件を既存の証跡へ対応付け、CIの品質ゲートとPreview配信、T035の最終Human承認を確認した。上記未検証事項は再編後の受入における未実施の観測として記録し、旧タスクの合格には算入しない。現行の開発・受入に残るタスクは0件。
- Productionの公開は独立した判断。公開後の配信成功確認と通常監視は運用として別に記録する。検証記録の更新だけを目的とした再リリースは行わない。Issue #19の完了・CloseはFeatureの受入やProduction公開とは別に扱う。
