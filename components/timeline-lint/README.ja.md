# 年表の矛盾チェック (`community/timeline-lint`)

公開前に実行する作者向けチェックです。世界設定の項目と年表の食い違いを見つけます。項目と年表の記録は別々に書くため、片方だけ直して忘れると、実際に遊ぶまで気づけないことがあります。このコンポーネントはデータを読んで報告を出すだけで、項目の書き換えも AI の呼び出しもしません。

チェックは四種類です：

| 種類 | 報告される条件 |
|---|---|
| `dead-alive` | 年表では死亡しているのに、項目に `dead: true` がなく、見出しにも本文にも「已故」「deceased」などの語がないため、生きているように読める。 |
| `era-clash` | 項目の本文が別の人物に触れているが、二人の記録の年が 80 年以上離れていて、同じ時代ではない。 |
| `ambiguous` | その名前の記録が複数の世界にあるのに、項目がどの世界かを示していない。 |
| `unknown-world` | 項目の `world` が年表に見つからない。名前が一致しないため、その項目はまったくチェックされていない。 |

![公開前に一度実行し、項目と年表の食い違いを先に見つけます](media/cover.webp)

*公開前に一度実行し、項目と年表の食い違いを先に見つけます*

## インストール

```sh
hearthroom component add community/timeline-lint --dir my-game
hearthroom media manifest my-game
```

ファイルは `assets/components/community/timeline-lint@<バージョン>/` に入ります。

## データ形式

- **項目**：`[{ name, text, world?, dead? }]`（見出し、本文、属する世界、故人かどうか）。`name` は記録の `who` の名前と完全に一致させてください。`dead` は 0/1 の欄です。`true`（または `1`）なら作者が故人だと把握しているとみなし、`dead-alive` は語の一覧を一切見ません。省略または `false` のときだけ語の一覧で判定します。故人にはこちらを優先して使ってください。
- **記録**：`{ home, worlds: [{ name, records }] }`。世界が一つなら `{ records }` で足り、その場合は項目に `world` があってもなくてもチェックします。
- 記録一件：`who`（名前の配列）、`text`、`when: { y }`（年）、任意の `died`（誰の死亡記録か）、任意の `raised`（誰が復活したか）。

## 例 1：Node で手元実行

`dist/index.mjs` は読み込んで使うライブラリで、`node dist/index.mjs` では何も出力されません。`my-game` に三つのファイルを置きます。

`entries.json`：

```json
[
  { "name": "Delmar", "text": "The dock foreman who hauls cargo on the south bank every day.", "world": "Northreach" },
  { "name": "Wren", "text": "A boat girl who grew up hearing stories about Aldous." }
]
```

`data.json`：

```json
{
  "home": "Northreach",
  "worlds": [
    { "name": "Northreach", "records": [
      { "who": ["Delmar"], "text": "Delmar died when the port sank", "when": { "y": 3 }, "died": ["Delmar"] },
      { "who": ["Wren"], "text": "Wren found the iron box in the boathouse", "when": { "y": 1 } },
      { "who": ["Aldous"], "text": "Aldous rebuilt the dock", "when": { "y": 90 } }
    ] },
    { "name": "Southmere", "records": [
      { "who": ["Wren"], "text": "The Wren of Southmere put to sea", "when": { "y": 5 } }
    ] }
  ]
}
```

`lint.mjs`（パスのバージョンは導入したものに置き換えてください）：

```js
import { readFileSync } from 'node:fs';
import { lint, report } from './assets/components/community/timeline-lint@1.0.0/dist/index.mjs';

const [entriesFile = 'entries.json', dataFile = 'data.json', lang = 'en'] = process.argv.slice(2);
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const result = lint(read(entriesFile), read(dataFile));

console.log(report(result, lang));
process.exitCode = result.problems.length ? 1 : 0;   // 矛盾があれば終了コード 1。公開手順の前段に使えます
```

実行：

