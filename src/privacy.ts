// The only place raw transcript values are turned into strings that may reach the page.
// Anything not on an allowlist here collapses to a generic bucket or is dropped.

const TOOLS = new Set([
  "Bash", "Edit", "Read", "Write", "Grep", "Glob", "WebFetch", "WebSearch", "Agent", "Task",
  "TodoWrite", "NotebookEdit", "Skill", "AskUserQuestion", "REPL", "ToolSearch", "Monitor",
  "EnterPlanMode", "ExitPlanMode", "LSP",
]);
// Harness plumbing: counted in totals, never ranked.
const PLUMBING = new Set(["Poll", "TaskStop", "SubagentHandback", "SendUserFile", "SendMessage", "ListAgents", "searchTools", "describeTool", "SendFeedback"]);

export const MCP_LABEL = "MCP tools";
export const OTHER_TOOLS = "Other tools";

export function toolLabel(name: string): string | null {
  if (PLUMBING.has(name)) return null;
  if (name.startsWith("mcp__")) return MCP_LABEL;
  return TOOLS.has(name) ? name : OTHER_TOOLS;
}

const COMMANDS = new Set([
  "git", "gh", "deno", "node", "npm", "npx", "pnpm", "yarn", "bun", "python", "python3", "pip", "uv",
  "cargo", "rustc", "go", "make", "cmake", "gcc", "clang", "java", "mvn", "gradle", "docker", "kubectl",
  "curl", "wget", "ssh", "grep", "rg", "find", "sed", "awk", "jq", "ls", "cat", "head", "tail", "wc",
  "sort", "diff", "tar", "zip", "unzip", "chmod", "mkdir", "rm", "cp", "mv", "touch", "ps", "kill",
  "sleep", "timeout", "xargs", "tsc", "pytest", "ffmpeg", "convert", "magick", "sqlite3", "psql",
  "systemctl", "which", "file", "stat", "du", "df",
]);

