# 编年史查阅（`community/chronicle-lookup`）

守住故事的时间线：送出前先查有日期的记录，把查到的附在玩家消息后面，让 AI 照记录讲而不是自己编。还没发生、还没演到的人和事，会换成「这个时间点还没有人知道，不要编」的警告。

拿来防的就是「不同时代的人凑在一起」：

- 玩家选了早期时代，后期才登场的角色被点名 → 警告「这个时间点不会出现」。
- 已经死去的角色 → 警告「已经死了，不要出场」。
- 问到剧情后段才揭晓的事 → 在场的人装作没听过，不泄漏也不瞎编。
- 问到发生过的事 → 把那几条记录原文附上，AI 照着讲。

警告和「可以叫进场的名单」也过同一套 `secret`、`prog` 闸：还没演到的死讯不会在警告里爆出原文（这个人没有别的看得到的记录时，只出「没人知道」），记录全被锁住的人也不会出现在名单上。

![玩家问到还没演到的事，界面附上「没人知道」的警告](media/cover.webp)

*玩家问到还没演到的事，界面附上「没人知道」的警告*

## 安装

```sh
hearthroom component add community/chronicle-lookup --dir my-game
hearthroom media manifest my-game
```

## 数据格式

```js
{
  home: "北境",            // 原本的世界（玩家没点名别的世界时，都以这里为准）
  open: 1,                 // 开放世界：不印「只能从名单挑」，没查到东西就不附
  worlds: [{
    name: "北境",
    now: { y: 9, d: 120, m: 540 },     // 这个世界的「现在」：年、第几天、第几分钟
    records: [{
      id: "r1", src: "第一幕",
      who: ["晴川"],                    // 这条记录的人
      text: "晴川在雪原救了阿桥",        // 给 AI 看的原文
      when: { y: 1, d: 91 },            // 什么时候发生
      secret: 1,                         // 可选：有说法掩盖着，点破前不给
      prog: { arc: "主线", act: 2, i: 3 } // 可选：剧情进度闸——演到才给
    }],
    bans: [{ who: "周大海", from: { y: 2 }, to: { y: 5 }, hide: 0 }],  // 可选：作者排外
    dict: { "沉港之夜": { type: "event", name: "沉港之夜", arc: "主线", act: 3 } }  // 可选：补词典
  }],
  rels: [{ world: "北境", a: "晴川", rel: "师父", b: "阿桥", prog: { arc: "主线", act: 2, i: 3 } }]  // 可选：人物关系——演到拜师才给
}
```

`rels` 的每条关系可以写 `from`／`to`（日历窗：还没开始或已经结束就不给），也可以写 `prog`（跟记录的 `prog` 同形）：演到那件事关系才成立，用在拜师、反目、结婚这种剧情驱动的关系。`sceneNote` 没传 `prog` 一律当还没演到。

## 最小示例

下面是 `assets/game/main.mjs` 的完整内容，整段照抄即可；启动它要用到的 `rules.json` 和 `welcome.md`，写法见[回合阶段与冷却](../game-fsm/README.zh-Hans.md)的最小示例。输入「晴川做过什么」，查到的记录就会接在你这句话后面。

```js
export async function start({ sdk, use }) {
  const { createWorlds, sceneNote } = await use('chronicle-lookup');

  // 换成你自己的记录
  const DATA = {
    home: '北境',
    open: 1,
    worlds: [{
      name: '北境',
      now: { y: 9, d: 120 },
      records: [
        { id: 'r1', src: '第一幕', who: ['晴川'], text: '晴川在船屋找到铁盒', when: { y: 1, d: 91 } },
      ],
    }],
  };
  const M = createWorlds(DATA, { lang: 'zh-Hans' });   // 建一次，重复使用；附注用简体
  // 可选的同名判断（没装就不传，内嵌副本自动顶上）：
  // createWorlds(DATA, { net: await use('same-name-characters'), lang: 'zh-Hans' })

  sdk.stage.open('full');
  const root = sdk.stage.el();
  root.innerHTML = '<p><input aria-label="你说的话" style="min-height:44px;width:60%"> <button style="min-height:44px">发送</button></p><pre style="white-space:pre-wrap"></pre>';
  const [input, button, shown] = root.querySelectorAll('input, button, pre');

  button.onclick = async () => {
    const said = input.value.trim();
    if (!said) return;
    button.disabled = true;
    const note = sceneNote(M, { said, here: [] });   // 每次送出前先算附注
    const text = said + (note ? '\n' + note : '');
    try {
      await sdk.message.send(text);
      input.value = '';
      shown.textContent = text;   // 只是演示，正式的卡不用显示
    } catch (error) {
      shown.textContent = `没发出：${error.message}`;
    } finally {
      button.disabled = false;
    }
  };
}
```

