# 隨機世界書

場景掛一個「可能遇到誰」的池子，劇情跑到就抽；抽中誰，才把誰的世界書條目叫出來。

世界書靠關鍵字載入。作者想做「逛夜市隨機遇到某人」，傳統做法是把人名當關鍵字——但這樣得玩家先提到才出現，而且懂技術的玩家把名字逐一打一輪，就能把沒遇過的條目全部釣出來看光。這個組件把池子條目的鑰匙換成這張卡自己的亂碼：誰出現由權重和你卡裡的狀態決定，抽中那一刻才把碼附在訊息上。名字不再是鑰匙，釣魚就落空。

**什麼時候用**：隨機遭遇（夜市會遇到誰）、隨機事件（這個房間是寶箱還是怪）、劇情分岔（暴雨夜誰走進書店）。出場固定、不怕玩家先知道的卡，不需要它。

![夜市池子抽中阿滿，世界書只載入她那條；玩家打遍名字一條都釣不出來](media/cover.webp)

*夜市池子抽中阿滿，世界書只載入她那條；玩家打遍名字一條都釣不出來*

## 安裝

```sh
hearthroom component add community/random-lorebook --dir my-game
hearthroom media manifest my-game
```

還沒有 `hearthroom` 指令的話，見[安裝說明](https://cli.hearthroom.club/zh-Hant/)。這個組件不需要其他組件，也不呼叫 AI。

## 最小範例

**1. 在卡片資料夾新增 `pool-setup.mjs`**，把中間那段換成你的池子，然後執行 `node pool-setup.mjs`。它會改寫 `lorebook.json`（把池子條目換成亂碼鑰匙），並產生 `assets/game/pools.mjs`（含這張卡的鹽，之後碼才對得上）。先備份 `lorebook.json`。改了池子或條目，再執行一次就好。

```js
import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const dir = './assets/components/community/';
const { readdirSync } = await import('node:fs');
const version = readdirSync(dir).filter((name) => name.startsWith('random-lorebook@')).at(-1);
const { create, bind } = await import(`${dir}${version}/dist/index.mjs`);

// 只有這一段要改
const salt = '換成一串自己的亂數，之後不要再改';   // 例如 randomBytes(8).toString('hex')
const pools = [
  { name: '夜市', mode: 'redraw', items: [
    { entry: '阿滿', base: 40, mods: [{ when: { stat: '好感.阿滿', gte: 50 }, add: 20 }] },
    { entry: '老錨', base: 25, mods: [{ when: { prog: { 主線: { act: 3 } } }, mul: 0 }] },
    { entry: null, base: 35 }] },                                  // entry: null＝什麼都沒遇到
  { name: '暴雨夜書店', mode: 'lock', line: '主線', items: [
    { entry: '常客', base: 60 }, { entry: '陌生人', base: 30 }, { entry: null, base: 10 }] }];

const P = create({ salt, pools });
const book = JSON.parse(readFileSync('lorebook.json', 'utf8'));
const { lorebook, done, bad, missing } = bind(book, P);
writeFileSync('lorebook.json', JSON.stringify(lorebook, null, 2));
writeFileSync('assets/game/pools.mjs', `export default ${JSON.stringify({ salt, pools }, null, 2)};\n`);
console.log(`改了 ${done.length} 條。常駐藏不住（要自己改）：`, bad, '池子有名字但世界書沒條目：', missing);
```

**2. 由你的程式抽籤並送出玩家的話。** 進場景時 `draw` 一次，`lock` 池的碼用 `attach` 持續帶著。下面是 `assets/game/main.mjs` 的完整內容；啟動要用的 `rules.json` 和 `welcome.md`，寫法見[回合階段與冷卻](../game-fsm/README.zh-Hant.md)的最小範例。

```js
export async function start({ sdk, url, use }) {
  const { create, draw, attach } = await use('random-lorebook');
  const { default: def } = await import(url('game/pools.mjs'));
  const P = create(def);
  let S = {};                 // 抽過什麼、保底計數；存進你卡片的狀態，倒回要跟著回去
  let turn = 0;
  const prog = { 主線: { act: 1 } };   // 接你自己的劇情進度

  sdk.stage.open('full');
  const root = sdk.stage.el();
  root.innerHTML = '<p><button style="min-height:44px">逛夜市</button></p><pre style="white-space:pre-wrap"></pre>';
  const [go, shown] = root.querySelectorAll('button, pre');

  go.onclick = async () => {
    go.disabled = true;
    turn += 1;
    const r = draw(P, S, { pool: '夜市', prog, turn, seed: `night-${turn}` });
    S = r.S;
    const said = attach(P, S, { said: '我在夜市裡逛著', prog }) + (r.code ? `\n${r.code}` : '');
    try {
      await sdk.message.send(said);
      shown.textContent = r.hit ? `遇到了：${r.hit}` : '這一趟沒遇到誰';
    } catch (error) {
      shown.textContent = `沒有送出：${error.message}`;
    } finally {
      go.disabled = false;
    }
  };
}
```

**3. 更新素材清單，打開預覽。** 本機預覽不花積分；正式送出跟平常的訊息一樣計費，附的碼只有十幾個字。

```sh
hearthroom media manifest my-game
hearthroom game preview my-game --serve
```

**會看到什麼**：按「逛夜市」，大約四成遇到阿滿、兩成五遇到老錨、三成五空手。抽中誰，AI 就拿到誰的條目演偶遇；空手就是普通的一晚。玩家自己在輸入框打「阿滿」「老錨」，條目不會載入——鑰匙已經不是名字了。

聊天畫面會顯示玩家訊息的卡，在 `rules.json` 的 `rules` 加這一條，玩家就看不到碼，AI 送出的內容也不受影響：

```json
{"name":"Hide encounter codes","find":"/\\n?〔遇·[a-z0-9]+〕/g","replace":"","enabled":true}
```

## 三種池子

| mode | 用在 | 抽中之後 |
|---|---|---|
| `redraw` | 隨機遭遇 | 每次呼叫 `draw` 重抽；空手會累計保底 |
| `once` | 隨機事件 | 抽一次就定了（空房也定），之後 `draw` 永遠回同一個結果 |
| `lock` | 劇情分岔 | 鎖到 `line` 那條線的 `act` 改變為止；同一章裡 `attach` 會一直帶著碼。不鎖的話下一句又抽到別的分支，AI 會前後矛盾 |

## 權重怎麼算

每一項的實際權重＝`base`＋各條 `mods` 的修正（照順序先乘後加），最低 0；0 就是這次抽不到。修正是資料，不是程式碼，所以可以檢查、可以列表給作者看。

```js
{ entry: '阿滿', base: 40, mods: [
  { when: { stat: '好感.阿滿', gte: 50 }, add: 20 },   // 相處得好，她開始主動找你
  { when: { turn: { gte: 30 } }, add: 10 },            // 玩得夠久
  { when: { prog: { 主線: { act: 3 } } }, mul: 0 }      // 第三章後她離開鎮上
]}
```

`when` 看三種東西：`stat`（你卡裡的數值，路徑用點連，配 `gte`／`lte`／`eq`）、`prog`（劇情進度，寫到的線 `act` 達到就算）、`turn`（回合數）。保底另外寫在池子上：`pity: { after: 3, add: 100, to: ['稀客'] }`＝連空 3 次之後，每多空一次「稀客」加 100，直到抽中歸零。

## 防拆的原理

`bind` 把池子條目改成：鑰匙只剩一個亂碼（鹽＋名字的雜湊，每張卡都不同）、語意召回關掉、掃描深度 1。所以——

- **玩家打名字**：鑰匙不是名字，不載入。
- **玩家換句話問**（「夜市賣麵的老闆娘是誰」）：語意召回已關，不載入。平台實測過：不關的條目真的會被這種問句拉出來。
- **玩家看到碼、下次自己打**：只會再載入他已經遇過的那一條。沒遇過的條目，他連碼都沒看過。

## API

| 函式 | 說明 |
|---|---|
| `create({ salt, pools })` | 建立一次，重複使用。`salt` 決定每張卡的碼；要存起來，setup 和遊戲中要用同一個。 |
| `draw(P, S, { pool, stat, prog, turn, seed })` | 抽一次。回 `{ hit, code, S, held }`：`hit` 抽中誰（`null`＝空手）、`code` 要附的碼、`S` 新的狀態（存回你的卡）、`held`＝沒重抽，是鎖住的舊結果。`seed` 給了就同種子同結果。 |
| `attach(P, S, { said, prog })` | 回傳玩家的話加上 `lock` 池在本章生效的碼。`redraw`／`once` 的碼由 `draw` 當場回傳，自己附在那一回合。 |
| `strip(text)` | 拿掉碼，還原玩家打的字。 |
| `bind(lorebook, P)` | 回傳改好的世界書，不改原本的。`done` 改了哪些、`bad` 常駐條目藏不住的、`missing` 池子裡有名字但世界書沒條目的。 |
| `weightOf(item, ctx, pity)` | 算一項的實際權重，測試或做作者端總表用。 |
| `reached(prog, want)` | `when.prog` 用的達到式比法，想自己判斷時用。 |

## 實測

平台上用一張最小探針卡驗過三件事（條目裡埋暗號，AI 引用得出＝條目有送進模型）：

| 驗什麼 | 做法 | 結果 |
|---|---|---|
| 名字釣不出來 | 一句話打出全部五個名字 | 四條改碼條目全擋住；正常關鍵字的對照組有載入（機制活著） |
| 語意召回關掉有效 | 問「夜市賣麵的老闆娘是誰」（跟條目內容幾乎同句） | 擋住，模型答「上下文裡沒有這個人」 |
| 碼送得到、只載抽中那條 | 訊息帶抽中者的碼 | 只有那一條載入，碼沒有被平台改寫 |

對照組順帶證明：沒關語意召回的條目，真的會被語意相近的問句拉出來——所以 `bind` 關掉它不是保險，是必要。另外引擎側 10000 次抽的分佈誤差在 ±2% 內、保底讓 1000 回合裡最長連空從 63 次壓到 7 次。細節與原始紀錄在 [evidence](evidence/RESULTS.md)。

## FAQ

**玩家直接用平台的輸入框，也有效嗎？** 抽籤和附碼都由你的程式做，所以要從你的介面送出。玩家自己打字不會觸發池子條目——這正是防拆的一部分。

**玩家看到碼怎麼辦？** 用上面那條 `rules` 把碼藏起來。就算看到，重放只會再載入他已經遇過的條目，沒有新情報。

**抽的結果要存嗎？** 要。`draw` 回傳的 `S` 存進你卡片的狀態，倒回時跟著回去；組件本身不記任何東西。

**池子裡的人在劇情裡死了？** 用 `mods` 把他 `mul: 0`（條件寫劇情進度），他就從池子裡消失。搭配 `community/chronicle-lookup` 的時間線用更順。

**空手要不要占機率？** 建議要（`entry: null`）。「每次必遇到人」很快就不稀奇了；空手讓遇到的那次有意義，保底則保證不會空太久。

**哪些語言可以用？** 名字和池子名可以用任何語言；碼是英數字加「〔遇·〕」框，各語言的平台關鍵字比對都吃。
