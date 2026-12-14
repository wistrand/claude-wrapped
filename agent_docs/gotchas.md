# Gotchas and findings

Traps in the Claude Code data files and in the page. Observed on the data present when
this was written; the file formats are undocumented and may change between Claude Code versions.

## Contents
- Data traps
- Runtime traps
- Page traps
- Findings

## Data traps

- **Transcripts are pruned.** Claude Code deletes session files after `cleanupPeriodDays` (see its settings docs) and leaves empty project directories behind. Never present a transcript-derived number as a full-year number.
- **One assistant message spans several lines.** Each content block is its own record, and every record repeats the same `message.usage`. Summing usage per line overcounts. Usage is keyed by `message.id` in `collect.ts`.
- **Most of a transcript's bytes are not conversation.** Record types such as `api-request-blob` hold request copies. The `WANTED` substring prefilter skips them without parsing; removing it makes the run several times slower.
- **`<synthetic>` is a model id.** It marks locally generated assistant records (errors, interrupts). They carry no usage and are skipped.
- **Not every `user` record is a prompt.** Tool results, meta records and task notifications share the type. A typed prompt has `origin.kind === "human"`. Slash commands arrive wrapped in `<command-...>` tags, and local command output in other tags.
- **Interrupts are user records.** Their text starts with "[Request interrupted". They are counted before the human-origin check because they do not carry it (inferred from the counts, not from documentation).
- **`turn_duration` includes waiting.** One recorded turn lasted over half a day, presumably waiting on a background task or a permission prompt. Total agent time is therefore an upper bound, and "longest turn" is collected but not shown.
- **`history.jsonl` entries are display strings.** Pasted content appears as a placeholder, so word counts undercount pastes. Slash commands start with "/", but so do pasted absolute paths; `SLASH_RE` in `collect.ts` tells them apart. The `project` field is an absolute path and must not reach `Stats`.
- **Shell commands contain text that is not a command.** Commit messages, inline scripts and heredocs have lines that start with words like "make" or "find". `commandLabels()` strips heredoc bodies and quoted strings before splitting; the counts are still an estimate.
- **Lookup tables keyed by user text need own-key checks.** A prompt starting with "constructor" or a file ending in ".toString" would otherwise return a function from `Object.prototype` and put a non-string label into the stats. `openerLabel()` and `languageLabel()` use `Object.hasOwn`.
- **Do not spread a data-sized array into `Math.max`.** History can hold hundreds of thousands of rows, which exceeds the argument limit. Use a loop or `reduce`.
- **Subagent transcripts are separate files** under a `subagents/` directory inside a session directory. They count toward tokens and tools but not sessions or prompts.
- **Resumed sessions may repeat records** (inferred, not confirmed). Records are deduplicated by `uuid` across all files to be safe.

- **`history.jsonl` only holds prompts typed in the terminal.** Sessions run from an editor extension or the desktop app leave transcripts but no history rows. A user reported "21 prompts" because history was preferred whenever it had any rows; transcript prompts are now merged in.
- **The merge can count a prompt twice.** History and transcript are matched by text or by time (`MATCH_MS`), not by an id. A prompt that was queued for a while and also contained a paste matches on neither. On the author's data about 2% of window prompts were unmatched; how many of those are double counts is not known.
- **Never filter one source by year and not the other.** Transcripts once ignored `--year`, so a 2025 recap showed this month's tool counts.

- **The client is in `entrypoint`, and most values are unverified.** `cli`, `sdk-cli` (`claude -p`), `sdk-ts` and `t3-code` have been seen. The editor, desktop and web patterns in `surfaceLabel()` are guesses; a wrong guess lands in "Other apps", never as a raw name on the page. The surface card was only tested with rewritten fixtures. `history.jsonl` has no client field, so the split is window-only.

## Runtime traps

- **Node strips types; it does not compile.** Syntax that needs code generation (enums, namespaces, parameter properties, decorators) is a load-time error. Keep to type annotations, interfaces and `import type`.
- **Imports need the `.ts` extension** and `package.json` must keep `"type": "module"`, or the top-level `await` in `wrapped.ts` fails.
- **There are no Node type definitions installed.** An editor may flag `node:fs` imports and `process`; the script still runs. Do not add `@types/node` to silence it without asking.
- **Paths are resolved from the script, not the working directory.** `here()` in `wrapped.ts` builds them from `import.meta.url`, so the tool works when started from another directory.

## Page traps

- **The inline JSON must not contain "<".** `wrapped.ts` escapes every one; a label containing a closing script tag or a comment opener would otherwise break the data block.
- **Navigating while paused must unpause.** Paused reveal animations sit at their invisible first frame, so `go()` calls `setPaused(false)`.
- **A slide that reads transcript stats must set `win: true`.** Without it the page crashes or shows zeros for a user whose transcripts were all pruned.
- **`String.replace` with a string replacement expands `$` patterns.** `wrapped.ts` passes a function so the JSON is inserted as is.
- **Header chrome takes its color from the active slide.** `go()` copies the slide's `--fg` into `--chrome` on the stage. A new theme needs a `--fg` that contrasts with its `--bg`, or the progress bar disappears.
- **Do not name a top-level binding `top`, `name`, `status` or `history` in the page script.** They collide with `window` properties in a classic script; `const top` is a SyntaxError that leaves the page blank.
- **A blank page means a script error.** Run headless Chrome with `--dump-dom` and count `<section class="slide` to confirm slides were built.
- **Do not add a layout that reorders a slide's children.** Many slides read as one sentence across lead, number and lead ("Claude was on the clock for / 124 hours"). A reversed layout was tried and scrambled them.
- **A layout bug may only show under some seeds.** Hook, line and layout variants combine freely, so a slide that fits as `center` can overflow as `tilt` with a `marquee` hook. Reproduce with `?still=1&seed=K#N`.
- **Full-bleed variants assume the slide's side padding.** `.hk-marquee` and `.ln-banner` use a negative margin equal to it; change both together.
- **Auto-advance depends on the `fill` animation.** With `?still=1` or reduced motion there is no auto-advance by design.

## Findings

### The first version covered only six weeks

- **Symptom:** the story opened with a date range of about 46 days for a user with over a year of usage.
- **Diagnosis:** transcript pruning. About half of the project directories were empty.
- **Fix:** prompt-level stats now come from `history.jsonl`; transcript-derived slides carry a chip naming the window.
- **Takeaway:** the window chip invariant in CLAUDE.md.
