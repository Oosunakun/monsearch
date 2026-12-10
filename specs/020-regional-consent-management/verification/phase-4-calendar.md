# Phase 4 Calendar 検証証跡

**対象** Feature 020／R35／Issue #19、T013〜T015

**基準HEAD** `1a60d7a2a5fbb5819556b532fde3fc2d2a83015c`

## 検証内容

| 対象 | 確認結果 |
| --- | --- |
| T013 テスト先行 | 従来の実装で、判定済みでない状態、目的別拒否、一時保留、障害時の説明など新しい条件に対する5件の失敗を確認 |
| T014 実効許可 | 大会ページでのみ既存iframeを生成。目的別のゲートを参照し、生成直前に保存値を確認。取消は既存のiframeを維持し、撤回・実効許可喪失・離脱では除去 |
| T015 既存表示と外部リンク | CalendarとGA4の4通りの選択、既存URL・title・no-referrer・クレジット、日英の説明、設定／再試行、地域APIとCMPの障害時の利用を確認 |
| 実ブラウザーの通信 | 生成HTMLにiframeやCalendar向けのlink要素なし。未許可でリンクが画面内にあっても、hover・focus時点のCalendar要求は0件。明示クリック時に別タブのナビゲーションが1件発生し、同意レコードとゲートは変化なし。外部オリジンを遮断し、Calendarの要求はローカルから模擬応答を返した |
| Phase 3の回帰 | 正常JPのCMP専用JS／CSS要求0件。正常JPの404と通常ページで白背景・枠線・文字色のCSSを検証し、既存CMP・検索動作を再確認 |

## 実行結果

| 実行項目 | 結果 |
| --- | --- |
| 関連Vitest | 5ファイル73件 PASS（大会ページ9件を含む） |
| 全Vitest | 61ファイル1,620件 PASS。テスト用レコードの型注釈を合わせた後、関連73件とtypecheckを再実行 |
| 実アプリのブラウザー試験 | 13件 PASS（Phase 3回帰10件、追加Calendar 3件） |
| 固定版CMPの回帰ブラウザー試験 | 11件 PASS |
| lint・typecheck | PASS |
| 差分検査 | 既存のCRLFを認識する `git -c core.whitespace=cr-at-eol diff --check` がPASS |

## 再現手順と残るHuman QA

リポジトリルートで `node .\scripts\verify-cmp-browser.mjs --app` を実行すると、外部通信を遮断した実アプリ試験を実行できる。手動で確認する場合は `node .\scripts\verify-cmp-browser.mjs --app --manual --region=non_jp` を実行し、大会情報ページを開く。

1. 全拒否またはAnalyticsのみを選ぶ。埋め込みは表示されず、非表示の説明、共通設定、既存の別タブリンクが使える。
2. 共通設定でCalendarのみを許可する。大会情報にiframeが1件生成される。手動試験環境では外部通信を遮断するため、iframe内のGoogleの内容は表示されない。
3. Calendarを撤回するか大会情報から離脱する。iframeがなくなる。大会情報を再表示し、明示的な外部リンク操作は別タブに遷移し、埋め込みの選択を変更しないことを確認する。

Googleが実際に配信するCalendarの表示、MDIアイコンとmonsearch本体での実機IMEは後続Preview Human QAで確認する。GA4との総合通信検証はT026で行う。

## Phase 4 Human Review承認

- Calendarの目的別同意制御と既存の外部リンクの挙動を承認した。
- 大会ページ内とページ下部の2箇所に共通設定ボタンを表示する構成を維持する。
- Humanが調整したCalendar非表示時の説明と外部リンクの補足説明、文字サイズ `0.8rem` と文字色 `#757575` を承認した。
- 日本語の実画面、Googleが配信するCalendarの表示、MDIアイコン、monsearch本体での実機IMEはPreview Human QAへ引き継ぐ。

Phase 5の開始時と撤回経路の接続後に、外部通信を遮断した実アプリ回帰試験13件が通過した。手動調整済みの大会ページの既存テスト期待値は現行文言と一致した。