`sceneNote` 还可以传 `loc`（现在的地点）和 `prog`（这一局的剧情进度，例如 `{ main: { act: 2, i: 3, st: 'res' } }`）。返回空字符串代表这一刻没料。

## API

- `createWorlds(data, opts?)` → 多世界编年史。`opts.net` 见下节。
- `sceneNote(M, { said, here, loc, prog })` → 送出前要附的字；没料回 `""`。
- `createChronicle()` → 单世界核心（`build`、`add`、`query`、`at`……），只有一个世界时可直接用。
- `lang`（放在 `opts`）→ 给 AI 的附注文字语言：`zh-Hant`（默认）、`zh-Hans`、`en`。

## 同名判断（可选）

多个世界有同名角色时（两个世界都有「晴川」），由同名判断组件决定玩家叫的是哪一位。
这里内嵌了一份当默认；要用 `community/same-name-characters` 组件就自己传进来：

```js
const net = await use('same-name-characters');
const M = createWorlds(DATA, { net });
```

（组件是 ES 模块，不会挂在全局上，所以只能用传的。）不传就用内嵌副本，行为相同。

## 常见问题

**它会不会把掩盖中的秘密反而标出来？** 不会。被掩盖（`secret: 1`）的记录整条不给，也不出「没人知道」的提示，免得此地无银三百两。

**一题问到一整幕，附注会不会爆字？** 不会。句子命中最多 5 条、场景关联最多 3 条、正文约 650 字封顶，超过时收一句「玩家追问哪一件再查那一件」。

**游戏中新发生的事怎么进记录？** 对原本世界 `Ch.add(C, record)`，马上查得到。

**记录带 `prog`（剧情进度），查询时要传什么？** 每次 `sceneNote` 也要传 `prog`。没传的那次一律当「还没演到」，带 `prog` 的记录一条都不给。这是故意的，漏传不会剧透。「没人知道」的警告只在这个人完全没有看得到的记录时出现；只要有任何一条演到了，就不出这行，还锁着的那几条单纯不给。`rels` 也吃同一套 `prog` 窗。

`prog` 有两种写法，可以混用：`{ 线名: { act, i } }` 是原本世界（`home`）的进度，`{ 世界名: { 线名: { act, i } } }` 是指定那个世界的进度。没给进度的世界一律当「还没演到」，它带 `prog` 的记录一条都不给。下面整段照抄即可，注释就是打印出的结果：

```js
const { createWorlds, sceneNote } = await use('chronicle-lookup');

const M = createWorlds({
  home: '北境',
  open: 1,
  worlds: [
    { name: '北境', now: { y: 9, d: 120 }, records: [
      { id: 'a1', src: 'act2', who: ['晴川'], text: '晴川找到铁盒', prog: { arc: '主线', act: 2, i: 3 } },
    ] },
    { name: '南海', now: { y: 500, d: 1 }, records: [
      { id: 'b1', src: 'side2', who: ['沈灯'], text: '沈灯接下灯塔', prog: { arc: '外传', act: 2, i: 0 } },
    ] },
  ],
}, { lang: 'zh-Hans' });

const said = '晴川跟南海的沈灯做过什么';
const seen = (prog) => {
  const note = sceneNote(M, { said, here: [], prog });
  console.log(note.includes('晴川找到铁盒'), note.includes('沈灯接下灯塔'));
};

seen();                                                  // false false  没给进度
seen({ '主线': { act: 2, i: 3, st: 'res' } });          // true false   只给原本世界
seen({                                                    // true true    两个世界都给
  '主线': { act: 2, i: 3, st: 'res' },
  '南海': { '外传': { act: 2, i: 0, st: 'res' } },
});
```

## 测试

```
node test/chronicle-lookup.test.mjs
```
