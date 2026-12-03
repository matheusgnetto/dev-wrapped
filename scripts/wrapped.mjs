#!/usr/bin/env node
// Dev Wrapped: one Wrapped-style story from Claude Code history + git commits + a task tracker.
// Everything is computed on this computer.
//
//   node wrapped.mjs [--year 2026] [--lang en|pt] [--name Alex]
//                    [--tasks file.json[,more.json]] [--github] [--prs 120] [--repos ~/code,~/work] [--author me@x.com]
//                    [--chat <claude.ai export>] [--no-claude] [--no-git] [--out <dir>] [--no-open]
//
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync, spawn } from 'node:child_process';
import { claudeProjectDirs, findRepos, scanGit, gitIdentities } from './git.mjs';
import { loadTasks, taskStats, fetchGitHub } from './tasks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const arg = (name, def) => { const i = argv.indexOf('--' + name); return i === -1 ? def : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true); };
const args = name => argv.flatMap((a, i) => (a === '--' + name && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1].split(',') : [])).map(s => s.trim()).filter(Boolean);
const log = (...a) => process.stderr.write(a.join(' ') + '\n');
const home = p => p.replace(/^~(?=$|\/)/, os.homedir());

const YEAR = Number(arg('year', new Date().getFullYear()));
// --lang wins; otherwise follow the OS locale (LC_ALL, LC_MESSAGES, LANG, then Intl), defaulting to English.
const localeHint = [arg('lang', null), process.env.LC_ALL, process.env.LC_MESSAGES, process.env.LANG, Intl.DateTimeFormat().resolvedOptions().locale]
  .find(v => v && v !== true && !/^(C|POSIX)(\.|$)/i.test(String(v)));
const LANG = String(localeHint || 'en').toLowerCase().startsWith('pt') ? 'pt' : 'en';
const OUT = path.resolve(home(String(arg('out', path.join(os.homedir(), 'dev-wrapped')))));
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
fs.mkdirSync(OUT, { recursive: true });

