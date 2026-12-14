# Claude Wrapped

A year-in-review page for your Claude Code usage, in the style of a music streaming
year-end recap: a tap-through story of full-screen cards, one headline number per card,
ending in a personality type and a summary card you can screenshot.

It reads your local Claude Code data and writes one self-contained HTML file. Nothing is
uploaded, and the page makes no network requests.

[![Four sample cards: a big prompt count, top opening verbs, a yes/no chat, and a personality type](docs/screenshot.png)](https://wistrand.github.io/claude-wrapped/)

Project page: <https://wistrand.github.io/claude-wrapped/>. The cards in the screenshot
use made-up numbers.

## Quick start

Requires [Node.js](https://nodejs.org) 22.18 or newer. Nothing to install: there are no
dependencies and no compile step. Node runs the TypeScript sources directly.

```bash
git clone https://github.com/wistrand/claude-wrapped.git
cd claude-wrapped
node wrapped.ts
xdg-open dist/claude-wrapped.html    # or open the file in any browser
```

The recap covers the calendar year of your most recent activity (the year that just ended,
if you run it in the first two weeks of January). It reads `~/.claude`, or the directory in
`CLAUDE_CONFIG_DIR` if you set one. For another year:

```bash
node wrapped.ts --year=2025
```

Tap or click the right side to go forward and the left side to go back. Hold to pause.
Arrow keys and space also work, and `P` toggles pause.

## What it shows

- Prompts, active days, peak hour, a calendar of the year and your longest streak.
- How you prompt: favorite opening verbs, the phrases you repeat word for word, prompt length, questions, pastes and slash commands.
- How many projects you worked in and how your prompts were split between them.
- Time shapes: your week, your year month by month, your longest sitting without a break.
- Replies: what Claude's answers are made of, words written per word you typed, its stock phrases.
- Output tokens, tool chains set off by a single prompt, top tools, top shell commands, languages edited, lines added and removed.
- Where your prompts came from (terminal, editor, desktop app, scripts), shown only if you used more than one.
- Agent working time, models used, and habits such as web lookups and interrupted answers.
- A personality type derived from when you prompt and which tools your sessions lean on.

## Privacy

The page contains counts and labels from fixed allowlists. It never contains free-form
prompt text, file paths, URLs, command arguments, session ids or account details. The one
place a prompt is quoted is the "on repeat" card, and only when the whole prompt exactly
matches a generic phrase on a list in the source, such as "yes" or "run all tests". Project names are
replaced with "Project 1", "Project 2" and so on. To show real folder names (for a page
you do not plan to share):

```bash
node wrapped.ts --show-projects
```

The run stops with an error if any string outside the allowlists reaches the output.

## Local words

The built-in allowlists are deliberately generic. To rank a command, language, opening
verb, repeated prompt or flavor word they do not know, copy
`wrapped.local.example.json` to `wrapped.local.json` and edit it:

| Key         | Type               | Effect                                                   |
|-------------|--------------------|----------------------------------------------------------|
| `commands`  | list               | binary names ranked among top shell commands             |
| `languages` | extension to label | file types ranked among languages                        |
| `openers`   | word to label      | first words ranked as opening moves                      |
| `repeats`   | list               | whole prompts that may be quoted on the "on repeat" card |
| `tells`     | list               | flavor words ranked on the "tell" card                   |
| `polite`    | list               | extra please/thanks words in your language, counted only |

Every word you add can appear on the page, so do not list anything you would not
share. Entries containing `/ \ @ : < >` are rejected. The file is ignored by git.

## Why some numbers only cover recent weeks

Claude Code deletes session transcripts after a retention period (`cleanupPeriodDays` in
`~/.claude/settings.json`, 30 days unless you change it). Token, tool, code and model
numbers come from transcripts, so they cover only what is still on disk; the page marks
those cards with the window they cover. Prompt counts and the calendar come from
`~/.claude/history.jsonl`, which keeps the whole year but only holds prompts typed in
the terminal. Prompts sent from an editor extension or the desktop app are counted from
transcripts, so for those the retention window applies too. Raising `cleanupPeriodDays` makes
next year's recap cover more.

## Output

| File                       | Contents                                   |
|----------------------------|--------------------------------------------|
| `dist/claude-wrapped.html` | the page, self-contained                   |
| `dist/stats.json`          | the same numbers the page embeds, readable |

`dist/` is ignored by git because the numbers are personal.

## License

Apache License 2.0. See [LICENSE](LICENSE).

## Trademarks

This is an independent, unofficial project. It is not affiliated with, endorsed by, or
sponsored by Anthropic or Spotify. "Claude" and "Claude Code" are trademarks of Anthropic,
PBC. "Spotify" and "Spotify Wrapped" are trademarks of Spotify AB. The names are used only
to describe what the tool reads and the format it borrows from. The page uses its own
colors and system fonts and no logos or artwork from either company.
