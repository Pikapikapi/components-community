# 年表検索（`community/chronicle-lookup`）

物語の年表を守ります。送信前に、プレイヤーの発言に関係する日付つき記録を検索してメッセージに添付し、AIが創作ではなく記録どおりに語るようにします。まだ起きていない・まだ演じていない人物や出来事は、「この時点では誰も知らない。作らないこと」という警告に置き換わります。

防ぐのは「違う時代の人物や事実が混ざる」ことです：

- プレイヤーが初期の時代を選んだのに、後から登場する人物の名前が出た → 警告「この時点では存在しない」。
- すでに死亡した人物 → 警告「死亡している。登場させないこと」。
- 物語の後半で明かされる出来事への質問 → その場の全員が聞いたことのないふりをする。ネタバレも創作もしない。
- 実際に起きたことへの質問 → 該当する記録をそのまま添付し、AIが記録どおりに語る。

警告と「場に呼べる人物の一覧」も同じ `secret`・`prog` ゲートを通ります。まだ演じていない死の知らせが警告に原文で出ることはなく（その人物にほかに見える記録がなければ「誰も知らない」とだけ出ます）、記録がすべてロックされている人物は一覧に載りません。

![まだ演じていないことを聞かれると、画面側が「誰も知らない」という警告を添付する](media/cover.webp)

*まだ演じていないことを聞かれると、画面側が「誰も知らない」という警告を添付する*

## インストール

```sh
hearthroom component add community/chronicle-lookup --dir my-game
hearthroom media manifest my-game
```

## データ形式

```js
{
  home: "北境",            // 既定の世界（プレイヤーが他の世界を指名しないときはここ）
  open: 1,                 // オープンワールド：名簿行を出さず、該当なしなら空文字列
  worlds: [{
    name: "北境",
    now: { y: 9, d: 120, m: 540 },     // この世界の「現在」：年・通算日・分
    records: [{
      id: "r1", src: "第一幕",
      who: ["晴川"],
      text: "晴川は雪原で阿橋を助けた",
      when: { y: 1, d: 91 },
      secret: 1,                          // 任意：隠蔽中は暴かれるまで出さない
      prog: { arc: "本編", act: 2, i: 3 } // 任意：進行ゲート——演じた分だけ出す
    }],
    bans: [{ who: "周大海", from: { y: 2 }, to: { y: 5 }, hide: 0 }],  // 任意：作者による除外
    dict: { "沈港の夜": { type: "event", name: "沈港の夜", arc: "本編", act: 3 } }
  }],
  rels: [{ world: "北境", a: "晴川", rel: "師匠", b: "阿橋", prog: { arc: "本編", act: 2, i: 3 } }]  // 任意：人物関係——弟子入りを演じてから出す
}
```

`rels` の各関係には `from`／`to`（暦の期間：始まる前と終わった後は出さない）のほか、`prog`（記録の `prog` と同じ形）も書けます。その出来事を演じて初めて関係が成立するもので、弟子入り・仲違い・結婚など物語が動かす関係に使います。`sceneNote` に `prog` を渡さなければ「まだ演じていない」扱いです。

## 最小の例

以下は `assets/game/main.mjs` の全文です。そのままコピーできます。起動に必要な `rules.json` と `welcome.md` の書き方は、[ターンの段階とクールダウン](../game-fsm/README.ja.md)の最小の例を参照してください。「What did Harell do?」と入力すると、該当する記録が発言の後ろに付きます。

```js
export async function start({ sdk, use }) {
  const { createWorlds, sceneNote } = await use('chronicle-lookup');

  // 自分の記録に置き換える
  const DATA = {
    home: 'Northreach',
    open: 1,
    worlds: [{
      name: 'Northreach',
      now: { y: 9, d: 120 },
      records: [
        { id: 'r1', src: 'act1', who: ['Harell'], text: 'Harell found the iron box in the boathouse', when: { y: 1, d: 91 } },
      ],
    }],
  };
  const M = createWorlds(DATA, { lang: 'en' });   // 一度作って使い回す
  // 任意の同名判別（未導入なら渡さない。内蔵コピーが代わりに動く）：
  // createWorlds(DATA, { net: await use('same-name-characters'), lang: 'en' })

  sdk.stage.open('full');
  const root = sdk.stage.el();
  root.innerHTML = '<p><input aria-label="What you say" style="min-height:44px;width:60%"> <button style="min-height:44px">Send</button></p><pre style="white-space:pre-wrap"></pre>';
  const [input, button, shown] = root.querySelectorAll('input, button, pre');

  button.onclick = async () => {
    const said = input.value.trim();
    if (!said) return;
    button.disabled = true;
    const note = sceneNote(M, { said, here: [] });   // 送信のたびに先に添付文を作る
    const text = said + (note ? '\n' + note : '');
    try {
      await sdk.message.send(text);
      input.value = '';
      shown.textContent = text;   // デモ用の表示
    } catch (error) {
      shown.textContent = `Not sent: ${error.message}`;
    } finally {
      button.disabled = false;
    }
  };
}
```

