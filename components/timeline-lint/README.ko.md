# 연표 모순 검사 (`community/timeline-lint`)

공개 전에 한 번 돌리는 작가용 검사예요. 세계관 항목과 연표가 어긋나는 곳을 찾아요. 항목과 연표 기록은 따로 쓰기 때문에 한쪽만 고치고 잊으면 직접 플레이해 봐야 드러나곤 해요. 이 컴포넌트는 데이터를 읽고 보고서를 출력할 뿐, 항목을 고치거나 AI를 호출하지 않아요.

네 가지를 검사해요:

| 종류 | 보고되는 경우 |
|---|---|
| `dead-alive` | 연표에서는 죽었는데 항목에 `dead: true`가 없고 제목과 본문에도 「已故」「deceased」 같은 말이 없어서 살아 있는 것처럼 읽히는 경우. |
| `era-clash` | 항목 본문에 다른 인물이 나오는데 두 사람의 기록 연도가 80년 이상 떨어져 같은 시대가 아닌 경우. |
| `ambiguous` | 그 이름의 기록이 여러 세계에 있는데 항목이 어느 세계인지 밝히지 않은 경우. |
| `unknown-world` | 항목의 `world`가 연표에 없는 경우. 이름이 맞지 않아 그 항목은 전혀 검사되지 않았어요. |

![공개 전에 한 번 실행해서 항목과 연표가 어긋나는 곳을 먼저 잡아요](media/cover.webp)

*공개 전에 한 번 실행해서 항목과 연표가 어긋나는 곳을 먼저 잡아요*

## 설치

```sh
hearthroom component add community/timeline-lint --dir my-game
hearthroom media manifest my-game
```

파일은 `assets/components/community/timeline-lint@<버전>/`에 들어가요.

## 데이터 형식

- **항목**: `[{ name, text, world?, dead? }]` (제목, 본문, 속한 세계, 고인 여부). `name`은 기록의 `who`에 쓴 이름과 똑같아야 해요. `dead`는 0/1 필드예요. `true`(또는 `1`)면 작가가 고인임을 알고 있다고 보고 `dead-alive`는 단어 목록을 아예 보지 않아요. 생략하거나 `false`일 때만 단어 목록으로 판단해요. 고인에게는 이 필드를 먼저 쓰길 권해요.
- **기록**: `{ home, worlds: [{ name, records }] }`. 세계가 하나면 `{ records }`로 충분하고, 이때는 항목에 `world`가 있든 없든 검사해요.
- 기록 한 건: `who`(이름 배열), `text`, `when: { y }`(연도), 선택 `died`(누구의 사망 기록인지), 선택 `raised`(누가 되살아났는지).

## 예제 1: Node로 직접 실행

`dist/index.mjs`는 불러와 쓰는 라이브러리라서 `node dist/index.mjs`로는 아무것도 출력되지 않아요. `my-game`에 파일 세 개를 두세요.

`entries.json`:

```json
[
  { "name": "Delmar", "text": "The dock foreman who hauls cargo on the south bank every day.", "world": "Northreach" },
  { "name": "Wren", "text": "A boat girl who grew up hearing stories about Aldous." }
]
```

`data.json`:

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

`lint.mjs` (경로의 버전은 설치한 버전으로 바꾸세요):

```js
import { readFileSync } from 'node:fs';
import { lint, report } from './assets/components/community/timeline-lint@1.0.0/dist/index.mjs';

const [entriesFile = 'entries.json', dataFile = 'data.json', lang = 'en'] = process.argv.slice(2);
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const result = lint(read(entriesFile), read(dataFile));

console.log(report(result, lang));
process.exitCode = result.problems.length ? 1 : 0;   // 모순이 있으면 종료 코드 1, 공개 절차 앞에 걸 수 있어요
```

실행:

```sh
node lint.mjs
```

출력:

```text
❌ Found 3 conflict(s) between entries and the timeline:
- Entry "Delmar" treats them as alive, but the timeline of Northreach has their death in year 3. Set dead: true on the entry, or fix its text / mark it with "the late" / "deceased".
- Entry "Wren" matches people in Northreach, Southmere. Add a world field, or lookups may pick the wrong one.
- Entry "Wren" mentions Aldous, but Wren's records are from 1 and Aldous's from 90. They share no era: do not write them as having met.
(checked 2 entries)
```

