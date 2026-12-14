// Streams every transcript under ~/.claude/projects and reduces it to counts.
// No prompt text, paths, URLs or ids leave this module: labels go through privacy.ts.
import {
  commandLabels, languageLabel, modelLabel, openerLabel, politeCount, projectLabel, questionWordLabel, repeatLabel,
  replyPhraseCounts, slashLabel, tellLabels, toolLabel,
} from "./privacy.ts";
import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";

export interface Ranked { label: string; count: number }

export interface Stats {
  range: { first: string; last: string; days: number };
  sessions: number;
  subagentRuns: number;
  projectCount: number;
  projects: Ranked[];
  // True when prompts/hours/weekdays/days/projects cover the calendar year from history.jsonl.
  // False when history is missing and they only cover the transcript window.
  fullYear: boolean;
  prompts: {
    total: number; slash: number; words: number; longestWords: number; polite: number; questions: number;
    pasted: number; works: number; stillBroken: number;
    yes: number; no: number; oneWord: number;
    lengths: number[]; // prompt counts per bucket, see LENGTH_BUCKETS
  };
  tells: Ranked[];
  questionWords: Ranked[];
  // A sitting is a run of prompts with no gap longer than SITTING_GAP_MS.
  sittings: { count: number; medianMs: number; longestMs: number; peakHourPrompts: number };
  // Window-scoped: what Claude's replies were made of.
  replies: {
    text: number; thinking: number; tools: number; // content block counts
    textWords: number; longestWords: number; medianTurnMs: number; phrases: Ranked[];
  };
  chain: { max: number; errors: number };
  openers: Ranked[];
  repeats: Ranked[];
  slashCommands: Ranked[];
  // Transcripts are pruned by Claude Code, so everything not listed under fullYear only covers this window.
  window: {
    first: string; last: string; days: number; prompts: number; words: number;
    suggested: number; queued: number; images: number; interrupts: number; handsOff: number;
  };
  tokens: { input: number; output: number; cacheRead: number; cacheWrite: number };
  messages: number;
  toolCalls: number;
  tools: Ranked[];
  commands: Ranked[];
  languages: Ranked[];
  models: Ranked[];
  lines: { added: number; removed: number; files: number };
  hours: number[];
  weekdays: number[]; // Monday first
  days: { date: string; prompts: number }[];
  time: {
    agentMs: number; thinkingMs: number; longestTurnMs: number;
    longestSessionMs: number; longestSessionPrompts: number;
  };
  habits: { agents: number; webSearches: number; webFetches: number; compactions: number; skills: number };
}

const notFound = (e: unknown) => (e as { code?: string } | null)?.code === "ENOENT";

async function* readLines(path: string): AsyncGenerator<string> {
  const dec = new TextDecoder();
  let buf = "";
  for await (const chunk of createReadStream(path)) {
    buf += dec.decode(chunk, { stream: true });
    let start = 0, i;
    while ((i = buf.indexOf("\n", start)) >= 0) { yield buf.slice(start, i); start = i + 1; }
    buf = buf.slice(start);
  }
  if (buf) yield buf;
}