```sh
node lint.mjs
```

出力：

```text
❌ Found 3 conflict(s) between entries and the timeline:
- Entry "Delmar" treats them as alive, but the timeline of Northreach has their death in year 3. Set dead: true on the entry, or fix its text / mark it with "the late" / "deceased".
- Entry "Wren" matches people in Northreach, Southmere. Add a world field, or lookups may pick the wrong one.
- Entry "Wren" mentions Aldous, but Wren's records are from 1 and Aldous's from 90. They share no era: do not write them as having met.
(checked 2 entries)
```

## 例 2：カード開発中に呼び出す

以下は `assets/game/main.mjs` の全文です。開発中に一度実行し、コンソールで報告を確認します。作者用の道具なので、プレイヤーに渡す前に外してください。

```js
export async function start({ use }) {
  const { lint, report } = await use('timeline-lint');

  // 自分の項目と記録に置き換える
  const ENTRIES = [{ name: 'Delmar', text: 'The dock foreman who hauls cargo every day.' }];
  const DATA = { records: [{ who: ['Delmar'], text: 'Delmar died when the port sank', when: { y: 3 }, died: ['Delmar'] }] };

  console.log(report(lint(ENTRIES, DATA), 'en'));
}
```

## API

- `lint(entries, data)` → `{ problems, checked }`。各問題は `kind` と `entry` を持ち、種類に応じて `world`、`year`、`who`、`a`、`b`、`worlds` が付きます。`checked` は項目数です。
- `report(result, lang?)` → 人が読む文章。
- `lang`：報告の言語。`zh-Hant`（既定）、`zh-Hans`、`en` の三つだけで、それ以外は `zh-Hant` になります。日本語カードには `en` をおすすめします。
- `textOf(lang)` → その言語の文型表。

`data` には必ずオブジェクトを渡してください（記録がなければ `{ records: [] }`）。

## FAQ

**年表にない人物はなぜ報告されないのですか？** 世界設定には年表に出ない人物（通行人、店主、背景の人物）が普通にたくさんいます。記録がないことは矛盾ではなく、全部挙げると本当の問題が埋もれます。

**本文に「死」とあるのに `dead-alive` が出るのはなぜ？** 中国語では「死」一文字を死亡の目印にしません。「死黨」（親友）や「死對頭」（宿敵）は生きている人の言葉だからです。「已故」「生前」「死於」「去世」など明確な語を使ってください。

**項目を確実に故人扱いにするには？** 項目に `dead: true` を付けてください。本文の言葉遣いに頼らない構造化された欄なので、こちらをおすすめします。付いていない項目だけが語の一覧で判定されます。

**英語ではどの語が認識されますか？** 次の語だけです：`deceased`、`the late`、`died`、`killed`、`passed away`、`posthumous`。**単語全体で一致し、大文字小文字を区別しません**。`The late` や `Deceased` は認識され、`skilled` は `killed` に、`studied` は `died` になりません。一覧にない表現（`fallen` や `perished` など）は認識されません。中国語の語は部分一致です。日本語の「故人」などは認識されないので、`dead: true` を使ってください。

**本文中の人名はどう照合しますか？** `era-clash` では、ラテン文字の名前は単語全体で一致したときだけ数え、大文字小文字は区別しません（`Anna` は `Ann` への言及になりません）。漢字やかなの名前は部分一致です。

**`unknown-world` が出たら？** 項目の `world` に誤字がないか確認してください。`worlds[].name` と完全に同じである必要があります。直すまで、その項目はチェックされていません。

**生き返る人物は？** 記録に `raised` を加えてください。最新の生死記録が復活なら報告されません。

**何年離れると別の時代ですか？** 80 年です。各人の最も古い記録年から最も新しい記録年までを期間とし、二つの期間の間が 80 年以上のとき報告します。年のない記録はこのチェックに使いません。

## テスト

```
node test/timeline-lint.test.mjs
```