`sceneNote` には `loc`（現在地）と `prog`（このプレイの進行度。例：`{ main: { act: 2, i: 3, st: 'res' } }`）も渡せます。空文字列は、添付するものがないという意味です。

## API

- `createWorlds(data, opts?)` → 複数世界の年表。`opts.net` は下記。
- `sceneNote(M, { said, here, loc, prog })` → 送信前に添付する文字列。該当なしなら `""`。
- `createChronicle()` → 単一世界のコア（`build`、`add`、`query`、`at` など）。世界が一つならこちらを直接。
- `lang`（`opts` に指定）→ AI に渡す添付文の言語：`zh-Hant`（既定）、`zh-Hans`、`en`。添付文の言語は今のところこの三つだけです。日本語・韓国語のカードには `en` をおすすめします。

## 同名人物の判別（任意）

複数の世界に同名の人物がいるとき（二つの世界に「晴川」がいる等）、どちらを指しているかの判定は判別コンポーネントに委ねます。既定のコピーを内蔵していますが、`community/same-name-characters` を使うなら渡してください：

```js
const net = await use('same-name-characters');
const M = createWorlds(DATA, { net });
```

（コンポーネントは ES モジュールでグローバルを設定しないため、渡す以外の配線はありません。）渡さなければ内蔵コピーが同じ動作をします。

## FAQ

**「誰も知らない」警告で隠蔽中の秘密がばれませんか？** ばれません。`secret: 1` の記録は黙って除外され、秘密の存在を示すヒントも出しません。

**広い質問で添付が肥大化しませんか？** しません。文の一致は最大 5 件、場面関連は最大 3 件、本文は約 650 字で打ち切り、超過時は「どれか一件を聞かれたらそれを調べる」で締めます。

**プレイ中の新しい出来事はどう記録に入りますか？** 既定の世界に `Ch.add(C, record)`。すぐ検索できます。

**記録に `prog`（物語の進行度）がある場合、検索時に何を渡しますか？** `sceneNote` を呼ぶたびに `prog` も渡してください。渡さなかった回はすべて「まだ演じていない」扱いになり、`prog` のある記録は一件も出ません。意図的な動作で、渡し忘れてもネタバレしません。「誰も知らない」の警告は、その人物の見える記録がひとつもないときだけ出ます。どれか一件でも解放されていれば警告は出ず、まだロック中の記録はただ出さないだけです。`rels` も同じ `prog` ゲートに従います。

`prog` の書き方は二通りで、混ぜて使えます。`{ 線の名前: { act, i } }` はもとの世界（`home`）の進行度、`{ 世界の名前: { 線の名前: { act, i } } }` は指定した世界の進行度です。進行度を渡さなかった世界は「まだ演じていない」扱いになり、その世界の `prog` 付きの記録は一件も出ません。次のブロックはそのまま丸ごとコピーできます。コメントが出力結果です：

```js
const { createWorlds, sceneNote } = await use('chronicle-lookup');

const M = createWorlds({
  home: '北境',
  open: 1,
  worlds: [
    { name: '北境', now: { y: 9, d: 120 }, records: [
      { id: 'a1', src: 'act2', who: ['晴川'], text: '晴川は鉄の箱を見つけた', prog: { arc: '本編', act: 2, i: 3 } },
    ] },
    { name: '南海', now: { y: 500, d: 1 }, records: [
      { id: 'b1', src: 'side2', who: ['灯里'], text: '灯里は灯台を引き継いだ', prog: { arc: '外伝', act: 2, i: 0 } },
    ] },
  ],
});

const said = '晴川と南海の灯里は何をした？';
const seen = (prog) => {
  const note = sceneNote(M, { said, here: [], prog });
  console.log(note.includes('晴川は鉄の箱を見つけた'), note.includes('灯里は灯台を引き継いだ'));
};

seen();                                                  // false false  進行度なし
seen({ '本編': { act: 2, i: 3, st: 'res' } });          // true false   もとの世界だけ
seen({                                                    // true true    両方の世界
  '本編': { act: 2, i: 3, st: 'res' },
  '南海': { '外伝': { act: 2, i: 0, st: 'res' } },
});
```

## テスト

```
node test/chronicle-lookup.test.mjs
```
