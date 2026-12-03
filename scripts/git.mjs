// Git scanner: finds the user's repositories and counts their own commits for one year.
// Read-only: it only runs `git log`, `git config` and `git rev-parse`.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, execFile } from 'node:child_process';

const git = (args, cwd) => {
  try { return execFileSync('git', cwd ? ['-C', cwd, ...args] : args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 512 * 1024 * 1024 }); }
  catch { return ''; }
};

const LANG = {
  ts: 'TypeScript', tsx: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', ipynb: 'Python', sql: 'SQL', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', rb: 'Ruby', php: 'PHP',
  cs: 'C#', cpp: 'C++', cc: 'C++', c: 'C', h: 'C', swift: 'Swift', scala: 'Scala', dart: 'Dart', ex: 'Elixir', exs: 'Elixir',
  sh: 'Shell', bash: 'Shell', zsh: 'Shell', tf: 'Terraform', hcl: 'Terraform', yml: 'YAML', yaml: 'YAML',
  md: 'Markdown', mdx: 'Markdown', css: 'CSS', scss: 'CSS', html: 'HTML', vue: 'Vue', svelte: 'Svelte', json: 'JSON',
};
const SKIP_FILE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|uv\.lock|poetry\.lock|Cargo\.lock|go\.sum)$|(^|\/)(dist|build|node_modules|vendor)\//;
const CC = /^(\w+)(\([^)]*\))?!?:/;
const CC_TYPES = new Set(['feat', 'fix', 'chore', 'docs', 'refactor', 'test', 'perf', 'ci', 'build', 'style', 'revert']);

/**
 * Collect the working directories Claude Code sessions ran in, from the first lines of each transcript.
 * @param {string} claudeDir Claude config folder (usually ~/.claude).
 * @returns {string[]} Unique existing directories.
 */
export function claudeProjectDirs(claudeDir) {
  const dirs = new Set();
  const root = path.join(claudeDir, 'projects');
  let projects = [];
  try { projects = fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()); } catch { return []; }
  for (const p of projects) {
    let files = [];
    try { files = fs.readdirSync(path.join(root, p.name)).filter(f => f.endsWith('.jsonl')).slice(0, 5); } catch { continue; }
    for (const f of files) {
      let fd;
      try {
        fd = fs.openSync(path.join(root, p.name, f), 'r');
        const buf = Buffer.alloc(65536); const n = fs.readSync(fd, buf, 0, buf.length, 0);
        const m = buf.toString('utf8', 0, n).match(/"cwd"\s*:\s*"((?:[^"\\]|\\.)*)"/);
        if (m) { const d = JSON.parse(`"${m[1]}"`); if (fs.existsSync(d)) dirs.add(d); }
      } catch {} finally { if (fd !== undefined) fs.closeSync(fd); }
    }
  }
  return [...dirs];
}

/**
 * Find git repositories: the toplevel of each seed dir, plus repos up to two levels below each root.
 * @param {string[]} seeds Directories that may sit inside a repo.
 * @param {string[]} roots Folders to search for repos.
 * @returns {string[]} Unique repository toplevel paths.
 */
export function findRepos(seeds, roots) {
  const repos = new Set();
  for (const d of seeds) { const top = git(['rev-parse', '--show-toplevel'], d).trim(); if (top) repos.add(top); }
  const visit = (dir, depth) => {
    if (fs.existsSync(path.join(dir, '.git'))) repos.add(dir);
    if (depth <= 0) return;
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) if (e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules') visit(path.join(dir, e.name), depth - 1);
  };
  for (const r of roots) visit(path.resolve(r.replace(/^~/, os.homedir())), 2);
  // Siblings of seeded repos are usually the same person's work too (e.g. ~/code/*).
  for (const r of [...repos]) visit(path.dirname(r), 1);
  // Worktrees share one object store: keep a single path per repository, preferring the main checkout.
  const byStore = new Map();
  for (const r of repos) {
    const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir'], r).trim();
    if (!common) continue;
    const main = path.basename(common) === '.git' ? path.dirname(common) : r;
    if (!byStore.has(common)) byStore.set(common, fs.existsSync(main) ? main : r);
  }
  return [...byStore.values()].sort();
}

/**
 * Count the user's own non-merge commits in one year across repositories.
 * @param {object} o Options.
 * @param {number} o.year Calendar year.
 * @param {string[]} o.repos Repository paths.
 * @param {string[]} o.authors Author names or emails to match (OR).
 * @returns {Promise<object|null>} Git stats, or null when nothing matched.
 */
