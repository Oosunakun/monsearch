# T035 Preview配信・Human QA計画

**状態** v1.2.0の範囲・統合経路はHuman確定。[developへの統合記録](#v120の統合経路)を追記した。T035の完了判定は保留。

**確認対象** Feature 020／Issue #19。当初の方針同期の基準HEADは `4024aab5bc190c4fd35b302e6dfb550df070c619`。当初は配信候補の最終SHAをPRで確定する計画だった。

承認済みの[仕様](../spec.md)・[Implementation Plan](../plan.md)・[タスク](../tasks.md)・[quickstart](../quickstart.md)に従う。T001〜T034が完了し、T035〜T038は未完了。[Phase 7のHuman承認とAbout残件](phase-7-local.md#human-review承認とproduction公開前の残件)を引き継ぐ。

## v1.2.0の統合経路

当初は複数案件向けの統合ブランチ運用を想定していた。Human承認後、単独リリースでは `integration/next-release` を経由せずにdevelopへ統合する方針を採用した。[PR #39](https://github.com/Oosunakun/monsearch/pull/39)でFeature 020をdevelopへ統合し、[PR #40](https://github.com/Oosunakun/monsearch/pull/40)で最終UI・文章と更新履歴を同ブランチへ統合した。PR #40のマージコミットは `15c891a8146959cf724f4753824a0903f220bc73`。

Productionへ進む場合はdevelopからmainへの差分と候補SHA、更新履歴を照合し、Productionの公開承認を別に得る。今回の統合記録はT035の完了・公開承認・実GA4送信を記録するものではない。

## 確定したリリース方針（方針同期時の記録）

- **v1.2.0はFeature 020／Issue #19の単独リリース。** 他のIssueは対象外。
- 統合経路は `feature/regional-consent-management → develop → main`。 `integration/next-release` は複数Issueの統合用で、単独リリース時は使用任意。今回は経由しない。SpecificationのNFR-004に記載された経路に対し、このリリースでは今回のHuman Decisionを適用する。品質ゲートとDirect Uploadは既存の手順に従う。
- About等のHuman最終調整はProduction公開前に完了する。v1.2.0の更新履歴はPRの最終コミットで追記し、PRの差分と成果物のバージョンを照合する。今回の変更は方針・計画の同期。

## 配信候補とブランチ確認

| ブランチ | 方針同期開始時のローカル参照 | 今回の役割 |
| --- | --- | --- |
| `feature/regional-consent-management` | `4024aab5bc190c4fd35b302e6dfb550df070c619` | T035配信候補の基準 |
| `develop` | `0f1fddd213f23af95bb3e9d43174d3639c29fa4f` | Feature統合とPreview配信 |
| `main` | `7403a9942ca56f92f8488aadc2d19be945d54075`（`v1.1.2`） | Production配信 |
| `integration/next-release` | `0f1fddd213f23af95bb3e9d43174d3639c29fa4f` | 複数Issueの統合用。今回は使用対象外 |

方針同期前の作業ツリーはクリーン。前回の実装候補 `3a3816d` から `4024aab` までの追加差分は、Phase 7証跡と本計画の2文書のみ。Human確認済みのこの差分をローカルでも再照合した。

配信前点検時、GitHubとローカルの `origin/*` の `develop`、`main`、`integration/next-release` は一致していた。Git CLIで参照を取得できなかったためGitHub APIで照合し、同名featureブランチは確認されなかった。点検時の `develop` は `main` の祖先で、ツリー差は0。配信前にPRの差分とGitHub上の先端を改めて照合する。

現行 `develop.monsearch.pages.dev/` は未認証HTTP要求をAccessログインへ302で転送した。これは既存aliasの入口の確認。認証後の到達、実効ポリシー、候補配信の個別URLやAPI・静的資産の保護は下記のQAに残る。[Cloudflare Pages Preview](https://developers.cloudflare.com/pages/configuration/preview-deployments/)

## 承認後の配信手順（方針同期時の計画）

1. HumanがPRの候補SHA、Feature 020／Issue #19の差分、統合・Preview配信・QAの実施を承認する。 `develop` と `main` の先端を再照合し、予定外の差分があれば再確認する。既存Accessの対象者と適用先、Pages `monsearch` のProduction branchが `main` であること、既存のCloudflare認証情報が使えることを、権限のあるHumanが値を記録せず確認する。
2. `feature/regional-consent-management → develop` のPRで、最終コミットに `app/utils/mockData/items/about_release_note.json` のv1.2.0更新履歴を含める。Files changedとhead SHAを確認し、最終SHAで `monsearch-quality` の合格を待つ。品質検査は固定版Node/npm、clean install、lint、typecheck、Vitest、SSG generate、静的成果物監査、build-info照合、Functions独立ビルド、配信入力のSHA-256、作業ツリー検査を含む。PRの検査と `develop` へのpushによる配信は別の工程。
3. Preview配信承認後にdevelop宛てPRをマージする。 `develop` へのpushで品質検査を再実行し、削除イベントを除く初回実行（`run_attempt == 1`）の成功時にだけ配信へ進む。 `develop` ではGA4無効・測定IDなし。配信Jobは同一Runのartifact ID・digest、build-info、SHA-256指紋、イベントSHAと現行branch tipを照合し、 `monsearch` の `develop` へWrangler Direct Uploadする。Functionsは `functions/api/consent-region.ts` と共有型を使用し、 `_routes.json` の対象は `/api/consent-region` のみ。静的資産は検証済み `.output/public` を用いる。[Workflow](../../../.github/workflows/pages-ci-cd.yml)・[Direct Uploadの公式手順](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)
4. Actions Run、対象SHA、artifact ID、Pages Deployment ID、alias、個別URLを記録し、対象版であることを照合する。未認証時に配信資産が取得できる、品質検査が失敗する、SHA・指紋・配信先が不一致のいずれかなら後続QA・昇格を保留する。再実行での配信や手動Uploadは使わず、復旧は既存の運用手順とHuman判断に従う。 `main` への統合・本番配信・実GA4送信は個別の後続承認で扱う。
5. T035のPreview Human QA結果を記録する。About等のHuman最終調整をProduction公開前に済ませる。調整で配信内容が変わる場合は、変更後の候補を品質ゲートに通し、該当するPreview項目を再確認する。 `develop → main` のPRではFeature 020／Issue #19の単独差分、v1.2.0の更新履歴と最終候補のSHAを再照合し、Production公開の個別承認を待つ。

## Preview Human QA

既存のAccess許可者が、拡張機能や過去の同意・GA Cookieの影響がない専用プロファイルを用意する。GA4タグ・計測先の外向き通信を最初のページ遷移前から遮断し、遮断された**要求試行も**計数する。Calendar・MDIの確認では、その2サービスの実表示に必要な通信を観測できるようにする。NetworkのPreserve logとStorageを使い、同意操作前後の記録を比較する。

| 項目 | 操作と合格条件 | 区分 |
| --- | --- | --- |
| 配信・Access保護 | 新Deploymentのaliasと個別URLでHTML、地域API、カードJSON、代表的なJS／CSSへのアクセスを確認。未認証では既存Accessが遮断し、許可者は認証後に対象版へ到達する。認証cookie・メール・トークン・リダイレクトqueryを証跡に載せない | 実環境 |
| 地域判定・キャッシュ | 通常の同一origin GETを確認。応答200・JSONが `jp`／`non_jp`／`unknown` のいずれか、 `Cache-Control: no-store`。実要求に元ページのreferrer・検索queryがなく、1文書1回、SPA遷移では追加取得0回。再読み込みでは新規取得し、ブラウザー・CDNキャッシュから古い地域を再利用しないことをNetworkで確認。実際に利用できる接続元の結果と区分を記録する | 実環境 |
| 地域・API障害の分岐 | 実接続で観測できない地域や429／503、遅延、HTML fallbackは専用ブラウザー内で地域API応答だけを差し替える。 `unknown` 時もCMPと静的検索が継続し、未許可の対象通信は0。実際の無料枠を消費する試験は行わない | 模擬 |
| 日英CMP・目的別同意 | 日・英プロファイルで初回バナーと詳細設定、通常画面と404、両許可・GA4のみ・Calendarのみ・両拒否を比較。通常JPの初回は同意UIとCMP専用資産要求0。保存済み拒否を持つJPでは拒否した目的を保留し、設定導線が使える。英語fallback・モバイル表示・キーボード操作も確認する | 実環境のUI。作成に使った地域が模擬なら併記 |
| 保存・撤回 | 同一プロファイルで再訪し、選択が復元されること、通常閲覧・無変更保存で期限が延びないことを確認。目的別変更・撤回で他目的を維持し、Calendar撤回でiframeを除去する。GA4選択と撤回はUI・保存で検証し、Productionの実タグ・Cookie停止の合格には算入しない。期限切れ・破損・保存障害は必要に応じ専用プロファイルで模擬する | 実環境の操作と故障模擬を別記 |
| Calendar実表示・MDI | 大会ページでCalendar許可時に実内容が表示され、未許可・撤回・離脱でiframeの新規取得がなくなることを確認。明示クリックの前に外部リンクから対象への通信が始まらず、リンクは未許可・CMP障害時も利用可能。別タブ・既存リンク先・クレジットと、実画面のMDIアイコンも確認 | 実環境 |
| 実機IME・検索回帰 | monsearch本体で日本語入力のフォーカス・未確定文字・変換候補・Enter確定を確認。ほかに検索URL、結果・件数、ページ送り、履歴、必要に応じ故障模擬からの再試行を確認 | 実機。データ取得障害は模擬と明記 |
| GA4ゼロ通信 | 通常JP・非JP／不明の全選択、再訪、撤回、検索／SPA遷移を通して、GA4タグとcollect等の要求試行0件、実送信0件、新規GA Cookie 0件。Access認証画面などPreviewアプリ以外の通信とは観測元を分ける | 実環境・外向きGA4遮断 |

各ケースに実施時刻、URL種別、SHA／Deployment、ブラウザー・端末、地域の入力と実判定／模擬の区分、同意状態、結果、未確認事項を記録する。ここでの計画と配信前確認でT035を完了扱いにしない。
