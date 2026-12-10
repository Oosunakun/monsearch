# Phase 5 GA4撤回・停止の検証証跡

**対象** Feature 020／R35／Issue #19、T016〜T019

**基準HEAD** `1fbc34d916543ea3c68a1a837603f438ae4e3de9`

## テスト先行と独立検証

T016の追加テストは実装前に10件が失敗し、既存6件が通過した。T017とT018で既存の実transportと同意状態を接続し、次の条件を検証した。模擬範囲はscript挿入・load通知、時刻、保存障害、再読み込み。Playwrightの回帰では外部通信を遮断した。実GA4への送信は0件。

| 条件 | 合格結果 |
| --- | --- |
| モーダル非表示から確定まで | 新規ロード・送信・flushを保留。閉じるのみの場合は有効世代のqueueを維持し、保留中の新規イベントは蓄積しない |
| 撤回・実効許可喪失 | 同期ゲートが閉じ、`ga-disable-<ID>` を設定。旧世代のqueue・timer・loadを無効にし、停止用のconsent commandを発行しない |
| 明示的な撤回の保存成功 | 保存済みの有効な目的別拒否と選択の一致を直接確認した場合だけ、query・hashを維持して現在URLを1回再読み込み。Calendarの選択と実効許可は維持 |
| 保存失敗・読取不能 | 旧許可が残るか正規キーを消去しても当該文書の拒否を保持し、自動再読み込みは0件。明示操作で同じ拒否を再保存し確認できた場合は1回 |
| 期限・revision・別タブ | 非JP／unknownで実効許可を失うと停止。正常JPの期限切れでは既定動作を再評価し、自動再読み込みは0件。退役済みタグは再利用せず、許可が戻った場合は日英で再読み込みを案内 |
| Cookie | 現行タグが管理できるルートPathの `_ga` と現streamの `_ga_<suffix>` を削除。他streamと無関係なCookieを維持。公開ホストではhost-only、現在のホスト、現行タグの自動Domain候補 `gifumoko.net` を対象とする |

退役済みタグを同じ文書で再利用せず、CMPの描画後callbackから再読み込みを起動しない。同意の永続化には既存の正規レコードを使う。[Googleタグの停止設定](https://developers.google.com/tag-platform/security/guides/privacy) · [Cookie設定](https://developers.google.com/tag-platform/security/guides/customize-cookies)

## 実行結果

| 検証 | 結果 |
| --- | --- |
| 実transport・撤回経路の独立試験 | 18件 PASS |
| 関連Vitest | 6ファイル95件 PASS。追加の読取不能・正常JP期限切れ境界は独立18件と全Vitestで再確認 |
| 全Vitest | 62ファイル1,632件 PASS |
| 固定版CMP回帰 | 11件 PASS |
| 実アプリの地域別UI・検索・Calendar回帰 | 13件 PASS（変更前と変更後の両方） |
| lint・typecheck | PASS |
| 差分検査 | 既存CRLFを認識する `git -c core.whitespace=cr-at-eol diff --check` がPASS |

## 後続検証・残存リスク

タグ初期化はT022、検索イベント連携はT023、初回タグ挿入からの通信・Calendarとの総合検証はT026で確認する。撤回前に開始済みの要求は取り消せない。旧許可を更新できず手動再読み込みすると、次の文書で撤回を識別できない場合がある。共有Domainの管理対象Cookieへの影響は承認済みの実環境QAで確認する。日本語の大会画面・Calendar実表示・MDI・monsearch本体での実機IMEは[Phase 4 Human Review](phase-4-calendar.md#phase-4-human-review承認)からPreview QAへ引き継ぐ。

## Phase 5 最終Human Review（承認済み）

正常JPで設定を開いてからCMPが読み込まれるまでにレコードが失効・消失すると、CMPの未選択とアプリの既定許可が異なる。明示的な選択の直前に実効許可を取得し、初回拒否のラッチとGA4の撤回確認に使用するよう修正した。

- 保存成功では対象通信を止め、有効な拒否確認後に同じURLへ一度だけ再読み込みすることを実transportで確認した。
- 保存失敗ではGA4の停止を維持し、Calendarの許可を保った。旧許可の再読取りでも停止を維持した。
- 取消では選択の保存・撤回通知が発生しなかった。有効レコードの無変更保存も回帰確認した。
- 最新の検証は関連60件、全Vitest 1,634件、固定版CMP回帰11件、実アプリ回帰16件がPASS。上の実行結果は初回実装時の履歴。
- HumanがT016〜T019の実装とレビュー結果を承認した。
