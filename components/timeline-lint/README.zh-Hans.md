# 时间线矛盾检查（`community/timeline-lint`）

上架前跑一次的作者端检查：找出世界书词条跟时间线对不上的地方。词条和时间线记录是分开写的，改了一边忘了另一边，往往要实际游玩才撞到，这个组件让你先抓出来。它只读数据、打印报告，不会改你的词条，也不会调用 AI。

检查四类：

| 类别 | 什么情况会报 |
|---|---|
| `dead-alive` | 时间线写这个人死了，词条却没标 `dead: true`，标题和正文也没有“已故”“生前”这类字，等于把他写成还活着。 |
| `era-clash` | 词条正文提到另一个人，两人的记录年份差了 80 年以上，根本不同时代。 |
| `ambiguous` | 这个名字在不止一个世界有记录，词条却没标是哪个世界的。 |
| `unknown-world` | 词条标的 `world` 在时间线里找不到，名字对不上，这条词条完全没被检查。 |

![上架前跑一次，词条跟时间线打架的地方先抓出来](media/cover.webp)

*上架前跑一次，词条跟时间线打架的地方先抓出来*

## 安装

```sh
hearthroom component add community/timeline-lint --dir my-game
hearthroom media manifest my-game
```

文件会放在 `assets/components/community/timeline-lint@<版本>/`。

## 数据格式

- **词条**：`[{ name, text, world?, dead? }]`，分别是标题、正文、属于哪个世界、是否已故。`name` 要跟记录 `who` 里的名字完全一样。`dead` 是 0/1 字段：标 `true`（或 `1`）代表你知道他已故，`dead-alive` 就完全不看词表；不写或 `false` 才退回用词表比对。已故人物建议优先用它。
- **记录**：`{ home, worlds: [{ name, records }] }`。只有一个世界时可以简写成 `{ records }`，这时词条有没有标 `world` 都照查。
- 每条记录：`who`（名字数组）、`text`、`when: { y }`（年份）、`died`（这条是谁的死讯，可省略）、`raised`（这条是谁复活，可省略）。

## 示例一：用 Node 在本机跑

`dist/index.mjs` 是给程序导入的函数库，直接 `node dist/index.mjs` 不会有任何输出。在 `my-game` 文件夹放三个文件。

`entries.json`（词条）：

```json
[
  { "name": "周大海", "text": "码头工头，每天在南岸扛货。", "world": "北境" },
  { "name": "晴川", "text": "船家女，小时候听过阿远的故事。" }
]
```

`data.json`（时间线记录）：

```json
{
  "home": "北境",
  "worlds": [
    { "name": "北境", "records": [
      { "who": ["周大海"], "text": "周大海死于沉港", "when": { "y": 3 }, "died": ["周大海"] },
      { "who": ["晴川"], "text": "晴川在船屋找到铁盒", "when": { "y": 1 } },
      { "who": ["阿远"], "text": "阿远重建码头", "when": { "y": 90 } }
    ] },
    { "name": "南洲", "records": [
      { "who": ["晴川"], "text": "南洲的晴川出海", "when": { "y": 5 } }
    ] }
  ]
}
```

`lint.mjs`（路径里的版本号换成你装到的版本）：

```js
import { readFileSync } from 'node:fs';
import { lint, report } from './assets/components/community/timeline-lint@1.0.0/dist/index.mjs';

const [entriesFile = 'entries.json', dataFile = 'data.json', lang = 'zh-Hans'] = process.argv.slice(2);
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const result = lint(read(entriesFile), read(dataFile));

console.log(report(result, lang));
process.exitCode = result.problems.length ? 1 : 0;   // 有矛盾时返回 1，方便接在发布流程前
```

运行：

```sh
node lint.mjs
```

输出：

```text
❌ 找到 3 处词条跟时间线打架：
- 词条“周大海”把他写成还活着，时间线〈北境〉第 3 年已经有他的死讯。标 dead: true，或改词条、加“生前”“已故”这类字。
- 词条“晴川”这个名字在 〈北境〉、〈南洲〉 都有纪录，词条没标是哪个世界的：加 world 字段，不然查阅会选错人。
- 词条“晴川”提到阿远，但晴川的纪录在 1 年、阿远的在 90 年，两人差了一个时代：别把他们写成见过面。
（共查了 2 条词条）
```

## 示例二：在卡片开发阶段调用

下面是 `assets/game/main.mjs` 的完整内容，开发时跑一次，报告会打印在控制台。它是作者工具，确认完就拿掉，不要留给玩家。

```js
export async function start({ use }) {
  const { lint, report } = await use('timeline-lint');

  // 换成你自己的词条与记录
  const ENTRIES = [{ name: '周大海', text: '码头工头，每天在南岸扛货。' }];
  const DATA = { records: [{ who: ['周大海'], text: '周大海死于沉港', when: { y: 3 }, died: ['周大海'] }] };

  console.log(report(lint(ENTRIES, DATA), 'zh-Hans'));
}
```

## API

- `lint(entries, data)` → `{ problems, checked }`。`problems` 每一项有 `kind`、`entry`，另按类别带 `world`、`year`、`who`、`a`、`b`、`worlds`；`checked` 是词条数。
- `report(result, lang?)` → 给人看的文字。
- `lang`：报告的语言，`zh-Hant`（默认）、`zh-Hans`、`en`。其他值一律用 `zh-Hant`。
- `textOf(lang)` → 该语言的句式表。

`data` 一定要传对象（没有记录就传 `{ records: [] }`）。

## 常见问题

**词条里的人在时间线查不到，为什么不报？** 世界书本来就会有很多时间线没写到的人（路人、店家、背景角色）。查无记录不代表矛盾，全报出来反而盖掉真正的问题。

**正文写了“死”，为什么还是报 `dead-alive`？** 单独一个“死”字不算已故标记，因为“死党”“死对头”这类词讲的是活人。要用“已故”“生前”“死于”“去世”“阵亡”这类明确的词。

**怎么让词条明确算作已故？** 在词条加 `dead: true`。这是结构化字段，不用靠正文用字，建议优先用。没标的旧词条才看词表。

**英文词条呢？** 认得的英文词只有这几个：`deceased`、`the late`、`died`、`killed`、`passed away`、`posthumous`。比对是**整个词、不分大小写**：`The late`、`Deceased` 认得，`skilled` 不算 `killed`，`studied` 不算 `died`。清单以外的写法（例如 `fallen`、`perished`）不认得。中文词按子字符串比对。

**提到的人名怎么比对？** `era-clash` 扫正文时，拉丁字母的名字要整个词才算、不分大小写（提到 `Anna` 不算提到 `Ann`）；中文名按子字符串比对。

**出现 `unknown-world` 怎么办？** 检查词条的 `world` 有没有打错字，要跟 `worlds[].name` 一模一样。修好之前，这条词条没有被检查过。

**死了又复活的角色？** 在记录里加 `raised`。时间最晚的生死记录是复活，就不报。

**差几年才算不同时代？** 80 年。取两人各自最早到最晚的记录年份，两段之间相差 80 年以上才报。没有年份的记录不参与这一类。

## 测试

```
node test/timeline-lint.test.mjs
```
