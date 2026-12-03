// Task normalizer: turns raw exports from Linear, Jira, GitHub, ClickUp, Asana (or a hand-made file)
// into one shape, and computes the yearly task stats. See references/tasks-format.md.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const pick = (o, paths) => { for (const p of paths) { const v = get(o, p); if (v !== undefined && v !== null && v !== '') return v; } return null; };
const nameOf = v => (v == null ? null : typeof v === 'string' ? v : v.name || v.displayName || v.key || v.title || v.nameWithOwner || null);
const toISO = v => {
  if (v == null || v === '') return null;
  if (typeof v === 'number' || /^\d{10,13}$/.test(String(v))) { const n = Number(v); return new Date(n < 1e12 ? n * 1000 : n).toISOString(); }
  const d = new Date(String(v)); return isNaN(d) ? null : d.toISOString();
};
const LIST_KEYS = ['issues', 'nodes', 'tasks', 'items', 'data', 'results', 'values', 'records'];

/**
 * Pull the list of records out of any common wrapper shape.
 * @param {*} doc Parsed JSON.
 * @returns {object[]} Raw records.
 */
function records(doc) {
  if (Array.isArray(doc)) return doc.flatMap(x => (x && typeof x === 'object' && LIST_KEYS.some(k => Array.isArray(x[k])) ? records(x) : [x]));
  if (doc && typeof doc === 'object') {
    for (const k of LIST_KEYS) if (Array.isArray(doc[k])) return records(doc[k]);
    for (const k of LIST_KEYS) if (doc[k] && typeof doc[k] === 'object') { const r = records(doc[k]); if (r.length) return r; }
  }
  return [];
}

const PRIO = { 1: 'urgent', 2: 'high', 3: 'medium', 4: 'low', 0: 'none' };
function priority(raw) {
  const v = pick(raw, ['priority.value', 'priority.priority', 'priority.name', 'fields.priority.name', 'priority', 'priorityLabel']);
  if (v == null) return 'none';
  if (typeof v === 'number') return PRIO[v] || 'none';
  const s = String(v).toLowerCase();
  if (/urgent|highest|critical|blocker|p0/.test(s)) return 'urgent';
  if (/high|major|p1/.test(s)) return 'high';
  if (/medium|normal|p2/.test(s)) return 'medium';
  if (/low|minor|trivial|p3|p4/.test(s)) return 'low';
  return 'none';
}

/**
 * Normalize one raw record. Returns null when it is not a finished task.
 * @param {object} raw Record from any supported tracker.
 * @param {string} source Tracker name for display.
 * @returns {object|null} Normalized task.
 */
