# Random lorebook (`community/random-lorebook`)

## 1. When to use / Do NOT use

- Use when: a scene should load one of several lorebook entries by **chance** — random encounters, random events, story forks — and the author does not want players fishing entries out by typing names.
- Do NOT use when the cast of a scene is fixed. Plain keywords are simpler and the AI can be told who is present directly.
- Do NOT use as a secret keeper for text the player already met. Once an entry has been drawn and loaded, it is in the conversation; the platform keeps it there. The protection is about entries the player has **not** met yet.
- Do NOT present it as encryption. `pools.mjs` ships with the card's assets and holds the salt and every name, so anyone who reads the asset files can derive the codes. It stops typing names and paraphrasing in chat — spoiler protection, nothing more.
- Do NOT roll the dice anywhere else. The draw must happen in card code via `draw`; asking the AI to "pick someone at random" leaks the whole pool into the prompt and is not random.

It is a pure module: no DOM, network, timers, storage or AI calls. All randomness is seeded (mulberry32 over a string seed); the caller controls the seed.

## 2. Wiring

Two separate steps. Doing only one of them breaks the chain.

1. **At authoring time** (Node, once per lorebook or pool change): `bind` rewrites `lorebook.json` so pool entries key on codes instead of names. The copy-ready script `pool-setup.mjs` is in README.md. It also writes `assets/game/pools.mjs`, **including the salt** — setup and play must share one salt or the codes will not match. Back up `lorebook.json` first. Running it again on its own output is safe (codes are deterministic per salt).
2. **At play time**: the card calls `draw` when the scene fires, saves the returned `S` into its own persisted state, and sends the code with that turn's message. For `lock` pools, `attach` re-adds the code on every message while the act lasts.

```js
const { create, draw, attach } = await use('random-lorebook');
const { default: def } = await import(url('game/pools.mjs'));
const P = create(def);
let S = loadFromCardState() ?? {};

// run: one random value per playthrough, created at new game, saved with S and turn.
// Without it the seed is only pool + turn, and every player's game plays out identically.
function enterScene(pool, prog, turn, run) {
  const r = draw(P, S, { pool, prog, turn, stat: cardStats(), seed: `${run}:${pool}:${turn}` });
  S = r.S; saveToCardState({ S, turn, run });
  return r;   // r.code goes out with this turn's message; r.hit for your own UI
}

async function send(said, prog) {
  await sdk.message.send(attach(P, S, { said, prog }));
}
```

Rewinds: `S` must live in whatever state your card rolls back. If the chat rewinds but `S` does not, `once`/`lock` pools will replay a result the player never saw.

## 3. Interfaces

```ts
type When = { stat?: string; gte?: number; lte?: number; eq?: number | string }   // stat is a dot path into ctx.stat
          | { prog: Record<string, { act: number }> }                              // reached-style: act >= want on every named line
          | { turn: { gte?: number; lte?: number } };
type Mod = { when: When; add?: number; mul?: number };                             // applied in order; unknown whens count as false
type Item = { entry: string | null; base: number; mods?: Mod[] };                  // entry null = empty draw
type Pool = { name: string; mode: 'redraw' | 'once' | 'lock'; line?: string;       // line: which prog line locks a lock pool
              pity?: { after: number; add: number; to: string[] }; items: Item[] };
type Ctx  = { pool: string; stat?: object; prog?: object; turn?: number; seed?: string | number };

function create(def: { salt?: string; pools?: Pool[] }): P;            // P.codeOf(name) gives the code for a name
function draw(P, S, ctx: Ctx): { hit: string | null; code: string | null; S; held: boolean };
function attach(P, S, o: { said: string; prog?: object }): string;      // lock pools only
function strip(text: string): string;
function bind(lorebook, P): { lorebook; done: number[]; bad: number[]; missing: string[] };
function weightOf(item: Item, ctx: Ctx, pity: number): number;
function reached(prog, want): boolean;
```

- `S` is plain JSON, owned by the caller. `draw` never mutates it; it returns a copy.
- `S.drawn[pool]` holds `once`/`lock` results (with the act they were drawn in); `S.miss[pool]` the pity counter.
- Weights are evaluated per draw: a `mul: 0` mod removes an item without touching the pool definition.
- A pool whose weights all evaluate to 0 draws nothing and does not advance pity.

## 4. What `bind` does to an entry

Only entries whose name appears as an `entry` in some pool change:

- `keywords` becomes exactly one code, `〔遇·xxxxxx〕` (hash of salt + name). `secondaryKeywords` is cleared, `selective: false`.
- `semanticRecall` becomes `false`. This is load-bearing, not hygiene: verified on the platform, an entry that keeps semantic recall on gets pulled in by a paraphrase of its own content ("who is the noodle seller?") even with no keyword hit.
- `scanDepth` becomes 1, so a code from an earlier message does not keep the entry loaded after the encounter.

`bad` lists constant/always-on entries that a pool names — they cannot be hidden this way; take them out of the pool or un-pin them. `missing` lists pool names with no matching lorebook entry. Indices refer to `lorebook.entries`. The input is not changed.

## 5. Invariants and gotchas

- **Same salt everywhere.** The salt decides every code. Changing it after `bind` orphans the lorebook; re-run `bind` and re-save `pools.mjs` together or not at all.
- `lock` without saving `S` is worse than no lock: each message would re-draw the fork and the AI narrates contradicting branches. If you cannot persist state, use `redraw` pools only and accept per-turn randomness.
- `draw` is deterministic per `(seed, weights)`. Build the seed from a per-playthrough random value (`run` above) **plus** something the player cannot grind (turn counter, message id). Leave `run` out and every playthrough of every player rolls the same sequence; seed from a player-visible value and they re-roll by retyping.
- Mods apply one by one in the order listed (within one mod, `mul` before `add`). Put the zeroing mod last — an `add` listed after `mul: 0` brings the item back.
- The code is matched by the platform's keyword scan, so it must survive into the sent message **unmodified**. Verified: the platform does not sanitize 〔遇·…〕. Hide it from the player with a display rule (README.md), not by removing it.
- `redraw`/`once` codes are returned by `draw` and are only valid that turn (scanDepth 1). `attach` handles `lock` pools only — it is not a general code re-sender.
- Pity (`pity.after/add/to`) counts **empty** draws only and resets on any hit. It never revives an item whose weight is 0 — `to` names must still be drawable.
- `when` conditions the module cannot parse count as **false** (the mod does not apply); bad input never throws.
- Names and pool names may be in any language. Codes are lowercase base36 inside 〔遇·〕 brackets; keyword matching is substring-based on every platform language.
