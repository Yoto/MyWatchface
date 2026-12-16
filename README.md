# Stencil JP — Pebble Time 2 ウォッチフェイス

初代 Pebble 向けに作成したオリジナル文字盤を、Pebble Time 2 (emery / 200×228px カラー) 向けに作り直したウォッチフェイスです。

## 画面構成

```
┌────────────────────┐
│ JUL     3      FRI │  月 / 日 / 曜日
│                    │
│       2056         │  時刻 (HHMM・コロンなし)
│                    │
│ R8            2026 │  和暦 / 西暦
└────────────────────┘
```

- 文字は **Big Shoulders Stencil Display Black** (時刻 86px、和暦・西暦 44px、月日・曜日 38px) で描画します。
- 時刻と西暦は各桁を独立した固定幅のセルに中央揃えし、数字による位置ずれを防ぎます。
- 和暦は令和・平成・昭和・大正に対応し、自動計算されます (例: 2026年 → `R8`)。
- 時刻は Pebble 本体の 12/24 時間設定に追従します。
- 天気表示は現在オフにしています(以前の実装は git 履歴の `src/pkjs/index.js` と AppMessage まわりを参照)。

## ビルドとインストール

[Pebble SDK](https://developer.rebble.io/developer.pebble.com/sdk/index.html)(Rebble 版)が必要です。

```sh
# ビルド
pebble build

# エミュレータで実行 (Pebble Time 2 = emery)
pebble install --emulator emery

# 実機へインストール (Pebble アプリの Developer Connection を有効にする)
pebble install --phone <スマートフォンのIPアドレス>
```

## ファイル構成

| パス | 内容 |
| --- | --- |
| `src/c/main.c` | 文字盤本体 (レイアウト・和暦計算) |
| `resources/fonts/BigShouldersStencilDisplay-Black.ttf` | 文字用フォント (ビルド時に数字・英大文字のみに絞って収録) |
| `package.json` | プロジェクト定義 (対象プラットフォーム: emery、フォントリソース) |
| `wscript` | ビルドスクリプト |

フォントは [Big Shoulders Project](https://github.com/xotypeco/big_shoulders) の静的 TTF (Display Black) を改変せずに収録しています。SIL Open Font License 1.1 の著作権表示とライセンス全文は `resources/fonts/OFL-BigShoulders.txt` を参照してください。

### 表示確認

エミュレータまたは実機で `00:00`、`11:11`、`23:59`、`04:44`、および `MAY` / `WED` など幅の広い日付を確認してください。各桁の位置、文字の欠け、上下左右の安全マージンを確認します。