## 예제 2: 카드 개발 중에 호출

아래는 `assets/game/main.mjs`의 전체 내용이에요. 개발 중에 한 번 실행해 콘솔에서 보고서를 확인하세요. 작가용 도구이니 플레이어에게 내놓기 전에 빼세요.

```js
export async function start({ use }) {
  const { lint, report } = await use('timeline-lint');

  // 자기 항목과 기록으로 바꾸세요
  const ENTRIES = [{ name: 'Delmar', text: 'The dock foreman who hauls cargo every day.' }];
  const DATA = { records: [{ who: ['Delmar'], text: 'Delmar died when the port sank', when: { y: 3 }, died: ['Delmar'] }] };

  console.log(report(lint(ENTRIES, DATA), 'en'));
}
```

## API

- `lint(entries, data)` → `{ problems, checked }`. 각 문제에는 `kind`와 `entry`가 있고, 종류에 따라 `world`, `year`, `who`, `a`, `b`, `worlds`가 붙어요. `checked`는 항목 수예요.
- `report(result, lang?)` → 사람이 읽는 글.
- `lang`: 보고서 언어. `zh-Hant`(기본), `zh-Hans`, `en` 세 가지뿐이고 그 밖의 값은 `zh-Hant`가 돼요. 한국어 카드에는 `en`을 권해요.
- `textOf(lang)` → 그 언어의 문장 틀.

`data`에는 반드시 객체를 넘기세요(기록이 없으면 `{ records: [] }`).

## FAQ

**연표에 없는 인물은 왜 보고하지 않나요?** 세계관에는 연표에 한 번도 안 나오는 인물(행인, 가게 주인, 배경 인물)이 원래 많아요. 기록이 없다고 모순은 아니고, 전부 나열하면 진짜 문제가 묻혀요.

**본문에 「死」가 있는데 왜 `dead-alive`가 나오나요?** 중국어에서 「死」 한 글자는 사망 표시로 치지 않아요. 「死黨」(단짝)이나 「死對頭」(숙적)은 살아 있는 사람을 가리키니까요. 「已故」「生前」「死於」「去世」처럼 분명한 말을 쓰세요.

**항목을 확실히 고인으로 표시하려면?** 항목에 `dead: true`를 넣으세요. 본문의 말투에 기대지 않는 구조화된 필드라서 이쪽을 권해요. 이 필드가 없는 항목만 단어 목록으로 판단해요.

**영어는 어떤 단어를 인식하나요?** 다음 단어만이에요: `deceased`, `the late`, `died`, `killed`, `passed away`, `posthumous`. **단어 전체가 맞아야 하고 대소문자는 구분하지 않아요.** `The late`나 `Deceased`는 인식하고, `skilled`는 `killed`가 아니며 `studied`는 `died`가 아니에요. 목록에 없는 표현(`fallen`, `perished` 등)은 인식하지 않아요. 중국어 단어는 부분 일치예요. 한국어 「고인」 같은 말은 인식하지 않으니 `dead: true`를 쓰세요.

**본문에 나온 이름은 어떻게 비교하나요?** `era-clash`에서 라틴 문자 이름은 단어 전체가 맞을 때만 세고 대소문자는 구분하지 않아요(`Anna`는 `Ann` 언급이 아니에요). 한글이나 한자 이름은 부분 일치예요.

**`unknown-world`가 나오면?** 항목의 `world`에 오타가 없는지 확인하세요. `worlds[].name`과 완전히 같아야 해요. 고치기 전까지 그 항목은 검사되지 않은 상태예요.

**되살아나는 인물은요?** 기록에 `raised`를 넣으세요. 가장 나중의 생사 기록이 부활이면 보고하지 않아요.

**몇 년 떨어져야 다른 시대인가요?** 80년이에요. 각 인물의 가장 이른 기록 연도부터 가장 늦은 기록 연도까지를 구간으로 보고, 두 구간 사이가 80년 이상일 때 보고해요. 연도 없는 기록은 이 검사에 쓰지 않아요.

## 테스트

```
node test/timeline-lint.test.mjs
```
