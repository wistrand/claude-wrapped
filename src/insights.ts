// Turns raw counts into the story beats: comparisons, superlatives and the persona.
// Every string here is a code constant; nothing is derived from transcript text.
import type { Stats } from "./collect.ts";

// Rough conversions used for comparisons. Shown to the reader as approximations.
const WORDS_PER_TOKEN = 0.75;
const NOVEL_WORDS = 90_000;
const WAR_AND_PEACE_WORDS = 587_000;

const FAMILIES: Record<string, string[]> = {
  shell: ["Bash", "REPL"],
  edit: ["Edit", "Write", "NotebookEdit"],
  read: ["Read", "Grep", "Glob"],
  web: ["WebSearch", "WebFetch"],
  delegate: ["Agent", "Task"],
};
// Assumed share of tool calls for a typical user (a guess, not measured). The persona
// goes to the family with the highest share relative to this baseline, so Bash does
// not win by volume alone.
const BASELINE: Record<string, number> = { shell: 0.5, edit: 0.25, read: 0.2, web: 0.04, delegate: 0.01 };

const ARCHETYPES: Record<string, { name: string; line: string }> = {
  shell: { name: "Shell Whisperer", line: "You would rather run it than read about it. Most of your requests ended on a command line." },
  edit: { name: "Builder", line: "Files changed when you showed up. Edits and writes filled your sessions." },
  read: { name: "Detective", line: "You read the code before touching it, and Claude followed your leads." },
  web: { name: "Researcher", line: "You sent Claude to the web more than most. Sources first, code second." },
  delegate: { name: "Conductor", line: "You handed the work to subagents and kept the big picture." },
  // No tool data, for example when every transcript has been pruned.
  none: { name: "Regular", line: "The transcripts are gone, but the prompt history says you kept showing up." },
};

function timeOfDay(hour: number): string {
  if (hour >= 22 || hour <= 4) return "Night Owl";
  if (hour <= 10) return "Early Bird";
  if (hour <= 16) return "Daylight";
  return "After-Hours";
}

export interface Insights {
  year: string;
  activeDays: number;
  promptsPerActiveDay: number;
  avgWords: number;
  novels: number;
  warAndPeace: number;
  contextTokens: number;
  peakHour: number;
  timeOfDay: string;
  topWeekday: string;
  weekendShare: number;
  longestStreak: number;
  busiestDay: { date: string; prompts: number };
  months: number[];
  busiestMonth: number;
  halfRatio: number; // prompts in July to December over January to June; only meaningful when both halves have data
  nightPrompts: number; // between midnight and 05:00
  shortShare: number; // prompts of ten words or fewer
  persona: { name: string; line: string; traits: string[]; mix: number[] };
}

export function derive(s: Stats): Insights {
  const activeDays = s.days.filter((d) => d.prompts > 0).length;
  let streak = 0, longestStreak = 0;
  let busiestDay = { date: s.range.first, prompts: 0 };
  for (const d of s.days) {
    streak = d.prompts > 0 ? streak + 1 : 0;
    if (streak > longestStreak) longestStreak = streak;
    if (d.prompts > busiestDay.prompts) busiestDay = d;
  }
  const peakHour = s.hours.indexOf(Math.max(...s.hours));
  const total = Math.max(1, s.prompts.total);
  const weekendShare = (s.weekdays[5] + s.weekdays[6]) / total;
  const topWeekday = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][s.weekdays.indexOf(Math.max(...s.weekdays))];
  const avgWords = s.prompts.words / total;

  const months = new Array(12).fill(0);
  for (const d of s.days) months[+d.date.slice(5, 7) - 1] += d.prompts;
  const half = (from: number) => months.slice(from, from + 6).reduce((a, b) => a + b, 0);

  const count = (labels: string[]) => s.tools.filter((t) => labels.includes(t.label)).reduce((a, t) => a + t.count, 0);
  const ranked = s.tools.reduce((a, t) => a + t.count, 0);
  const family = ranked === 0 ? "none" : Object.keys(FAMILIES).map((k) => ({ k, lift: count(FAMILIES[k]) / ranked / BASELINE[k] })).sort((a, b) => b.lift - a.lift)[0].k;
  const tod = timeOfDay(peakHour);
  const sum = (from: number, to: number) => s.hours.slice(from, to).reduce((a, b) => a + b, 0) / total;

  return {
    year: s.range.last.slice(0, 4),
    activeDays,
    promptsPerActiveDay: s.prompts.total / Math.max(1, activeDays),
    avgWords,
    novels: s.tokens.output * WORDS_PER_TOKEN / NOVEL_WORDS,
    contextTokens: s.tokens.input + s.tokens.cacheRead + s.tokens.cacheWrite,
    warAndPeace: (s.tokens.input + s.tokens.cacheRead + s.tokens.cacheWrite) * WORDS_PER_TOKEN / WAR_AND_PEACE_WORDS,
    months, busiestMonth: months.indexOf(Math.max(...months)),
    halfRatio: half(6) / Math.max(1, half(0)),
    nightPrompts: s.hours.slice(0, 5).reduce((a, b) => a + b, 0),
    shortShare: (s.prompts.lengths[0] + s.prompts.lengths[1]) / total,
    peakHour, timeOfDay: tod, topWeekday, weekendShare, longestStreak, busiestDay,
    persona: {
      name: `${tod} ${ARCHETYPES[family].name}`,
      line: ARCHETYPES[family].line,
      traits: [
        avgWords < 12 ? "Terse prompter" : avgWords < 40 ? "Straight to the point" : "Storyteller",
        // Permission mode is only recorded in transcripts; say nothing when there are none.
        ...(s.window.prompts > 0 ? [s.window.handsOff >= 0.5 ? "Full-send mode" : "Hands on the wheel"] : []),
        s.prompts.polite / total >= 0.05 ? "Says please" : "No small talk",
        weekendShare >= 0.3 ? "Weekend warrior" : "Weekday regular",
      ],
      // Share of prompts by morning, afternoon, evening, night. Drives the aura colors.
      mix: [sum(5, 11), sum(11, 17), sum(17, 22), sum(22, 24) + sum(0, 5)],
    },
  };
}