// Heredoc bodies and quoted strings are removed first: a commit message or an inline
// script is not a command, and its lines would otherwise be counted as one.
const HEREDOC = /(<<-?\s*(['"]?)(\w+)\2)([^\n]*)\n[\s\S]*?\n\s*\3\b/g;
const QUOTED = /'[^']*'|"(?:[^"\\]|\\.)*"/g;

export function commandLabels(command: string): string[] {
  const out: string[] = [];
  const bare = command.replace(HEREDOC, " $4").replace(QUOTED, " ");
  for (const seg of bare.split(/&&|\|\||[;|\n]/)) {
    const word = seg.trim().split(/\s+/).find((w) => w && !/^[A-Za-z_][A-Za-z0-9_]*=/.test(w));
    if (!word) continue;
    const base = word.split("/").pop()!;
    if (COMMANDS.has(base)) out.push(base);
  }
  return out;
}

const LANGS: Record<string, string> = {
  ts: "TypeScript", tsx: "TypeScript", mts: "TypeScript", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  py: "Python", rs: "Rust", go: "Go", java: "Java", kt: "Kotlin", swift: "Swift", c: "C", h: "C/C++ headers",
  cpp: "C++", cc: "C++", hpp: "C/C++ headers", cs: "C#", rb: "Ruby", php: "PHP", lua: "Lua",
  sh: "Shell", bash: "Shell", zsh: "Shell", html: "HTML", css: "CSS", scss: "CSS", svg: "SVG",
  md: "Markdown", json: "JSON", jsonc: "JSON", yaml: "YAML", yml: "YAML", toml: "TOML", xml: "XML",
  sql: "SQL", txt: "Plain text", csv: "CSV", glsl: "GLSL", wgsl: "WGSL", ino: "Arduino", cmake: "CMake",
};
export const OTHER_LANG = "Other";

export function languageLabel(filePath: string): string {
  const name = filePath.split("/").pop() ?? "";
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  return Object.hasOwn(LANGS, ext) ? LANGS[ext] : OTHER_LANG;
}

const MODEL_RE = /^claude-(fable|opus|sonnet|haiku|mythos)-(\d+)(?:-(\d{1,2}))?(?:-|$)/;
// Older ids put the version first, as in claude-3-5-sonnet-20241022.
const MODEL_RE_OLD = /^claude-(\d+)(?:-(\d{1,2}))?-(opus|sonnet|haiku)(?:-|$)/;
export const OTHER_MODEL = "Other model";

// The client a prompt was sent from, read from a transcript record's entrypoint field.
// Only "cli", "sdk-cli", "sdk-ts" and "t3-code" have been seen in real data; the editor,
// desktop and web patterns are guesses at how those clients name themselves. App names are
// never shown: anything unrecognized is "Other apps".
export const SURFACES = ["Terminal", "Editor", "Desktop app", "Scripts", "SDK apps", "Web and mobile", "Other apps"];
export function surfaceLabel(entrypoint: unknown): string | null {
  if (typeof entrypoint !== "string" || !entrypoint) return null;
  const e = entrypoint.toLowerCase();
  if (e === "cli") return "Terminal";
  if (e === "sdk-cli") return "Scripts";
  if (e.startsWith("sdk-")) return "SDK apps";
  if (/vscode|jetbrains|intellij|\bide\b|zed|cursor|editor/.test(e)) return "Editor";
  if (/desktop/.test(e)) return "Desktop app";
  if (/web|mobile|remote|ios|android/.test(e)) return "Web and mobile";
  return "Other apps";
}

export function modelLabel(id: string): string {
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const m = MODEL_RE.exec(id);
  if (m) return `${cap(m[1])} ${m[2]}${m[3] ? "." + m[3] : ""}`;
  const o = MODEL_RE_OLD.exec(id);
  if (o) return `${cap(o[3])} ${o[1]}${o[2] ? "." + o[2] : ""}`;
  return OTHER_MODEL;
}

// First word of a prompt, shown only when it is a generic verb. Values are the display form.
const OPENERS: Record<string, string> = Object.fromEntries([
  "add", "do", "run", "update", "make", "fix", "check", "use", "save", "implement", "deploy", "remove", "create",
  "analyze", "research", "explain", "show", "write", "build", "move", "start", "continue", "try", "consider",
  "suggest", "keep", "change", "test", "find", "list", "read", "review", "refactor", "rename", "delete", "revert",
  "commit", "push", "install", "debug", "compare", "summarize", "describe", "plan", "verify", "look", "investigate",
  "replace", "convert", "generate", "set", "put", "give", "tell", "help", "go", "stop", "undo", "retry", "restart",
].map((w) => [w, w]));
OPENERS.lets = "let's";
OPENERS["let's"] = "let's";

export function openerLabel(word: string): string | null {
  // Own keys only: a prompt that starts with "constructor" must not hit Object.prototype.
  return Object.hasOwn(OPENERS, word) ? OPENERS[word] : null;
}

// Whole prompts that are generic enough to quote. Anything else is never shown,
// however often it was typed, because repeated prompts often name hosts or projects.
const REPEATS = new Set([
  "yes", "y", "no", "ok", "okay", "continue", "go", "go ahead", "proceed", "do it", "fix it", "run it", "build it",
  "add it", "implement it", "test it", "try again", "retry", "again", "status", "works", "it works", "done", "next",
  "whats next", "what's next", "commit", "push", "deploy", "run tests", "run the tests", "run all tests",
  "update docs", "update the docs", "update all docs", "thanks", "implement", "fix", "explain", "why", "undo",
  "revert", "stop", "check again", "looks good", "lgtm", "perfect", "nice", "good",
  "still broken", "not working", "same error",
]);

export function repeatLabel(normalized: string): string | null {
  return REPEATS.has(normalized) ? normalized : null;
}

const SLASH = new Set([
  "rewind", "model", "clear", "resume", "login", "logout", "mcp", "skills", "usage", "effort", "compact", "plan",
  "memory", "status", "fast", "stats", "init", "permissions", "help", "config", "cost", "review", "agents",
  "doctor", "context", "export", "hooks", "ide", "loop", "schedule", "btw", "rc", "remote-control", "vim",
  "add-dir", "bug", "release-notes", "todos", "output-style", "statusline", "simplify", "code-review",
  "security-review", "reload-skills", "terminal-setup",
]);
export const CUSTOM_SLASH = "Custom commands";

export function slashLabel(name: string): string {
  const n = name.replace(/^\//, "").toLowerCase();
  return SLASH.has(n) ? "/" + n : CUSTOM_SLASH;
}

// Flavor words worth ranking when they show up in prompts. Fixed list, counted once per prompt.
const TELLS = [
  "carefully", "again", "still", "actually", "instead", "simple", "properly", "exactly", "think", "ultrathink",
  "maybe", "quickly", "obviously", "hmm", "wtf", "sorry", "nice", "great", "perfect", "wrong", "broken", "ugly",
  "better", "faster", "weird", "strange", "annoying", "clean", "minimal", "everything",
];
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordRe = (words: string[], flags: string) => new RegExp("\\b(" + words.map(escapeRe).join("|") + ")\\b", flags);
// Built on first use so that extendAllowlists() can add words first.
let tellRe: RegExp | null = null;

export function tellLabels(normalized: string): Set<string> {
  tellRe ??= wordRe(TELLS, "g");
  return new Set(normalized.match(tellRe) ?? []);
}

// Counted, never shown: how often a prompt says please or thanks.
const POLITE = ["please", "thanks", "thank you", "thx"];
let politeRe: RegExp | null = null;

export function politeCount(text: string): number {
  politeRe ??= wordRe(POLITE, "gi");
  return text.match(politeRe)?.length ?? 0;
}

const QWORDS = new Set(["why", "what", "how", "when", "where", "which", "who", "can", "is", "does", "should", "are"]);
export const questionWordLabel = (word: string): string | null => (QWORDS.has(word) ? word : null);

// Stock phrases in Claude's replies. Only these labels are ever reported, never reply text.
const REPLY_PHRASES: [string, RegExp][] = [
  ["You're absolutely right", /you're absolutely right/gi],
  ["You're right", /you're right/gi],
  ["Good catch", /good catch/gi],
  ["Great question", /(great|good) question/gi],
  ["I apologize", /i apologize|my apologies|sorry about that/gi],
  ["My mistake", /my (mistake|bad)|i was wrong/gi],
  ["Fixed", /^fixed\b/gim],
  ["Done", /^done\b/gim],
  ["Found it", /found (it|the (bug|issue|problem|cause))/gi],
  ["The root cause", /root cause/gi],
];
const CURLY_APOSTROPHE = String.fromCharCode(8217);

export function replyPhraseCounts(text: string): [string, number][] {
  const t = text.replaceAll(CURLY_APOSTROPHE, "'");
  const out: [string, number][] = [];
  for (const [label, re] of REPLY_PHRASES) {
    const n = t.match(re)?.length ?? 0;
    if (n) out.push([label, n]);
  }
  return out;
}

export const projectLabel = (rank: number) => `Project ${rank}`;

const ALLOWED = new Set<string>([
  ...TOOLS, ...COMMANDS, ...Object.values(LANGS), MCP_LABEL, OTHER_TOOLS, OTHER_LANG, OTHER_MODEL, ...SURFACES,
  ...TELLS, ...QWORDS, ...REPLY_PHRASES.map((p) => p[0]),
  ...Object.values(OPENERS), ...REPEATS, ...[...SLASH].map((s) => "/" + s), CUSTOM_SLASH,
]);
// Personal additions to the allowlists, read by build.ts from wrapped.local.json.
// Everything listed there can appear on the page, so the file stays out of git.
export interface LocalWords {
  commands?: string[]; // binary names to rank among shell commands
  languages?: Record<string, string>; // file extension -> label
  openers?: Record<string, string>; // first word of a prompt -> label shown
  repeats?: string[]; // whole prompts that may be quoted
  tells?: string[]; // flavor words to rank
  polite?: string[]; // extra please/thanks words, counted only
}

const LOCAL_KEYS = ["commands", "languages", "openers", "repeats", "tells", "polite"];

function localWord(value: unknown, where: string): string {
  // Paths, URLs and addresses are refused so a careless entry cannot put one on the page.
  if (typeof value !== "string" || !value.trim() || value.length > 40 || /[\/\\@:<>]/.test(value)) {
    throw new Error(`wrapped.local.json: ${where} must be a short word or phrase without / \\ @ : < >`);
  }
  return value.trim();
}

export function extendAllowlists(local: LocalWords): number {
  if (!local || typeof local !== "object" || Array.isArray(local)) throw new Error("wrapped.local.json: expected an object");
  for (const k of Object.keys(local)) if (!LOCAL_KEYS.includes(k)) throw new Error(`wrapped.local.json: unknown key "${k}"`);
  let n = 0;
  const list = (key: keyof LocalWords) => {
    const v = local[key] ?? [];
    if (!Array.isArray(v)) throw new Error(`wrapped.local.json: "${key}" must be a list`);
    return v.map((x) => localWord(x, key).toLowerCase());
  };
  const map = (key: keyof LocalWords) => {
    const v = local[key] ?? {};
    if (typeof v !== "object" || Array.isArray(v)) throw new Error(`wrapped.local.json: "${key}" must be an object`);
    return Object.entries(v).map(([k, label]) => [localWord(k, key).toLowerCase(), localWord(label, key)]);
  };
  for (const c of list("commands")) { COMMANDS.add(c); ALLOWED.add(c); n++; }
  for (const [ext, label] of map("languages")) { LANGS[ext.replace(/^\./, "")] = label; ALLOWED.add(label); n++; }
  for (const [word, label] of map("openers")) { OPENERS[word] = label; ALLOWED.add(label); n++; }
  for (const r of list("repeats")) { REPEATS.add(r); ALLOWED.add(r); n++; }
  for (const t of list("tells")) { if (!TELLS.includes(t)) TELLS.push(t); ALLOWED.add(t); n++; }
  for (const p of list("polite")) { if (!POLITE.includes(p)) POLITE.push(p); n++; }
  tellRe = null; politeRe = null;
  return n;
}

const PATTERNS = [
  /^\d{4}-\d{2}-\d{2}$/, // local calendar date
  /^(Fable|Opus|Sonnet|Haiku|Mythos) \d+(\.\d+)?$/,
  /^Project \d+$/,
];

// Stops the run if any string in the collected stats did not come from an allowlist,
// or if a known-sensitive needle (home path, user name) appears in any string value.
// Object keys are not checked: they are written in collect.ts, not read from data.
export function audit(stats: unknown, needles: string[], extraAllowed: Set<string> = new Set()): void {
  const bad: string[] = [];
  const hits: string[] = [];
  const lowered = needles.filter((n) => n.length >= 3).map((n) => n.toLowerCase());
  const walk = (v: unknown, path: string) => {
    if (typeof v === "string") {
      // An empty string is how a missing date is written (no transcripts in the year).
      if (v !== "" && !ALLOWED.has(v) && !extraAllowed.has(v) && !PATTERNS.some((p) => p.test(v))) bad.push(path);
      const low = v.toLowerCase();
      // Not a leak: a needle that is itself an allowlisted word (a user called "max" or "git"),
      // or a project name the user asked to show (extraAllowed; a folder name cannot hold a path).
      if (!ALLOWED.has(v) && !extraAllowed.has(v) && lowered.some((n) => low.includes(n))) hits.push(path);
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  };
  walk(stats, "stats");
  if (bad.length) throw new Error(`privacy audit: non-allowlisted strings at ${bad.slice(0, 10).join(", ")}`);
  if (hits.length) throw new Error(`privacy audit: the home path or user name appears at ${hits.slice(0, 10).join(", ")}`);
}
