# EMM voting widgets (Chapter 7)

Two self-contained JavaScript widgets for *Explorations in Modern Mathematics*, Chapter 7. No dependencies, no build step, and every style is scoped, so nothing leaks into the PreTeXt page.

| File | Section | What it does |
| --- | --- | --- |
| `two-cand-lab.js` | 7.1 | Two-candidate systems. Students set votes, pick a system, predict whether it is anonymous, neutral, monotone, and never ties, then check. The lab tries every possible profile (up to 512) and shows a counterexample they can load with one tap. Includes Toby's table as a build-your-own system. |
| `vote-lab.js` | 7.2, 7.3 | Preference-schedule lab. Majority rule, plurality, Borda, pairwise comparisons, instant runoff, Condorcet winner and loser, and a summary that flags criteria failures. Check-your-answers mode or explore mode. Tools: edit the schedule, withdraw candidates (IIA), the monotonicity experiment, random practice elections. |
| `voting-widgets.ptx` | 7.1 to 7.3 | Ready-to-paste `<interactive>` snippets (with placement notes) and 12 companion exercises. |
| `vote-lab.html`, `two-cand-lab.html` | | Standalone preview pages. |
| `tests/` | | Engine tests (book tables + every real-election figure) and browser tests. |

## Embedding in PreTeXt

1. Copy `vote-lab.js` and `two-cand-lab.js` into the external directory (the snippets assume `external/js/`).
2. Paste a snippet from `voting-widgets.ptx`:

```xml
<interactive xml:id="int-votelab-irv" platform="javascript" width="100%" aspect="1:1.3" source="js/vote-lab.js">
  <slate xml:id="votelab-irv" surface="div"/>
</interactive>
```

The slate's id chooses the configuration: `votelab-<name>` or `twocand-<name>`. Ids must be unique in the book, so to reuse a configuration add a suffix after an underscore, e.g. `votelab-irv_review`. The widgets resize their own iframe through `window.frameElement`, so `@aspect` only sets the first paint. They follow PreTeXt's dark mode.

Other ways to place an instance (standalone pages, Runestone, etc.):

```html
<div data-vote-lab="irv"></div>
<div data-vote-lab='{"preset":"burlington-2009","methods":["irv","pairwise"],"mode":"explore"}'></div>
<script>(window.VOTE_LAB_QUEUE = window.VOTE_LAB_QUEUE || []).push({ target: 'myDiv', config: 'irv', tools: ['raise', 'withdraw'] });</script>
```

## Built-in configurations

**`votelab-…`**

| Name | Opens on | Tabs | Tools | Put it after |
| --- | --- | --- | --- | --- |
| `plurality-borda` | Table 7.2.10 | majority, plurality, Borda, summary | edit, random | Activity 7.2.12 |
| `lakes` | Table 7.3.2 | all | edit | Activity 7.3.1 |
| `pairwise` | Table 7.2.10 | pairwise, summary | withdraw | Exploration 7.3.7 |
| `iia` | Table 7.3.10 | pairwise, plurality, Borda, IRV, summary | withdraw | Investigation 7.3.9 |
| `irv` | Table 7.3.18 | IRV, pairwise, summary | raise | Activity 7.3.21 |
| `alaska` | Alaska 2022 special (explore mode) | all | withdraw, raise | Investigation 7.3.25 |
| `practice` | a random election | all | random | 7.3 exercises |
| `sandbox` | Table 7.2.10, every preset | all | all | anywhere |

Any preset name also works as a configuration (`votelab-burlington-2009`).

**`twocand-…`**: `systems` (majority, minority, dictatorship, imposed), `toby` (Table 7.1.8, plus the four systems for comparison), `real` (weighted votes, districts, supermajority, majority), `all`.

**Config keys (vote lab):** `preset`, `presets` (array, `"all"`, `"book"`, `"real"`), `methods` (`majority`, `plurality`, `borda`, `pairwise`, `irv`, `summary`), `mode` (`"check"` or `"explore"`), `tools` (`edit`, `random`, `withdraw`, `raise`), `title`, `tab`, `random` (start on a random election), `seed`, `borda` (`"split"` or `"zero"`), `theme` (`"light"` or `"dark"` to override).

**Config keys (two-candidate lab):** `systems`, `system`, `cands` (e.g. `[["A","Andy"],["M","Michael"]]`), `voters` (a number or a list of names), `table` (e.g. `{"AMM":"A"}`), `profile` (e.g. `"AMM"`), `title`, `theme`.

## Presets

Book: Tables 7.2.10, 7.2.14, 7.2.19, 7.3.2, 7.3.5, 7.3.10, 7.3.18, the Activity 7.3.21 switch, 7.3.24, 7.3.26.

Real: Alaska 2022 special and general (Clelland 2024, Tables 4 and 8), Burlington 2009 and Minneapolis Ward 2 2021 (McCune and McCune 2021, Tables 1 and 2), Florida 2000 (certified first-choice totals). Sources are linked inside the widget.

## Conventions

- **Ties.** IRV eliminates every candidate tied for fewest first-place votes at once (Definition 7.3.16). One consequence the tests document: with that rule, IRV *can* elect a Condorcet loser (two tied candidates leave together). Random practice elections avoid such ties.
- **IRV order.** After a winner has a majority, the lab keeps eliminating (shown faded) only to finish the societal order.
- **Partial ballots** (real elections only). Head to head, a ranked candidate beats an unranked one, and two unranked candidates are no preference. In IRV a ballot with no remaining choice is exhausted, and a majority means a majority of active ballots. In Borda, unranked candidates split the leftover points (set `borda: "zero"` to give them 0); every winner in the presets is the same either way.
- **Monotonicity experiment.** Moves one candidate up one place (or to the top) on some ballots of one column, splitting the column if needed, and compares winners before and after. It flags an upward failure (the helped winner loses) and a downward one (a candidate who drops one place goes from losing to winning).
- **Answer checking.** Numbers accept commas, decimals, and fractions such as `5/2`. The IRV order accepts any order within a group that was eliminated together.

## Tests

```
node tests/engine.test.js        # 438 checks: book tables, real-election figures, invariants
node tests/two-cand.test.js      # 32 checks, including May's theorem by brute force for 3 voters
python3 -m http.server 8765 &    # needed for the iframe-resize checks
node tests/vote-lab.ui.test.js   # 33 browser checks (Playwright)
node tests/two-cand.ui.test.js   # 22 browser checks
```
