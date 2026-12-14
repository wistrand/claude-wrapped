# Architecture

## Contents
- Pipeline
- Two data sources, two time ranges
- The Stats object
- Insights and the persona
- The page
- Adding a stat or a slide

## Pipeline

`wrapped.ts` is run directly with `node wrapped.ts`; Node strips the type annotations at
load time, so there is nothing to compile and `package.json` lists no dependencies. It
runs four steps in order and holds no logic of its own:

1. `collect()` in `src/collect.ts` returns `Stats` plus the real project names (used only by the audit).
2. `audit()` in `src/privacy.ts` throws if the stats contain a non-allowlisted string.
3. `derive()` in `src/insights.ts` computes the story beats from `Stats`.
4. The JSON is substituted for the `__DATA__` placeholder in `src/template.html`.

## Two data sources, two time ranges

Claude Code prunes transcripts but keeps the prompt history, so the two inputs cover
different spans (see [gotchas.md](gotchas.md)).

| Source                          | Covers                               | Feeds                                                                                                               |
|---------------------------------|--------------------------------------|---------------------------------------------------------------------------------------------------------------------|
| `~/.claude/history.jsonl`       | calendar year, terminal prompts only | `prompts`, `hours`, `weekdays`, `days`, `projects`, `range`                                                         |
| `~/.claude/projects/**/*.jsonl` | retention window only                | tokens, tools, commands, languages, lines, models, `surfaces`, time, habits, `window`; prompts missing from history |

`PromptAgg` in `src/collect.ts` holds the prompt-level counters. One is filled from
history, one from transcripts (the window). A transcript prompt that history does not
hold is also added to the history aggregate: `HistoryIndex` decides that by same text on
the same day, or any history entry within `MATCH_MS`. `Stats.fullYear` is false when
history has nothing for the year; the transcript aggregate then stands in and the "year"
is the window.

`collect()` settles one calendar year before counting and holds both sources to it: the
one given with `--year=YYYY`, otherwise the year of the newest history entry or transcript
file. In the first days of January (`JANUARY_GRACE_DAYS`) it picks the year that just
ended, so a recap run after New Year is not nearly empty. `wrapped.ts` prints how many
prompts each source contributed; ask for that line when someone reports a wrong count.

The data directory is `~/.claude`, or `CLAUDE_CONFIG_DIR` when that is set.

When no transcripts fall in the year, `hasWindow` in `src/template.html` is false and every
slide marked `win: true` is skipped; `derive()` then uses the `none` archetype.

## The Stats object

The `Stats` interface in `src/collect.ts` is the contract between collection and the
page. It holds numbers, local calendar dates, and `Ranked` lists (`label`, `count`)
whose labels come from `src/privacy.ts`. `window` describes the transcript span and
holds the prompt-level counters that only transcripts record (accepted suggestions,
interrupts, permission mode share).

Prompt wording is summarized in `openers` (first word), `repeats` (whole prompts typed
verbatim) and `prompts.lengths` (word-count buckets, bounds in `LENGTH_BUCKETS`; the page's
`lengthLabels` must match). All three are counted in `PromptAgg.add()`, as are `tells`
(flavor words), `questionWords`, and the yes/no and works/still verdict counters.

`sittings` groups prompt timestamps into runs with no gap over `SITTING_GAP_MS`; it also
holds the densest rolling hour. `replies` (content block mix, reply word counts, median
turn time, stock phrases) and `chain` (most tool calls set off by one prompt, tool errors)
are window-scoped.

Transcript parsing is one streaming pass per file. Lines are prefiltered by substring
(`WANTED`) before `JSON.parse`, which skips the bulk of each file. Records are deduplicated
by `uuid`, and token usage by assistant `message.id`.

Hours, weekdays and dates use the local timezone of the machine running the script.

## Insights and the persona

`derive()` adds values that are functions of `Stats` only: active days, streak, busiest
day, peak hour, the book-length comparisons, and the persona.

The persona name is a time-of-day prefix (`timeOfDay()`) plus an archetype. The archetype
is the tool family (`FAMILIES`) whose share of ranked tool calls is highest relative to
`BASELINE`. The baseline shares are a guess at typical usage, not measured data; without
them the shell family would win for nearly everyone. Tune them there if the result feels
wrong across several users. Four trait chips come from thresholds in the same function.

`persona.mix` is the share of prompts in morning, afternoon, evening and night. The page
uses it to weight the four colors of the aura gradient behind the persona card.

## The page

`src/template.html` is one file with three parts: CSS, the inline JSON, and a script.

- Layout: `#stage` is a 9:16 container with `container-type: size`. All sizes are in `cqw`/`cqh` or `em`, so the card scales as a unit.
- Slides: the `slides` array. Each entry has a `theme` (a `.t-*` class setting `--bg`, `--fg`, `--ac`), a `decor` (a `.d-*` background shape set), an `html()` function, and optionally `dur` (seconds), `when()` (skip if false), `style()`.
- Copy structure: `hook(text)` renders the setup, the hero number or chart follows, and `line(i, text)` renders the payoff. Lines that depend on the data pick their wording with a condition.
- Variation: `build(seed)` creates the slide elements. For each slide it draws a theme, decor, hook style (`HOOKS`), line style (`LINES`), layout (`LAYOUTS`) and number animation (`NUMS`) from `mulberry32(seed)`, avoiding the previous slide's choices, and stores them in the module-level `ctx` that `hook()` and `line()` read while `html()` runs. Repeated entries in those arrays are weights. The seed comes from `?seed=` or is random; Replay rebuilds with a new one.
- Hook styles that hold the stage first (`cold`, a full-screen opener, and `guess`, three shuffled candidates from the slide's `guess()` list) set `--base` on the slide, which delays every other reveal and the count-up and extends the slide's duration.
- Bespoke slides: the yes/no slide is a chat (`.chat`), the habits slide is a receipt (`.receipt`).
- Sections: the array runs prompts, time shapes, replies, tools, then persona and summary.
- Reveal order: elements with class `r` animate in when the slide is active, delayed by their `--i`. `toplist()` assigns `--i` in reverse so rank 1 appears last.
- Numbers: `num(value, format)` renders a span that counts up on activation.
- Charts: `toplist()` (ranked, or fixed-order with `plain`), `hoursChart()`, `calendar()`, `miniBars()` (week and month), `mix()` (one segmented bar with a legend). Marks carry `data-tip` for the hover tooltip.
- Navigation: `go(n)`. Auto-advance is driven by the `animationend` of the active progress segment, so pausing the CSS animation pauses the story.

## Adding a stat or a slide

1. Count it in `collect.ts` and add the field to `Stats`. If it is a string, add a label function and allowlist to `privacy.ts` first (see [design-privacy.md](design-privacy.md)).
2. Put any derived value in `derive()`.
3. Add an entry to `slides`. If the number comes from transcripts, use `windowChip()` and set `win: true`.
4. Run `node wrapped.ts` and open `dist/claude-wrapped.html?still=1#N` to check the layout.