// ---------- Claude Code (vendored claude-wrapped scanner) ----------
let claude = null;
if (!argv.includes('--no-claude')) {
  log('1/3  Claude Code history');
  const part = path.join(OUT, '.claude-part');
  const cw = ['--year', String(YEAR), '--no-open', '--out', part];
  const chat = arg('chat', null); if (chat && chat !== true) cw.push('--chat', home(String(chat)));
  const r = spawnSync(process.execPath, [path.join(SKILL, 'vendor/claude-wrapped/scripts/wrapped.mjs'), ...cw], { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
  const jf = path.join(part, `claude-wrapped-${YEAR}.json`);
  if (r.status === 0 && fs.existsSync(jf)) {
    const j = JSON.parse(fs.readFileSync(jf, 'utf8'));
    const t = j.totals || {};
    claude = {
      hours: t.activeHours || 0, prompts: t.prompts || 0, sessions: t.sessions || 0, activeDays: t.activeDays || 0,
      subagents: t.subagents || 0, lines: t.linesWritten || 0, toolCalls: t.toolCalls || 0, commits: t.commits || 0,
      model: j.models?.[0]?.name || null, modelShare: Math.round((j.models?.[0]?.share || 0) * 100),
      skill: j.skills?.[0]?.name || null, peakHour: j.clock?.peakHour ?? null,
      persona: j.personality?.name || null, since: j.coverage?.codeFirstDay || null, partial: !!j.coverage?.partial,
      name: j.name || null,
    };
    log(`     ${claude.hours} h, ${claude.prompts} prompts, top model ${claude.model}`);
  } else log('     no Claude Code history for this year (skipped)');
}

// ---------- git ----------
let git = null;
if (!argv.includes('--no-git')) {
  log('2/3  git repositories');
  const authors = [...gitIdentities(), ...args('author')];
  const repos = findRepos([...claudeProjectDirs(CLAUDE_DIR), ...(argv.includes('--no-cwd') ? [] : [process.cwd()])], args('repos').map(home));
  log(`     ${repos.length} repos, author ${authors.join(' / ') || '(unknown: pass --author)'}`);
  git = await scanGit({ year: YEAR, repos, authors });
  log(git ? `     ${git.commits} commits in ${git.repoCount} repos` : '     no commits of yours this year (skipped)');
}

// ---------- tasks ----------
log('3/3  tasks');
const taskFiles = args('tasks').map(home);
// --prs N: merged PR count fetched elsewhere (e.g. the GitHub MCP search total_count).
let prs = arg('prs', null) && arg('prs') !== true ? Number(arg('prs')) || null : null;
if (argv.includes('--github')) {
  const g = fetchGitHub(YEAR, OUT);
  if (g.issues) taskFiles.push(g.issues);
  prs = prs ?? g.prs;
  log(`     GitHub: ${g.issues ? 'issues fetched' : 'no closed issues'}, merged PRs: ${prs ?? 'n/a'}`);
}
const taskList = loadTasks(taskFiles, YEAR);
const tasks = taskStats(taskList);
log(tasks ? `     ${tasks.total} finished tasks from ${tasks.sources.map(s => s.name).join(', ')}` : '     no task data (pass --tasks or --github)');

if (!claude && !git && !tasks) { log(`\nNothing to wrap for ${YEAR}: no Claude Code history, no commits of yours, no tasks. Try --year ${YEAR - 1}, --repos <folder>, or --tasks <file>.`); process.exit(2); }

// ---------- personality ----------
const share = (n, d) => (d ? n / d : 0);
const typeShare = (...names) => git ? share(git.types.filter(t => names.includes(t.name)).reduce((a, t) => a + t.n, 0), git.commits) : 0;
const integ = tasks ? share(tasks.labels.filter(l => /integra/i.test(l.name)).reduce((a, l) => a + l.n, 0), tasks.total) : 0;
const scores = {
  integrator: integ * 2.4,
  // No bug-fixer title on purpose: in most teams bugs get assigned to whoever is on duty, so a high
  // bug count says more about the rotation than about the person. Bugs still show on their own slide.
  cleaner: share(tasks?.maintenance, tasks?.total) * 2 + typeShare('refactor', 'chore') * 1.5 + (git ? share(git.removed, git.added + git.removed) * 0.4 : 0),
  builder: share(tasks?.features, tasks?.total) * 2 + typeShare('feat') * 0.9,
  nightOwl: (git?.nightShare || 0) * 3,
  weekender: (git?.weekendShare || 0) * 3,
  slicer: tasks && share(tasks.subs, tasks.total) > 0.55 ? share(tasks.subs, tasks.total) * 0.9 : 0,
  shipper: 0.35,
};
const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
const work = tasks ? ([['I', integ * 1.2], ['B', share(tasks.bugs, tasks.total)], ['M', share(tasks.maintenance, tasks.total)], ['F', share(tasks.features, tasks.total)]].sort((a, b) => b[1] - a[1])[0][0])
  : (typeShare('fix') > typeShare('feat') ? 'B' : 'F');
const code = work
  + (tasks && share(tasks.subs, tasks.total) > 0.5 ? 'S' : 'W')
  + ((tasks?.medianCycleDays ?? 99) < 3 || (git && share(git.commits, git.activeDays) > 8) ? 'R' : 'P')
  + (claude && claude.subagents > 100 ? 'D' : git && git.nightShare > 0.2 ? 'N' : 'S');

// ---------- cross metrics ----------
const name = arg('name', null) !== null && arg('name') !== true ? String(arg('name'))
  : (gitIdentities()[1] || claude?.name || '').split(/\s+/)[0] || null;
const data = {
  version: 1, year: YEAR, lang: LANG, name, generatedAt: new Date().toISOString(),
  claude, git, tasks, prs,
  cross: {
    tasksPerHour: tasks && claude?.hours ? Math.round(tasks.total / claude.hours * 10) / 10 : null,
    commitsPerTask: tasks && git ? Math.round(git.commits / tasks.total * 10) / 10 : null,
    preTrackerCommits: tasks && git ? git.months.slice(0, new Date(tasks.firstDay + 'T12:00:00').getMonth()).reduce((a, b) => a + b, 0) : 0,
  },
  persona: { key: ranked[0][0], runnerUp: ranked[1][0], code },
};

// ---------- write ----------
const jsonPath = path.join(OUT, `dev-wrapped-${YEAR}.json`);
fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2));
const tpl = fs.readFileSync(path.join(SKILL, 'assets', 'template.html'), 'utf8');
const htmlPath = path.join(OUT, `dev-wrapped-${YEAR}.html`);
fs.writeFileSync(htmlPath, tpl.replace('/*__DATA__*/null', JSON.stringify(data).replace(/</g, '\\u003c')));
log(`\nDone: ${htmlPath}`);
process.stdout.write(htmlPath + '\n');

if (!argv.includes('--no-open')) {
  const isWSL = process.platform === 'linux' && /microsoft/i.test(fs.readFileSync('/proc/version', 'utf8').toString());
  const tryOpen = (cmd, a) => { try { const c = spawn(cmd, a, { detached: true, stdio: 'ignore' }); c.on('error', () => {}); c.unref(); return true; } catch { return false; } };
  if (process.platform === 'win32') tryOpen('cmd', ['/c', 'start', '', htmlPath]);
  else if (process.platform === 'darwin') tryOpen('open', [htmlPath]);
  else if (isWSL) { const w = spawnSync('wslpath', ['-w', htmlPath], { encoding: 'utf8' }).stdout.trim(); tryOpen('explorer.exe', [w || htmlPath]); }
  else tryOpen('xdg-open', [htmlPath]);
}
