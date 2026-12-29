# Kanazawa.js community page

Kanazawa.js のコミュニティページ（https://kanazawa-js.github.io/）のリポジトリです。

![Kanazawa.js](./public/banner.png)

## 技術スタック

- [Astro](https://astro.build/)（静的サイト）
- GitHub Pages（`gh-pages` ブランチから配信）
- GitHub Actions（connpass の取得、Discord への告知・リマインド、準備 Issue の作成）

## 開発方法

Node.js 22.23.4 以上が必要です（CI は `.node-version` の版を使います）。

```bash
npm install
npm run dev     # http://localhost:4321/ で表示を確認
npm test        # 日付計算やメッセージ組み立てのテスト
npm run build   # dist/ に出力
npm run test:e2e  # dist/ を配信し、ブラウザで操作して確かめる（初回は npx playwright install chromium が必要）
```

## ページを編集する

| 編集したいもの | 場所 |
|---|---|
| コミュニティ概要・行動規範 | `src/content/pages/<slug>.md`（`/<slug>/` に公開） |
| イベントレポート | `src/content/posts/<フォルダ>/index.md`（画像は同じフォルダに置き、`./img01.jpg` で参照） |
| イベント情報 | `data/events.json`（通常は自動で更新される）。参加費は connpass API にないため、connpass の説明文に「参加費：無料」の行を書くと読み取ってサイトと Discord の告知に載せる。説明文と違う値を出したいときは、該当イベントに `"fee": "無料"` を手で書く（こちらが優先され、自動更新でも消えない）。定員も、上限のない参加枠があると API の `limit` が空になるため、説明文の「定員：15人」のような行から補う（API の値や手で書いた `"limit"` を優先する） |
| ヘッダーのリンク・Discord の招待リンク | `src/consts.ts` |

イベントレポートの先頭には、次の項目を書きます。`slug` がそのまま URL（`/meetup-17/`）になります。

```md
---
title: kzjs#17 みんなで「type-challenges」モブプロしました。
slug: meetup-17
date: 2022-01-29
---
```

## URL 設計

- `/` トップページ（開催予定のイベント・最近のレポート・過去のイベント）
- `/about/` コミュニティ概要
- `/code-of-conduct/` 行動規範
- `/blog/` イベントレポート一覧
- `/<slug>/` イベントレポート
- `/rss.xml`、`/sitemap.xml`

## デプロイ

`master` に push すると、`.github/workflows/deploy.yml` がビルドした結果を `gh-pages` ブランチに置き、GitHub Pages で公開します（Settings → Pages の Source は「Deploy from a branch」の `gh-pages`）。

## PR のプレビュー

同じリポジトリのブランチから PR を作ると、`.github/workflows/pr-preview.yml` が PR の内容をビルドし、`https://kanazawa-js.github.io/pr-preview/pr-<PR番号>/` に公開します。URL は PR にコメントされ、push のたびに更新されます。PR を閉じるとプレビューは消えます。

- フォークと Dependabot の PR では作りません（`gh-pages` に書き込む権限がないため）。
- プレビューは検索エンジンに載らないよう `noindex` を付け、GA4 の計測もしません。
- サイト内のリンクや画像のパスは、`src/lib/paths.ts` の `withBase()` を通して書きます（プレビューでは先頭に `/pr-preview/pr-<PR番号>` が付くため）。Markdown の本文では `../blog/` のように相対パスで書きます。

## 見た目の比較（VRT）と E2E

`.github/workflows/site-check.yml` が PR ごとに、サイトの見た目と操作が壊れていないかを確かめます。依存パッケージの更新で表示が変わっていないかを見るのが主な目的です。

| 検査 | 確かめる内容 | 失敗にする条件 |
|---|---|---|
| 見た目の比較（`tests/vrt/`） | トップ（`/`）・概要（`/about/`）・記事（`/meetup-17/`）・404 を、PC（幅1280px）とスマホ（幅390px）、ライト表示とダーク表示で撮り、`master` と比べる（16画面） | 差分の画素がページ全体の 0.01% 以上 |
| E2E（`tests/e2e/`） | ナビゲーション、表示の切り替え、記事と画像、404、先頭へ戻るボタン、本文へ移動、RSS・サイトマップ、サイト内のリンク切れなど | 1件でも失敗する |

- 基準の画像はリポジトリに置きません。同じジョブで `master` と「PR を `master` に取り込んだ状態」の両方をビルドし、同じブラウザで撮って比べます。基準画像を更新する手間がなく、実行環境の違いによる誤差も出ません。
- 撮るときは、ページの時計を止め（トップの「あと○日」が変わらないように）、動きを減らす設定（`prefers-reduced-motion: reduce`）にします。
- 画素ごとの色の差は [pixelmatch](https://github.com/mapbox/pixelmatch) の既定（`threshold: 0.1`）で判定し、目に見えない程度の色の違いは数えません。文言を1か所変えると約0.1〜0.3%、リンクの色を変えると約0.02〜0.25%の差分になります。
- 差分か失敗があると、どのページ・幅・表示で、どれだけ差があるかを PR にコメントします。差分画像（`master`・PR・差分の PNG）と HTML レポートは、実行結果の成果物 `site-check` からダウンロードできます。
- 見た目を意図して変える PR では、見た目の比較が失敗します。コメントと差分画像を見て、意図どおりの変化かを確かめてからマージしてください。

手元で見た目を比べるときは、基準にするビルドを別のディレクトリに用意し、`VRT_BASE_DIST` で指定します。

```bash
git worktree add ../kzjs-master master
(cd ../kzjs-master && npm ci && npm run build)
npm run build
VRT_BASE_DIST=../kzjs-master/dist npm run test:vrt
npx playwright show-report  # 結果と差分画像を見る
```

しきい値は環境変数 `VRT_MAX_DIFF_RATIO`（既定 `0.0001` = 0.01%）と `VRT_PIXEL_THRESHOLD`（既定 `0.1`）で変えられます。

## セキュリティチェック

`.github/workflows/security.yml` が、PR・`master` への push・毎朝9時半（日本時間）に次を検査します。結果は Security タブ（Code scanning）に集まり、PR では該当する行に注釈が出ます。

| ツール | 検査する内容 | 失敗にする条件 |
|---|---|---|
| [Semgrep](https://semgrep.dev/) | JavaScript・TypeScript の危険な書き方（OWASP Top 10 のルールを含む）、GitHub Actions の設定ミス | 指摘が1件でもある |
| [Trivy](https://trivy.dev/) | 依存パッケージの既知の脆弱性、設定ミス、ファイル中の秘密情報 | 修正版がある HIGH・CRITICAL の脆弱性 |
| [Gitleaks](https://gitleaks.io/) | Git の全履歴に混ざった秘密情報（値はログに出さない） | 1件でも見つかる |

ワークフローで使う Action はコミットの SHA で固定し、ツールはチェックサムやイメージのダイジェストで改ざんがないことを確かめてから使います。Dependabot がこれらの更新 PR も作ります。

## イベントの告知と準備の自動化

`.github/workflows/events.yml` が毎朝9時（日本時間）に動き、次を行います。

1. connpass API v2 から Kanazawa.js（`kanazawajs`）のイベントを取得し、`data/events.json` を更新する
2. まだ告知していない開催予定のイベントを、Discord の #お知らせ に投稿する（文面：`.github/discord/announce.md`）
3. そのイベントの準備 Issue を `.github/ISSUE_TEMPLATE/meetup-prep.md` から作る（ラベル `meetup-prep`）
4. 開催日の21・14・7・2・1日前と当日に、準備 Issue の未完了項目と申込数を Discord の #通知 に投稿する
5. 開催前のイベント（受付開始前を含む）があれば、申込状況（参加者数・補欠数と前日比）と準備 Issue の未完了項目を Discord の #通知 に投稿する（1 で取得した値を使い、connpass API は呼ばない）
6. `data/` の変更をコミットし、サイトを再デプロイする
7. 設定があれば、#通知 の投稿を受け取る外部のワークフロー（運営メンバー個人の Discord→Slack 転送など）を起動する

告知・Issue 作成・リマインドの済み記録は `data/automation-state.json` に残り、同じ内容を二度投稿しません。
申込状況は1日（日本時間）1回まで投稿します。定期実行が遅れた日は、Actions の「Events」を `normal` で手動実行すれば投稿されます。前日比のための前日の値は Actions のキャッシュに残します（コミットしません）。connpass API で取れるのはイベント全体の参加者数と補欠数だけなので、参加枠ごとの内訳や参加者の名前は載せられません。
connpass でイベントを公開すると、翌朝9時にサイトへの掲載から準備 Issue の作成までが進みます。すぐに反映したいときは、Actions の「Events」を `normal` で手動実行してください。

connpass API はフリープランを使っています。12秒に1回、1日100回までで、拒否されたリクエストも回数に数えられます。そのため、取得は1日1回（1〜2リクエスト）にとどめ、エラーになっても再試行しません。いずれかの手順が失敗した日は、#通知 にログの URL が投稿されます。API キーが無効（401）のときは、キーを再発行して Secret を更新してください。

API が使えないときは、`data/events.json` を手で編集して `master` に push すれば、2 以降が同じように動きます。

自動化の処理（`scripts/` や `data/` など）を変える PR では、`.github/workflows/events-check.yml` が connpass から実際に取得し、告知・リマインド・申込状況の内容をログに表示します。投稿や Issue の作成はしません。

Actions の「Events」を手動実行するときは、モードを選べます。

| モード | 動作 |
|---|---|
| `normal` | 本番の Webhook に投稿し、Issue を作り、記録を保存する |
| `test` | 直近のイベント1件の告知とリマインド、申込状況を、テスト用チャンネルに投稿する。Issue は作らず、記録も保存しない |
| `dry-run` | 何も投稿せず、投稿内容をログに表示する |

### 必要な設定（Settings → Secrets and variables → Actions）

| 種類 | 名前 | 内容 |
|---|---|---|
| Secret | `CONNPASS_API_KEY` | connpass API v2 のキー |
| Secret | `DISCORD_WEBHOOK_ANNOUNCE` | #お知らせ の Webhook URL |
| Secret | `DISCORD_WEBHOOK_NOTIFY` | #通知 の Webhook URL |
| Secret | `DISCORD_WEBHOOK_TEST` | テスト用チャンネルの Webhook URL |
| Variable | `GA4_MEASUREMENT_ID` | Google Analytics 4 の測定ID（`G-` で始まる） |
| Secret | `NOTIFY_DISPATCH_TOKEN` | （任意）外部の転送ワークフローを起動するトークン。対象リポジトリだけに絞った fine-grained token で、権限は Actions の Read and write のみ |
| Variable | `NOTIFY_DISPATCH_REPO` | （任意）起動するワークフローのリポジトリ（例：`yu-kgr/kzjs-discord-slack-notify`） |
| Variable | `NOTIFY_DISPATCH_WORKFLOW` | （任意）起動するワークフローのファイル名。省略時は `notify.yml` |

未設定の項目がある場合、その処理は省略され、ログに内容だけが表示されます。

## 依存パッケージの更新

Dependabot が毎週、更新の PR を作ります。公開されてから7日たった版だけを対象にします（乗っ取られたパッケージが公開直後に配られる事故に備えるため。セキュリティ更新は待たずに届きます）。patch / minor の更新は、テスト・ビルド・E2E・見た目の比較が通れば自動でマージされます（`.github/workflows/dependabot-auto-merge.yml`）。major の更新は内容を確認してからマージしてください。

## 行動規範の報告フォーム

行動規範ページの「報告」から、Google フォームで運営に知らせてもらいます。フォーム（https://forms.gle/178sKVdrtFbijQ7o7）は運営の Google アカウントで管理し、共同編集者に Google グループ `kzjs@googlegroups.com` を加えています。グループに入っている運営メンバーは、自分の Google アカウントで回答を見られます。

回答が届くと、次の2つで運営に知らせます。

- メール：フォームの「回答」タブ →「新しい回答についてのメール通知を受け取る」を、運営メンバーそれぞれがオンにする
- Discord の #通知：`tools/report-form/notify-discord.gs` が「届いたこと」と回答画面の URL だけを投稿する。報告の内容は載せない

Discord への通知は、次の手順で設定します。

1. フォームの編集画面で「︙」→「スクリプト エディタ」を開き、`tools/report-form/notify-discord.gs` の中身を貼り付けて保存する
2. 「プロジェクトの設定」→「スクリプト プロパティ」に、`DISCORD_WEBHOOK_URL` として #通知 の Webhook URL を登録する
3. 「トリガー」→「トリガーを追加」で、関数 `onFormSubmit`、イベントのソース「フォームから」、イベントの種類「フォーム送信時」を選んで保存する（初回は権限の許可を求められる）
4. フォームを1回送信し、#通知 に投稿されることを確かめる（試験の回答は回答画面から削除する）

## 素材

- ロゴ、雪吊り・徽軫灯籠のイラスト（`public/banner.png`、`src/assets/brand/yukitsuri.svg`、`src/assets/brand/kotoji-toro.svg`）は Kanazawa.js 運営が作成したものです。
- 鼓門のピクトグラム（`src/assets/brand/tsuzumimon.svg`）は [EXPERIENCE JAPAN PICTOGRAMS](https://experience-japan.info/)（株式会社日本デザインセンター）の素材です。[利用規約](https://experience-japan.info/terms/)により、形は変えずに色だけ変えて使っています。

## ライセンス

MIT（上記の素材を除く）
