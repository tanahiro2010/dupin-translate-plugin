# Translate

Gemini APIを使ってテキストを翻訳するDupin拡張です。
自分のGemini APIキーを設定して使います。

## 使い方

- `tl hello` — Enterで日本語に翻訳
- `tl こんにちは` — Enterで英語に翻訳
- `tl out:kr 안녕하세요` — Enterで韓国語に翻訳（`out:ko`も使用できます）
- `tl out:fr こんにちは` — 言語コードで翻訳先を指定
- `tl _setting` — APIキーと既定の言語を設定

既定値は日本語（`ja`）と英語（`en`）です。
入力がデフォルト言語なら、デフォルト翻訳先へ訳します。
それ以外の言語なら、デフォルト言語へ訳します。
翻訳結果を表示した後、**翻訳をコピー**を選べます。

## APIキーとプライバシー

`tl _setting`からGoogle AI StudioのGemini APIキーを登録します。
キーはDupinの拡張専用Storageに保存され、Dupinが暗号化します。
同期は使いません。
キーは翻訳アクションを実行したときだけGoogleへ送られます。
翻訳文は拡張に保存しません。

DupinのフォームAPIにパスワード用のマスク入力がないため、
キーは入力中に通常のテキストとして表示されます。
設定画面からキーを変更・削除できます。

## 開発

TypeScriptを`tsc`でJavaScriptに変換します。
Dupinはビルドを実行せず`dupin.main`のファイルを読み込みます。
そのため、`dist/`の生成物もリポジトリに含めます。

```sh
npm install
npm run build
npm run check
npm test
dupin ext check .
dupin ext test .
```

`src/index.ts`がentrypointです。
`v*`タグをpushするとGitHub Actionsがビルド・テストし、
インストール用アーカイブをGitHub Releaseへ添付します。
タグのバージョンは`package.json`と一致させてください。

## ソース構成

- `src/index.ts` — Dupin APIを読み込み、拡張を起動
- `src/extension.ts` — 検索、アクション、画面を接続
- `src/query.ts` — クエリと`out:`指定を解析
- `src/settings.ts` — APIキーと言語設定の保存、設定フォーム
- `src/gemini.ts` — Gemini API通信と応答・エラー処理
- `dist/` — `tsc`が生成するDupin実行用JavaScript