async function* walk(dir: string): AsyncGenerator<string> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) yield* walk(p);
    else if (e.name.endsWith(".jsonl")) yield p;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const bump = (m: Map<string, number>, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
const ranked = (m: Map<string, number>, n: number): Ranked[] =>
  [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([label, count]) => ({ label, count }));

// Records worth parsing. Everything else (request blobs, snapshots) is skipped unparsed.
const WANTED = ['"type":"user"', '"type":"assistant"', '"type":"system"'];

export interface CollectResult { stats: Stats; projectNames: string[] }

// Upper word-count bound of each prompt length bucket; one more bucket holds the rest.
// The page labels in template.html (lengthLabels) must match.
export const LENGTH_BUCKETS = [3, 10, 30, 100];
const STILL_BROKEN = /\b(still (not|broken|fails|failing|wrong|the same)|not working|does ?n[o']?t work|same (error|problem|issue))\b/;
const SITTING_GAP_MS = 30 * 60_000;
const JANUARY_GRACE_DAYS = 14;
const YES = new Set(["yes", "y", "yep", "yeah", "yup", "ok", "okay", "sure"]);
const NO = new Set(["no", "nope", "nah"]);
const median = (xs: number[]) => xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : 0;
const SLASH_RE = /^\/([a-z][\w-]*)(\s|$)/i;

// Prompt-level counters, filled either from transcripts or from history.jsonl.
class PromptAgg {
  hours = new Array(24).fill(0);
  weekdays = new Array(7).fill(0);
  days = new Map<string, number>();
  projects = new Map<string, { prompts: number; name: string }>();
  total = 0; slash = 0; words = 0; longestWords = 0; polite = 0; questions = 0;
  pasted = 0; works = 0; stillBroken = 0; yes = 0; no = 0; oneWord = 0;
  tells = new Map<string, number>();
  questionWords = new Map<string, number>();
  times: number[] = [];
  lengths = new Array(LENGTH_BUCKETS.length + 1).fill(0);
  openers = new Map<string, number>();
  repeats = new Map<string, number>();
  slashCommands = new Map<string, number>();

  addSlash(name: string) {
    this.slash++;
    bump(this.slashCommands, slashLabel(name));
  }

  add(text: string, when: Date, projectKey: string, cwd: unknown, pasted = false) {
    this.total++;
    if (pasted) this.pasted++;
    const norm = text.trim().toLowerCase().replace(/[.!?,\s]+$/, "");
    const first = norm.split(/[\s,.:;!?]+/)[0] ?? "";
    const opener = openerLabel(first);
    if (opener) bump(this.openers, opener);
    const repeat = repeatLabel(norm);
    if (repeat) bump(this.repeats, repeat);
    if (first === "works" || norm === "it works") this.works++;
    if (first === "still" || STILL_BROKEN.test(norm)) this.stillBroken++;
    if (YES.has(first)) this.yes++; else if (NO.has(first)) this.no++;
    const q = questionWordLabel(first);
    if (q) bump(this.questionWords, q);
    for (const t of tellLabels(norm)) bump(this.tells, t);
    this.times.push(when.getTime());
    const proj = this.projects.get(projectKey) ?? { prompts: 0, name: "" };
    this.projects.set(projectKey, proj);
    proj.prompts++;
    if (!proj.name && typeof cwd === "string") proj.name = cwd.split(/[\\/]/).filter(Boolean).pop() ?? "";
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    this.words += words;
    if (words > this.longestWords) this.longestWords = words;
    if (words === 1) this.oneWord++;
    let bucket = LENGTH_BUCKETS.findIndex((max) => words <= max);
    if (bucket < 0) bucket = LENGTH_BUCKETS.length;
    this.lengths[bucket]++;
    this.polite += politeCount(text);
    if (text.includes("?")) this.questions++;
    this.hours[when.getHours()]++;
    this.weekdays[(when.getDay() + 6) % 7]++;
    bump(this.days, dayKey(when));
  }

  sittings(): Stats["sittings"] {
    const t = [...this.times].sort((a, b) => a - b);
    const lengths: number[] = [];
    let start = t[0], peak = 0, lo = 0;
    for (let i = 0; i < t.length; i++) {
      if (i > 0 && t[i] - t[i - 1] > SITTING_GAP_MS) { lengths.push(t[i - 1] - start); start = t[i]; }
      while (t[i] - t[lo] > 3_600_000) lo++;
      if (i - lo + 1 > peak) peak = i - lo + 1;
    }
    if (t.length) lengths.push(t[t.length - 1] - start);
    return { count: lengths.length, medianMs: median(lengths), longestMs: lengths.reduce((a, b) => Math.max(a, b), 0), peakHourPrompts: peak };
  }

  timeline(): { date: string; prompts: number }[] {
    const keys = [...this.days.keys()].sort();
    const out: { date: string; prompts: number }[] = [];
    if (!keys.length) return out;
    const end = new Date(keys[keys.length - 1] + "T12:00:00");
    for (const d = new Date(keys[0] + "T12:00:00"); d <= end; d.setDate(d.getDate() + 1)) {
      out.push({ date: dayKey(d), prompts: this.days.get(dayKey(d)) ?? 0 });
    }
    return out;
  }
}

// history.jsonl outlives transcript pruning: one record per submitted prompt.
// One calendar year is counted: the given one, or the year of the newest entry
// (the previous year during the first JANUARY_GRACE_DAYS days of January).
async function readHistory(path: string, year?: number): Promise<PromptAgg> {
  const rows: { display: string; timestamp: number; project: string; pastedContents?: Record<string, unknown> }[] = [];
  try {
    for await (const line of readLines(path)) {
      try { const o = JSON.parse(line); if (typeof o.timestamp === "number" && typeof o.display === "string") rows.push(o); } catch { /* skip */ }
    }
  } catch (e) {
    if (!notFound(e)) throw e;
  }
  const agg = new PromptAgg();
  if (!rows.length) return agg;
  let newest = 0;
  for (const r of rows) if (r.timestamp > newest) newest = r.timestamp;
  const last = new Date(newest);
  let target = year ?? last.getFullYear();
  // Early in January the recap people want is the year that just ended.
  if (year === undefined && last.getMonth() === 0 && last.getDate() <= JANUARY_GRACE_DAYS &&
    rows.some((r) => new Date(r.timestamp).getFullYear() === target - 1)) target--;
  for (const r of rows) {
    const when = new Date(r.timestamp);
    if (when.getFullYear() !== target) continue;
    const slash = SLASH_RE.exec(r.display);
    if (slash) { agg.addSlash(slash[1]); continue; }
    const pasted = r.display.includes("[Pasted") || (!!r.pastedContents && Object.keys(r.pastedContents).length > 0);
    agg.add(r.display, when, String(r.project), r.project, pasted);
  }
  return agg;
}

export async function collect(root: string, historyPath: string, showProjects: boolean, year?: number): Promise<CollectResult> {
  const seen = new Set<string>();
  const usage = new Map<string, { model: string; u: Record<string, number> }>();
  const tools = new Map<string, number>(), commands = new Map<string, number>();
  const languages = new Map<string, number>();
  const win = new PromptAgg();
  const files = new Set<string>();
  const w = { suggested: 0, queued: 0, images: 0, interrupts: 0, handsOff: 0 };
  const rep = { text: 0, thinking: 0, tools: 0, textWords: 0, longestWords: 0 };
  const phrases = new Map<string, number>();
  const turns: number[] = [];
  const chainStats = { max: 0, errors: 0 };
  const lines = { added: 0, removed: 0 };
  const time = { agentMs: 0, thinkingMs: 0, longestTurnMs: 0, longestSessionMs: 0, longestSessionPrompts: 0 };
  const habits = { agents: 0, webSearches: 0, webFetches: 0, compactions: 0, skills: 0 };
  let sessions = 0, subagentRuns = 0, toolCalls = 0, handsOffN = 0;

  // A missing projects directory is not an error: history.jsonl alone still gives a recap.
  const projectDirs = await readdir(root, { withFileTypes: true }).catch((e) => { if (notFound(e)) return []; throw e; });
  for (const proj of projectDirs) {
    if (!proj.isDirectory()) continue;
    for await (const path of walk(`${root}/${proj.name}`)) {
      const sub = path.includes("/subagents/");
      let sessionMs = 0, sessionPrompts = 0, chain = 0;
      for await (const line of readLines(path)) {
        if (!WANTED.some((w) => line.includes(w))) continue;
        // Transcript records are untyped JSON; fields are checked where they are read.
        let o: any;
        try { o = JSON.parse(line); } catch { continue; }
        if (o.uuid) { if (seen.has(o.uuid)) continue; seen.add(o.uuid); }

        if (o.type === "assistant") {
          const msg = o.message ?? {};
          if (!msg.model || msg.model === "<synthetic>") continue;
          if (msg.id && msg.usage) usage.set(msg.id, { model: msg.model, u: msg.usage });
          if (typeof o.thinkingDurationMs === "number") time.thinkingMs += o.thinkingDurationMs;
          for (const c of msg.content ?? []) {
            if (c.type === "thinking") rep.thinking++;
            if (c.type === "text" && typeof c.text === "string") {
              rep.text++;
              if (!sub) {
                const n = c.text.trim().split(/\s+/).filter(Boolean).length;
                rep.textWords += n;
                if (n > rep.longestWords) rep.longestWords = n;
                for (const [label, k] of replyPhraseCounts(c.text)) bump(phrases, label, k);
              }
            }
            if (c.type !== "tool_use") continue;
            toolCalls++; rep.tools++;
            if (!sub) chain++;
            const label = toolLabel(c.name);
            if (label) bump(tools, label);
            const input = c.input ?? {};
            if (c.name === "Bash" && typeof input.command === "string") for (const cmd of commandLabels(input.command)) bump(commands, cmd);
            if ((c.name === "Edit" || c.name === "Write" || c.name === "NotebookEdit") && typeof (input.file_path ?? input.notebook_path) === "string") {
              const fp = input.file_path ?? input.notebook_path;
              bump(languages, languageLabel(fp));
              files.add(fp);
            }
            if (c.name === "Agent" || c.name === "Task") habits.agents++;
            if (c.name === "WebSearch") habits.webSearches++;
            if (c.name === "WebFetch") habits.webFetches++;
            if (c.name === "Skill") habits.skills++;
          }
        } else if (o.type === "system") {
          if (o.subtype === "compact_boundary") habits.compactions++;
          if (o.subtype === "turn_duration" && typeof o.durationMs === "number") {
            time.agentMs += o.durationMs;
            turns.push(o.durationMs);
            sessionMs += o.durationMs;
            if (o.durationMs > time.longestTurnMs) time.longestTurnMs = o.durationMs;
          }
        } else if (o.type === "user") {
          const r = o.toolUseResult;
          if (r && typeof r === "object") {
            if (Array.isArray(r.structuredPatch) && r.structuredPatch.length) {
              for (const h of r.structuredPatch) for (const l of h.lines ?? []) { if (l[0] === "+") lines.added++; else if (l[0] === "-") lines.removed++; }
            } else if (r.type === "create" && typeof r.content === "string") lines.added += r.content.replace(/\n$/, "").split("\n").length;
          }
          const content = o.message?.content;
          const text: string = typeof content === "string" ? content
            : Array.isArray(content) ? content.filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("\n") : "";
          if (Array.isArray(content)) chainStats.errors += content.filter((c: { type: string; is_error?: boolean }) => c.type === "tool_result" && c.is_error).length;
          if (text.startsWith("[Request interrupted")) { w.interrupts++; continue; }
          if (o.origin?.kind !== "human" || o.isMeta || sub) continue;
          if (text.startsWith("<command-")) { win.addSlash(/<command-name>\/?([^<]*)</.exec(text)?.[1] ?? ""); continue; }
          if (text.startsWith("<") || !o.timestamp) continue; // local command output and other wrappers
          sessionPrompts++;
          if (chain > chainStats.max) chainStats.max = chain;
          chain = 0;
          win.add(text, new Date(o.timestamp), proj.name, o.cwd);
          if (o.promptSource === "suggestion_accepted") w.suggested++; else if (o.promptSource === "queued") w.queued++;
          if (o.permissionMode) { handsOffN++; if (o.permissionMode === "bypassPermissions" || o.permissionMode === "auto") w.handsOff++; }
          if (Array.isArray(content)) w.images += content.filter((c: { type: string }) => c.type === "image").length;
        }
      }
      if (chain > chainStats.max) chainStats.max = chain;
      if (sub) subagentRuns++;
      else {
        sessions++;
        if (sessionMs > time.longestSessionMs) time.longestSessionMs = sessionMs;
        if (sessionPrompts > time.longestSessionPrompts) time.longestSessionPrompts = sessionPrompts;
      }
    }
  }

  const tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const models = new Map<string, number>();
  for (const { model, u } of usage.values()) {
    tokens.input += u.input_tokens ?? 0;
    tokens.output += u.output_tokens ?? 0;
    tokens.cacheRead += u.cache_read_input_tokens ?? 0;
    tokens.cacheWrite += u.cache_creation_input_tokens ?? 0;
    bump(models, modelLabel(model));
  }

  w.handsOff = handsOffN ? w.handsOff / handsOffN : 0;
  const history = await readHistory(historyPath, year);
  if (year !== undefined && history.total === 0) throw new Error(`no prompts found in history.jsonl for ${year}`);
  const fullYear = history.total > 0;
  const agg = fullYear ? history : win;
  const days = agg.timeline(), winDays = win.timeline();

  const active = [...agg.projects.values()].sort((a, b) => b.prompts - a.prompts);
  const stats: Stats = {
    range: { first: days[0]?.date ?? "", last: days[days.length - 1]?.date ?? "", days: days.length },
    fullYear,
    window: { first: winDays[0]?.date ?? "", last: winDays[winDays.length - 1]?.date ?? "", days: winDays.length, prompts: win.total, words: win.words, ...w },
    sessions, subagentRuns,
    projectCount: active.length,
    projects: active.slice(0, 5).map((x, i) => ({ label: showProjects && x.name ? x.name : projectLabel(i + 1), count: x.prompts })),
    prompts: { total: agg.total, slash: agg.slash, words: agg.words, longestWords: agg.longestWords, polite: agg.polite, questions: agg.questions,
      pasted: agg.pasted, works: agg.works, stillBroken: agg.stillBroken,
      yes: agg.yes, no: agg.no, oneWord: agg.oneWord, lengths: agg.lengths },
    tells: ranked(agg.tells, 8), questionWords: ranked(agg.questionWords, 5), sittings: agg.sittings(),
    replies: { ...rep, medianTurnMs: median(turns), phrases: ranked(phrases, 6) },
    chain: chainStats,
    openers: ranked(agg.openers, 8), repeats: ranked(agg.repeats, 8), slashCommands: ranked(agg.slashCommands, 6),
    tokens, messages: usage.size, toolCalls,
    tools: ranked(tools, 8), commands: ranked(commands, 8),
    languages: ranked(languages, 8), models: ranked(models, 6),
    lines: { ...lines, files: files.size },
    hours: agg.hours, weekdays: agg.weekdays, days, time, habits,
  };
  return { stats, projectNames: active.map((x) => x.name).filter(Boolean) };
}