export async function scanGit({ year, repos, authors }) {
  if (!authors.length || !repos.length) return null;
  const authorArgs = authors.map(a => `--author=${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  const seen = new Set();
  const months = Array(12).fill(0), weekdays = Array(7).fill(0), hours = Array(24).fill(0);
  const days = new Map(), perRepo = new Map(), langs = new Map(), types = new Map();
  let added = 0, removed = 0, first = null, files = new Set();
  const logArgs = ['log', '--all', '--no-merges', '--regexp-ignore-case', ...authorArgs,
    `--since=${year}-01-01T00:00:00`, `--until=${year + 1}-01-01T00:00:00`,
    '--date=iso-local', '--format=@@%H%x09%ad%x09%s', '--numstat'];
  const run = repo => new Promise(res => execFile('git', ['-C', repo, ...logArgs], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 }, (e, out) => res(e ? '' : out)));
  // Run up to four repos at once; parsing stays sequential so commit dedupe is deterministic.
  const outs = new Array(repos.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, repos.length) }, async () => { while (next < repos.length) { const i = next++; outs[i] = await run(repos[i]); } }));
  for (const [ri, repo] of repos.entries()) {
    const out = outs[ri];
    if (!out) continue;
    const name = path.basename(repo);
    let cur = null;
    for (const line of out.split('\n')) {
      if (line.startsWith('@@')) {
        const [sha, date, ...subj] = line.slice(2).split('\t');
        if (seen.has(sha)) { cur = null; continue; }
        seen.add(sha);
        // %ad in iso-local is the committer's wall clock: "2026-02-27 10:00:00 -0300".
        const local = date.slice(0, 10), hour = Number(date.slice(11, 13));
        if (Number(local.slice(0, 4)) !== year) { cur = null; continue; }
        months[Number(local.slice(5, 7)) - 1]++; weekdays[new Date(local + 'T12:00:00').getDay()]++; hours[hour]++;
        days.set(local, (days.get(local) || 0) + 1);
        perRepo.set(name, (perRepo.get(name) || 0) + 1);
        const subject = subj.join('\t');
        const m = subject.match(CC); const t = m && CC_TYPES.has(m[1].toLowerCase()) ? m[1].toLowerCase() : 'other';
        types.set(t, (types.get(t) || 0) + 1);
        if (!first || date < first.date) first = { date, subject, repo: name };
        cur = name;
        continue;
      }
      if (!cur || !line.trim()) continue;
      const [a, r, file] = line.split('\t');
      if (!file || a === '-' || SKIP_FILE.test(file)) continue;
      const add = Number(a) || 0, rem = Number(r) || 0;
      added += add; removed += rem; files.add(cur + ':' + file);
      const ext = (file.split('.').pop() || '').toLowerCase();
      const lang = ext === 'json' ? null : LANG[ext]; if (lang) langs.set(lang, (langs.get(lang) || 0) + add + rem);
    }
  }
  const commits = [...days.values()].reduce((a, b) => a + b, 0);
  if (!commits) return null;
  const dayKeys = [...days.keys()].sort();
  let streak = 0, best = 0, bestEnd = null, prev = null;
  for (const k of dayKeys) {
    const d = new Date(k + 'T12:00:00');
    streak = prev && (d - prev) / 864e5 === 1 ? streak + 1 : 1;
    if (streak > best) { best = streak; bestEnd = k; }
    prev = d;
  }
  const [bestDay, bestDayN] = [...days.entries()].sort((a, b) => b[1] - a[1])[0];
  const night = hours.slice(22).concat(hours.slice(0, 5)).reduce((a, b) => a + b, 0);
  const weekend = weekdays[0] + weekdays[6];
  const langTotal = [...langs.values()].reduce((a, b) => a + b, 0) || 1;
  return {
    commits, added, removed, filesTouched: files.size, activeDays: days.size, longestStreak: best, streakEnd: bestEnd,
    months, weekdays, hours, peakHour: hours.indexOf(Math.max(...hours)),
    bestDay, bestDayN, nightShare: night / commits, weekendShare: weekend / commits,
    repos: [...perRepo.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })),
    repoCount: perRepo.size,
    langs: [...langs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, n]) => ({ name, share: n / langTotal })),
    types: [...types.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })),
    first,
    days: Object.fromEntries(dayKeys.map(k => [k, days.get(k)])),
  };
}

/**
 * Default author identities from git config.
 * @returns {string[]} Name and email, when set.
 */
export function gitIdentities() {
  return [git(['config', '--global', 'user.email']).trim(), git(['config', '--global', 'user.name']).trim()].filter(Boolean);
}
