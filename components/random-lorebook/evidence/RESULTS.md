# Evidence — random-lorebook

Two layers: engine-side checks (seeded, reproducible, in `test/`) and a live probe on the platform (2026-12-31).

## Engine-side

Run `node --test test/random-lorebook.test.mjs` against `dist/`. 14 tests. The load-bearing numbers:

| Claim | Method | Result |
|---|---|---|
| Declared weights hold | 10,000 seeded draws on a 40/25/35 pool | 39.6% / 24.8% / 35.7% — every share within ±2% |
| Mods shift odds as declared | same pool with a +20 stat mod active, 10,000 draws | the boosted item lands at 49.4% (declared 50%) |
| `mul: 0` removes an item | 1,000 draws with the zeroing mod active | 0 occurrences |
| `once` settles | redraw with a different seed after first draw | same result, `held: true` |
| `lock` holds for the act | 10 redraws same act / new act | identical during the act; redrawable after |
| Pity caps dry streaks | 1,000 rounds, 5%-item pool, pity after 3 | longest empty streak 7 with pity vs 63 without |
| Codes don't collide with names | `fired()` simulation over a bound lorebook | a message naming every character loads 0 entries; a message carrying one code loads exactly 1 |

## Live probe (platform)

A minimal probe card: 5 lorebook entries, each holding a unique four-digit passphrase in its content. Four entries were rewritten by `bind` (pool members); one was left untouched as a **control** (normal name keyword, semantic recall on). Judgment rule: if the AI can quote an entry's passphrase, that entry reached the model. One fresh conversation per question; model = platform default.

| # | Question sent | Expected | Observed |
|---|---|---|---|
| 1 | One message naming all five characters | control loads, 4 bound entries stay out | ✅ control's passphrase quoted; none of the other four |
| 2 | A paraphrase of a bound entry's content ("who is the noodle seller at the night market?") | bound entry stays out | ✅ stayed out; the model answered that no such person is in its context |
| 3 | A message carrying one drawn code | only that entry loads, code survives sending | ✅ exactly that entry's passphrase quoted; the 〔遇·…〕 code was not rewritten by the platform |

**Side finding (why `semanticRecall: false` is required, not hygiene):** in question 2's runs, the *control* entry — untouched, semantic recall on — was pulled into context twice by the paraphrase, with no keyword hit. An entry that keeps semantic recall on can be fished out by describing it. `bind` turning it off for pool entries is what makes the anti-fishing claim hold.

### Limits

- One platform, one default model route, 3 questions, 1 valid run each (earlier runs on pinned model routes failed with provider outages and were discarded as invalid, not counted as passes).
- The probe measures entry **loading**, not story quality.
- Agent-mode AIs that can search the lorebook by themselves can still read everything; this component steers keyword loading only (same caveat as `same-name-characters`).
