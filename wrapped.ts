// Entry point: collect -> audit -> derive -> inline into the page template.
// Run with: node wrapped.ts [--show-projects] [--year=YYYY]
// Node runs this file directly by stripping the types; there is no compile step.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { collect } from "./src/collect.ts";
import { audit, extendAllowlists } from "./src/privacy.ts";
import { derive } from "./src/insights.ts";

const here = (relative: string) => new URL(relative, import.meta.url);
async function main() {
  const args = process.argv.slice(2);
  const known = (a: string) => a === "--show-projects" || a.startsWith("--year=");
  const unknown = args.filter((a) => !known(a));
  if (unknown.length) throw new Error(`unknown argument ${unknown[0]}; usage: node wrapped.ts [--show-projects] [--year=YYYY]`);

  const showProjects = args.includes("--show-projects");
  const yearArg = args.find((a) => a.startsWith("--year="))?.slice(7);
  if (yearArg !== undefined && !/^\d{4}$/.test(yearArg)) throw new Error("--year expects a four digit year, as in --year=2025");
  const year = yearArg === undefined ? undefined : Number(yearArg);

  // Optional personal allowlist additions. Must load before collect() classifies anything.
  const localText = await readFile(here("./wrapped.local.json"), "utf8").catch((e) => {
    if (e?.code === "ENOENT") return null;
    throw e;
  });
  if (localText !== null) {
    let local;
    try { local = JSON.parse(localText); } catch (e) { throw new Error(`wrapped.local.json is not valid JSON: ${(e as Error).message}`); }
    console.log(`wrapped.local.json: ${extendAllowlists(local)} local words added`);
  }

  const home = homedir();
  // Claude Code keeps its data elsewhere when CLAUDE_CONFIG_DIR is set.
  const claudeDir = process.env.CLAUDE_CONFIG_DIR || join(home, ".claude");
  const { stats, projectNames, sources } = await collect(join(claudeDir, "projects"), join(claudeDir, "history.jsonl"), showProjects, year);
  if (!stats.prompts.total) throw new Error(`no prompts found under ${claudeDir}`);

  audit(stats, [home, basename(home)], showProjects ? new Set(projectNames) : new Set());

  const data = { stats, insights: derive(stats), namedProjects: showProjects };
  const json = JSON.stringify(data);
  const template = await readFile(here("./src/template.html"), "utf8");
  // The JSON sits in an inline script block, so no "<" may survive in it: "</script" would
  // end the block and "<!--" changes how the rest is parsed. Escaped, it is still valid JSON.
  const html = template.replace("__DATA__", () => json.replaceAll("<", "\\" + "u003c"));

  await mkdir(here("./dist/"), { recursive: true });
  await writeFile(here("./dist/claude-wrapped.html"), html);
  await writeFile(here("./dist/stats.json"), JSON.stringify(data, null, 2));
  console.log(`read ${claudeDir}: ${sources.history} prompts in history.jsonl for ${sources.year}, ${sources.transcriptOnly} more found only in ${sources.transcriptFiles} transcript files`);
  console.log(`dist/claude-wrapped.html: ${stats.prompts.total} prompts ${stats.range.first} to ${stats.range.last}; transcripts ${stats.window.first || "none"} to ${stats.window.last || "none"}`);
}

try {
  await main();
} catch (e) {
  console.error(`claude-wrapped: ${(e as Error).message}`);
  process.exit(1);
}
