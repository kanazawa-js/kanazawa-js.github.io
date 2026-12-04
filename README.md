# Kanazawa.js community page

Kanazawa.js のコミュニティページ（https://kanazawa-js.github.io/）のリポジトリです。

![Kanazawa.js](./public/banner.png)

## 技術スタック

- [Astro](https://astro.build/)（静的サイト）
- GitHub Pages（GitHub Actions でデプロイ）
- GitHub Actions（connpass の取得、Discord への告知・リマインド、準備 Issue の作成）

## 開発方法

Node.js 22.23.4 以上が必要です（CI は `.node-version` の版を使います）。

```bash
npm install
npm run dev     # http://localhost:4321/ で表示を確認
npm test        # 日付計算やメッセージ組み立てのテスト
npm run build   # dist/ に出力
```

## ページを編集する

| 編集したいもの | 場所 |
|---|---|
| コミュニティ概要・行動規範 | `src/content/pages/<slug>.md`（`/<slug>/` に公開） |
| イベントレポート | `src/content/posts/<フォルダ>/index.md`（画像は同じフォルダに置き、`./img01.jpg` で参照） |
| イベント情報 | `data/events.json`（通常は自動で更新される）。参加費は connpass API にないため、該当イベントに `"fee": "無料"` のように手で書く（自動更新でも消えない） |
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

`master` に push すると `.github/workflows/deploy.yml` が GitHub Pages にデプロイします。

## イベントの告知と準備の自動化

`.github/workflows/events.yml` が毎朝9時（日本時間）に動き、次を行います。

1. connpass API v2 から Kanazawa.js（`kanazawajs`）のイベントを取得し、`data/events.json` を更新する
2. まだ告知していない開催予定のイベントを、Discord の #お知らせ に投稿する（文面：`.github/discord/announce.md`）
3. そのイベントの準備 Issue を `.github/ISSUE_TEMPLATE/meetup-prep.md` から作る（ラベル `meetup-prep`）
4. 開催日の21・14・7・2・1日前と当日に、準備 Issue の未完了項目と申込数を Discord の #通知 に投稿する
5. `data/` の変更をコミットし、サイトを再デプロイする

告知・Issue 作成・リマインドの済み記録は `data/automation-state.json` に残り、同じ内容を二度投稿しません。
connpass API キーがない間は、`data/events.json` を手で編集して `master` に push すれば、2 以降が同じように動きます。

Actions の「Events」を手動実行するときは、モードを選べます。

| モード | 動作 |
|---|---|
| `normal` | 本番の Webhook に投稿し、Issue を作り、記録を保存する |
| `test` | 直近のイベント1件の告知とリマインドを、テスト用チャンネルに投稿する。Issue は作らず、記録も保存しない |
| `dry-run` | 何も投稿せず、投稿内容をログに表示する |

### 必要な設定（Settings → Secrets and variables → Actions）

| 種類 | 名前 | 内容 |
|---|---|---|
| Secret | `CONNPASS_API_KEY` | connpass API v2 のキー |
| Secret | `DISCORD_WEBHOOK_ANNOUNCE` | #お知らせ の Webhook URL |
| Secret | `DISCORD_WEBHOOK_NOTIFY` | #通知 の Webhook URL |
| Secret | `DISCORD_WEBHOOK_TEST` | テスト用チャンネルの Webhook URL |
| Variable | `GA4_MEASUREMENT_ID` | Google Analytics 4 の測定ID（`G-` で始まる） |

未設定の項目がある場合、その処理は省略され、ログに内容だけが表示されます。

## 依存パッケージの更新

Dependabot が毎週、更新の PR を作ります。patch / minor の更新はテストとビルドが通れば自動でマージされます（`.github/workflows/dependabot-auto-merge.yml`）。major の更新は内容を確認してからマージしてください。

## 素材

- ロゴ、雪吊り・徽軫灯籠のイラスト（`public/banner.png`、`src/assets/brand/yukitsuri.svg`、`src/assets/brand/kotoji-toro.svg`）は Kanazawa.js 運営が作成したものです。
- 鼓門のピクトグラム（`src/assets/brand/tsuzumimon.svg`）は [EXPERIENCE JAPAN PICTOGRAMS](https://experience-japan.info/)（株式会社日本デザインセンター）の素材です。[利用規約](https://experience-japan.info/terms/)により、形は変えずに色だけ変えて使っています。

## ライセンス

MIT（上記の素材を除く）
