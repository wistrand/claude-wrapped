# Privacy design

## Contents
- Threat
- Rule
- Label functions
- The audit
- Project names
- What is deliberately not shown

## Threat

The page is made to be screenshotted and shared. Transcripts contain prompts, source
code, file paths, URLs, hostnames, account ids and the names of private projects. Any
free-form string copied from them can leak one of those.

## Rule

Only numbers and allowlisted labels cross from `collect.ts` into `Stats`. A raw value
is either mapped to a known label, collapsed into a generic bucket, or dropped.

Prompt and reply text is inspected only to count things: words, question marks, and
matches against the fixed lists in `src/privacy.ts`. The text itself is never stored.

## Label functions

All in `src/privacy.ts`.

| Function          | Input                    | Unknown input becomes                                                  |
|-------------------|--------------------------|------------------------------------------------------------------------|
| `toolLabel()`     | tool name                | "Other tools"; MCP tools share one label; harness plumbing is unranked |
| `commandLabels()` | Bash command string      | dropped (only the binary name is kept, and only if allowlisted)        |
| `languageLabel()` | file path                | "Other" (only the extension is looked at)                              |
| `modelLabel()`    | model id                 | "Other model"                                                          |
| `projectLabel()`  | rank                     | n/a, always "Project N"                                                |
| `openerLabel()`   | first word of prompt     | dropped (only generic verbs are ranked)                                |
| `repeatLabel()`   | whole prompt, normalized | dropped (only phrases in `REPEATS` are ever quoted)                    |
| `slashLabel()`    | slash command name       | "Custom commands" (custom command names can name private tooling)      |

Prompt and reply wording is also reduced to fixed labels: `tellLabels()` (flavor words in
prompts), `questionWordLabel()`, and `replyPhraseCounts()` (stock phrases in Claude's
replies). Each matches against a fixed list and reports only the list entry.

MCP tool names are collapsed because they embed server names, which can identify an
employer or a private service. Skill names are counted, not listed, for the same reason.

## The audit

`audit()` walks every string in `Stats` and throws unless it is in an allowlist, matches
one of `PATTERNS` (dates, model labels, "Project N"), or is in the `extraAllowed` set.
It also checks every string value for the home directory path and the user name. Object
keys are not checked (they come from code), and a value that is itself an allowlisted word
does not count as a hit, so a user named after a common word does not stop the run.
Project names passed as `extraAllowed` are also exempt: with `--show-projects` the user
asked for them, and a folder name cannot contain a path.

It runs on `Stats` before `derive()`, so persona names and copy, which are code constants
in `insights.ts` and `template.html`, are not subject to it.

Because the audit checks membership instead of a blocklist, a new string-valued stat
stops the run until its labels are registered. That is intended.

## Local words

`wrapped.ts` reads an optional `wrapped.local.json` and passes it to `extendAllowlists()`
before collection starts. It adds entries to the command, language, opener, repeat, tell
and polite lists and registers the resulting labels with the audit. Keys and shape are
the `LocalWords` interface.

This is the one place a user-chosen string can reach the page, so:

- `localWord()` rejects anything long or containing path, URL or address characters.
- Unknown keys throw, so a typo does not silently do nothing.
- The file is gitignored. The built-in lists stay generic so the public source says nothing about any one user.
- The home path and user name check in `audit()` still applies to the final output.

The tell and polite regexes are built on first use; `extendAllowlists()` resets them. Call
it before any label function, or the additions are ignored for those two.

## Client names

`surfaceLabel()` maps a record's `entrypoint` to one of `SURFACES`. Never pass the raw value
through: it can be the name of a third-party app.

## Project names

Hidden by default: `collect()` emits `projectLabel(rank)`. With `--show-projects` it emits
the last path segment of the project directory, and `wrapped.ts` passes those names to the
audit as `extraAllowed`. The page shows a note about hidden names only in the default mode
(`namedProjects` in the inline data).

## What is deliberately not shown

- Cost. `cost-state` records exist in only some session files, so a total would be wrong, and a spend figure is not something to share by accident.
- Domains fetched or searched, branch names, skill names, MCP server names.
- Any quote of a prompt outside the `REPEATS` allowlist, including "your longest prompt". The most-repeated prompts in real data include deploy targets and project phases, so ranking repeats without the allowlist leaks hostnames.
- Free vocabulary ("your most used words"). Word frequency surfaces project and product names.