export function normalize(raw, source = 'tasks') {
  // GitHub's issue search mixes in pull requests; those are counted separately (--github or --prs).
  if (raw.pull_request || raw.pullRequest) return null;
  const status = String(pick(raw, ['statusType', 'statusCategory', 'fields.status.statusCategory.key', 'status.type', 'stateReason', 'state_reason', 'state', 'status.status', 'status']) ?? '').toLowerCase();
  if (/cancel|duplicate|not_planned|wont|won't|rejected/.test(status)) return null;
  const completedAt = toISO(pick(raw, ['completedAt', 'completed_at', 'closedAt', 'closed_at', 'resolutiondate', 'fields.resolutiondate', 'resolved', 'mergedAt', 'doneAt', 'date_done', 'date_closed']));
  if (!completedAt) return null;
  // GitHub REST (and its MCP) gives the repo as a URL; issue numbers only make sense per repo.
  const repo = raw.repository_url ? String(raw.repository_url).replace(/^.*\/repos\//, '') : nameOf(raw.repository);
  const number = raw.number != null && repo && !String(raw.number).includes('#') ? `${repo}#${raw.number}` : null;
  const labels = (pick(raw, ['labels', 'fields.labels', 'tags']) || []).map(nameOf).filter(Boolean);
  const type = nameOf(pick(raw, ['fields.issuetype.name', 'issuetype.name', 'issueType', 'type', 'resource_subtype'])) || '';
  const title = String(pick(raw, ['title', 'summary', 'fields.summary', 'name']) || '');
  const parent = pick(raw, ['parentId', 'parent.identifier', 'parent.key', 'fields.parent.key', 'parent.id', 'parent.gid', 'parent']);
  const isSub = !!(parent && typeof parent !== 'boolean') || !!get(raw, 'fields.issuetype.subtask') || /sub-?task/i.test(type);
  const hay = [...labels, type].join(' ').toLowerCase();
  const kind = /bug|defect|incident|hotfix|error/.test(hay) || /^\s*\[(bug|fix|hotfix)\]/i.test(title) ? 'bug'
    : /debt|chore|refactor|maintenance|cleanup|upgrade/.test(hay) ? 'maintenance'
    : /feature|story|enhancement|feat/.test(hay) ? 'feature' : 'other';
  return {
    id: number || String(pick(raw, ['identifier', 'key', 'number', 'id', 'gid']) ?? ''),
    title, source, kind, labels, type, isSub,
    parentId: isSub && typeof parent !== 'object' ? String(parent) : nameOf(parent) || null,
    createdAt: toISO(pick(raw, ['createdAt', 'created_at', 'created', 'fields.created', 'date_created'])),
    startedAt: toISO(pick(raw, ['startedAt', 'started_at', 'date_started'])),
    completedAt,
    team: nameOf(pick(raw, ['team', 'fields.project', 'project', 'list', 'projects.0'])) || repo || null,
    priority: priority(raw),
  };
}

/**
 * Read and normalize task files.
 * @param {string[]} files JSON paths.
 * @param {number} year Calendar year to keep.
 * @returns {object[]} Unique normalized tasks finished in that year.
 */
export function loadTasks(files, year) {
  const out = new Map();
  for (const f of files) {
    let doc; try { doc = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { process.stderr.write(`  could not read tasks file ${f}: ${e.message}\n`); continue; }
    const source = (doc && !Array.isArray(doc) && doc.source) || guessSource(doc);
    for (const raw of records(doc)) {
      const t = normalize(raw, source);
      if (t && new Date(t.completedAt).getFullYear() === year) out.set(t.source + ':' + (t.id || t.title), t);
    }
  }
  return [...out.values()];
}

function guessSource(doc) {
  const s = JSON.stringify(doc).slice(0, 4000);
  if (/"fields"\s*:\s*{/.test(s)) return 'Jira';
  if (/"statusType"|"identifier"|"cycleId"/.test(s)) return 'Linear';
  if (/"nameWithOwner"|"repository"|"repository_url"/.test(s)) return 'GitHub';
  if (/"date_done"|"date_closed"/.test(s)) return 'ClickUp';
  if (/"resource_subtype"|"gid"/.test(s)) return 'Asana';
  return 'tasks';
}

/**
 * Fetch the user's closed GitHub issues and merged PRs for a year via the gh CLI.
 * @param {number} year Calendar year.
 * @param {string} dir Folder to write raw JSON into.
 * @returns {{issues: string|null, prs: number|null}} Path of the issues file and the merged PR count.
 */
export function fetchGitHub(year, dir) {
  const gh = args => { try { return JSON.parse(execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 })); } catch (e) { process.stderr.write(`  gh failed: ${(e.stderr || e.message || '').toString().split('\n')[0]}\n`); return null; } };
  const range = `${year}-01-01..${year}-12-31`;
  const issues = gh(['search', 'issues', '--assignee=@me', '--state=closed', `--closed=${range}`, '--limit=1000', '--json', 'number,title,createdAt,closedAt,labels,repository,state']);
  // One request: the search API returns total_count, so merged PRs are counted without paging.
  const login = (gh(['api', 'user']) || {}).login;
  const prs = login && gh(['api', '-X', 'GET', 'search/issues', '-f', `q=author:${login} is:pr is:merged merged:${range}`, '-f', 'per_page=1', '--jq', '{n: .total_count}']);
  let file = null;
  if (issues && issues.length) { file = `${dir}/github-issues-${year}.json`; fs.writeFileSync(file, JSON.stringify({ source: 'GitHub', issues: issues.map(i => ({ ...i, number: `${i.repository?.nameWithOwner || ''}#${i.number}` })) })); }
  return { issues: file, prs: prs ? prs.n : null };
}

/**
 * Compute yearly stats from normalized tasks.
 * @param {object[]} tasks Normalized tasks.
 * @returns {object|null} Stats, or null when there are none.
 */
export function taskStats(tasks) {
  if (!tasks.length) return null;
  const by = (f) => { const m = new Map(); for (const t of tasks) for (const k of [].concat(f(t)).filter(Boolean)) m.set(k, (m.get(k) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })); };
  const local = iso => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const months = Array(12).fill(0), weekdays = Array(7).fill(0), hours = Array(24).fill(0), days = new Map();
  for (const t of tasks) { const d = new Date(t.completedAt); months[d.getMonth()]++; weekdays[d.getDay()]++; hours[d.getHours()]++; const k = local(t.completedAt); days.set(k, (days.get(k) || 0) + 1); }
  const weekKey = k => { const d = new Date(k + 'T12:00:00'); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day); return d.toISOString().slice(0, 10); };
  const weeks = [...new Set([...days.keys()].map(weekKey))].sort();
  let streak = 0, best = 0, prev = null;
  for (const w of weeks) { const d = new Date(w); streak = prev && (d - prev) / 864e5 === 7 ? streak + 1 : 1; best = Math.max(best, streak); prev = d; }
  const cycle = tasks.filter(t => t.startedAt).map(t => ({ t, d: (new Date(t.completedAt) - new Date(t.startedAt)) / 864e5 })).filter(x => x.d >= 0).sort((a, b) => a.d - b.d);
  const median = cycle.length ? cycle[Math.floor(cycle.length / 2)].d : null;
  const longest = cycle.length ? cycle[cycle.length - 1] : null;
  const parents = by(t => (t.isSub ? t.parentId : null));
  const titleOf = id => tasks.find(t => t.id === id)?.title || null;
  const [bestDay, bestDayN] = [...days.entries()].sort((a, b) => b[1] - a[1])[0];
  const first = tasks.reduce((a, t) => (!a || t.completedAt < a.completedAt ? t : a), null);
  const kinds = Object.fromEntries(by(t => t.kind).map(x => [x.name, x.n]));
  return {
    total: tasks.length, subs: tasks.filter(t => t.isSub).length, sources: by(t => t.source),
    bugs: kinds.bug || 0, features: kinds.feature || 0, maintenance: kinds.maintenance || 0,
    urgentBugs: tasks.filter(t => t.kind === 'bug' && t.priority === 'urgent').length,
    urgent: tasks.filter(t => t.priority === 'urgent').length, high: tasks.filter(t => t.priority === 'high').length,
    labels: by(t => t.labels).slice(0, 6), teams: by(t => t.team).slice(0, 6),
    months, weekdays, peakHour: hours.indexOf(Math.max(...hours)),
    bestDay, bestDayN, activeWeeks: weeks.length, weekStreak: best,
    medianCycleDays: median == null ? null : Math.round(median * 10) / 10,
    sameDay: cycle.filter(x => x.d < 1).length,
    longest: longest ? { title: longest.t.title, days: Math.round(longest.d) } : null,
    parents: parents.length, epic: parents[0] ? { title: titleOf(parents[0].name) || parents[0].name, n: parents[0].n } : null,
    firstDay: local(first.completedAt),
    days: Object.fromEntries([...days.entries()].sort()),
  };
}
