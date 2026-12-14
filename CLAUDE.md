Guidance for agents working in this repo. Read this first, then the relevant
file in `agent_docs/`.

## What this is

A Node script (TypeScript, run directly through Node's type stripping) that reduces
local Claude Code data to privacy-safe counts and inlines them into one self-contained
HTML story page (a year-end recap in the style of Spotify Wrapped).

```
~/.claude/projects/**/*.jsonl ─┐
~/.claude/history.jsonl ───────┴─> collect ─> audit ─> derive ─> template ─> dist/claude-wrapped.html
```

## Layout

| Path                  | Role                                                                                                            |
|-----------------------|-----------------------------------------------------------------------------------------------------------------|
| `wrapped.ts`          | entry point: runs the pipeline and writes `dist/`                                                               |
| `src/collect.ts`      | streams transcripts and history, reduces them to the `Stats` object                                             |
| `src/privacy.ts`      | allowlists that turn raw values into labels, plus the output `audit()`                                          |
| `src/insights.ts`     | derived story beats: comparisons, streaks, the persona                                                          |
| `src/template.html`   | the page: CSS, slide definitions and navigation, one file                                                       |
| `agent_docs/`         | deep dives (linked below)                                                                                       |
| `wrapped.local.json`  | optional personal allowlist additions, gitignored; `wrapped.local.example.json` shows the shape                 |
| `docs/screenshot.png` | README image: the sample cards section of `docs/index.html`, retaken by hand when it changes                    |
| `docs/og.png`         | 1200x630 link preview image named by the social meta tags in `docs/index.html`; sample numbers, retaken by hand |
| `docs/favicon.svg`    | site icon; the story page inlines the same drawing as a data URI in `src/template.html`                         |
| `docs/index.html`     | hand-written project page for humans (GitHub Pages); sample numbers only                                        |
| `dist/`               | generated page, gitignored                                                                                      |

## Commands

```bash
node wrapped.ts                    # write dist/claude-wrapped.html with project names hidden
node wrapped.ts --show-projects    # same, with real project folder names
node wrapped.ts --year=2025        # a specific calendar year instead of the latest
```

There are no tests. To check a slide visually, open
`dist/claude-wrapped.html?still=1#N`: `still` skips animations and auto-advance, `#N`
opens slide N. Add `&seed=K` to pin the random variants; without it every load and
every Replay looks different. That URL also works with a headless browser screenshot.
Check a new slide under at least two seeds.

## Docs

- [agent_docs/architecture.md](agent_docs/architecture.md): the pipeline, the `Stats` shape, how slides are defined. Read before adding a stat or a slide.
- [agent_docs/design-privacy.md](agent_docs/design-privacy.md): what may reach the page and how the allowlists and audit enforce it. Read before touching `privacy.ts` or adding any string-valued stat.
- [agent_docs/gotchas.md](agent_docs/gotchas.md): traps in the Claude Code data files, the Node runtime and the page. Skim before changing `collect.ts` or the page script.
- [agent_docs/research-wrapped-style.md](agent_docs/research-wrapped-style.md): how Spotify Wrapped presents data and which of those techniques the page uses. Read before changing copy, pacing or visuals.

## Invariants

- Never put prompt text, file paths, URLs, command arguments, ids or account details into `Stats`. The only prompt text allowed is a whole prompt that exactly equals an entry of `REPEATS` in `src/privacy.ts`.
- Every string in `Stats` that originates from user data must be produced by a label function in `src/privacy.ts`.
- Always run `audit()` on the collected stats before anything is written. Never weaken it to make a run pass; extend an allowlist instead.
- Never read, stat or list user files outside the Claude config directory (`~/.claude`, or `CLAUDE_CONFIG_DIR`). The only other inputs are the repo's own files and `wrapped.local.json`. Paths found in the data are text to classify, never locations to visit: no probing project folders, no `.git` lookups, no running `git`.
- Project names stay hidden unless `--show-projects` is passed.
- The page must stay self-contained: no external fonts, scripts, images or requests.
- A slide whose numbers come from transcripts must carry the window chip (`windowChip()` in `src/template.html`) and set `win: true`, because transcripts cover only the retention window and may be absent entirely.
- Never commit `dist/` or `wrapped.local.json`.
- TypeScript must stay erasable, because Node strips types and does not compile: no enums, namespaces, parameter properties or decorators. Imports keep the `.ts` extension, and type-only imports use `import type`.
- Keep the built-in allowlists generic. A word that only one person would type (a host, a product, a niche tool, a non-English phrase) belongs in `wrapped.local.json`, not in `src/privacy.ts`.
- Never put real usage numbers or screenshots of a real page in `docs/` or the README. Use made-up sample values and say so.

## Conventions

- Node and TypeScript with no dependencies and no compile step. Never add a package, a bundler or a `tsc` step without asking.
- Only `node:` built-in modules may be imported besides the project's own files.
- There is no formatter, linter or test setup. Do not add or run one without asking.
- Page copy is second person, short, and specific to the number on the slide. No em dashes or emojis.
- Every slide has a hook (`hook()`: a teasing setup, revealed first) and a line (`line()`: the payoff, revealed after the number). Never hard-code how either looks: `build()` picks the hook style, line style, layout, theme and number animation per slide from a seeded random stream.
- A slide that needs a fixed look sets `fixed` (theme and decor) or `calm` (no hook or layout variation). Use them only for dense or bespoke slides.
- A line must stay true for any user's data. Branch on the number when the joke depends on it (see the yes/no and month slides).
- The page uses its own palette and system fonts. Do not copy Spotify's logo, typeface or brand colors.

## Documentation Style

- Markdown links for doc references you want an agent to follow, not backticks.
  Backticks are fine for source paths in tables and inline code. Align table columns.
- No AI-isms (no "powerful", "seamlessly", "leverage", rule-of-three, "not just
  X but Y"). No em dashes or emojis in project copy. State the point directly.
- Concise; assume the agent is competent. Add only what it can't infer (project
  names, rules, constraints, and the why). Cut explanations of general concepts.
- State each rule on its own line as always/never; a rule buried mid-paragraph gets skipped.
- Mark inferred claims and open questions; don't present a guess as a fact.
- Name constants and where they live instead of copying their values into docs.
- Keep this file the routing entry point; move subsystem detail into agent_docs/.
