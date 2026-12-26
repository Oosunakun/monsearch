# Language Requirement

- ユーザーとの対話、Spec Kitが生成する仕様・設計・タスク・レビューコメントは日本語で記述してください。
- コード、CLIコマンド、設定値、ファイル名、識別子、一般的な技術用語は原表記を維持してください。
- ユーザーが明示的に別言語を指定した場合は、その指示を優先してください。

# Execution Environment

- 実行環境に起因する可能性が高いエラー（Sandbox・権限・OS制約など）と判断した場合は、実装失敗として扱わず、判断根拠を示した上でユーザーへ確認する。
- ユーザーの承認によって制約を解除できる可能性がある場合は、代替手段を試して停止する前に、理由を説明して承認を求めてください。
- 権限昇格やSandbox外実行など、実行方法を変更する場合は、実行前に必ずユーザーへ確認してください。
- 環境制約による失敗であると判断した場合は、その根拠を示してください。

# Documentation Governance

1. `docs/architecture/` の正式Specificationを、現行の承認済み仕様の正本とする。
2. `specs/` 配下の番号付きFeatureディレクトリは、Featureごとの要件・設計・判断・検証の履歴とする。完了済みFeatureの資料は原則として変更しない。
3. 後続Featureで仕様を変更するときは、変更理由と設計判断を新Featureの資料に記録し、対応する正式Specificationを更新する。過去Featureの資料は当時の記録として保存する。
4. 仕様の優先順位は、Feature番号の大小だけで判断しない。
5. ソースコードとテストは、現在の実装動作を判断する一次情報とする。承認済み仕様との矛盾はHuman Reviewに報告し、どちらを採用するかの判断を委ねる。
6. Query Data Specification系列の3文書だけで、検索意味論・Decision履歴・改訂候補を理解できるようにする。系列外の資料との照合や、系列外のDecision番号だけに依存する説明を避ける。
7. 系列外の関連資料は調査・検証に利用できる。正式Specificationに必要な規則は、該当文書に明記する。

## Test Design

テストの作成・変更・レビューとTimeout調査では、[テスト設計ガイドライン](docs/architecture/test-design-guidelines.md) を参照し、[test-design-review](.agents/skills/test-design-review/SKILL.md) の手順を適用する。検証成果物の扱いは [verification成果物のGit管理方針](docs/architecture/verification-evidence-management.md) に従う。

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan
at specs/020-regional-consent-management/plan.md
<!-- SPECKIT END -->
