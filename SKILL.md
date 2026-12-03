---
name: dev-wrapped
description: Use when someone asks for a "dev wrapped", "/dev-wrapped", "my year in code", "my year with Claude and Linear/Jira/GitHub", a Spotify-Wrapped-style recap of their work, or a year-in-review that joins Claude Code usage, git commits and the tasks they closed in a tracker (Linear, Jira/Atlassian, GitHub Issues, ClickUp, Asana). Writes the release notes for the year as a story page with music, a quiz, a dev personality and a shareable 1080x1920 release notes card with a contribution heatmap, in English or Portuguese. Everything is computed locally.
argument-hint: [--year 2026] [--lang en|pt] [--name Alex] [--repos ~/code] [--author me@work.com]
---

# Dev Wrapped

One story for the whole year of work, from three sources:

- **Claude Code** session logs on this computer (hours, prompts, subagents, models). Read with the bundled claude-wrapped scanner.
- **git**: the user's own commits in every repository they worked in (commits, lines, languages, commit types, hours, streaks).
- **A task tracker**: the tasks assigned to the user and closed this year (tasks vs sub-tasks, bugs, labels, boards, cycle time). You fetch these through whatever connector the user has, save the raw responses, and the script normalizes them.

Each source is optional. Slides without data are skipped.

## Run it

1. **Check Node** (18 or newer): `node --version`. If it's missing, tell them to install Node LTS from nodejs.org and stop.

2. **Pick the language.** Always pass `--lang`: `pt` when the user writes to you in Portuguese, `en` otherwise. If they ask for a language explicitly, use that. (Without `--lang` the script falls back to the OS locale, which is often `C.UTF-8` and gives English.)

3. **Get the tasks.** Use the tracker the user named. If they named none, look at which tracker connectors this session has (Linear, Atlassian/Jira, ClickUp, Asana, …). If exactly one is there, use it and say so. If several are, ask which one in a single question. If none is there, offer GitHub Issues (`--github`, needs the `gh` CLI logged in) or run without tasks. Never ask for API tokens.

   Fetch **only tasks assigned to the user that were completed in the target year**, every page, archived ones included. Save each raw response as its own JSON file under `~/dev-wrapped/tasks/` (or `--out`). When a tool result is too large and the harness saves it to a file, pass that saved file directly. Don't summarize, filter or rewrite the records: the script handles Linear, Jira, GitHub, ClickUp and Asana shapes, cancels and duplicates, and the year filter. Per tracker:

   - **Linear** (`list_issues`): `assignee: "me"`, `completedAt: "<YEAR>-01-01"`, `includeArchived: true`, `limit: 250`, `orderBy: "createdAt"`, `fields: ["title","createdAt","startedAt","completedAt","labels","team","project","priority","parentId","statusType"]`. Repeat with `cursor` while `hasNextPage` is true.
   - **Jira / Atlassian** (JQL search): `assignee = currentUser() AND statusCategory = Done AND resolved >= "<YEAR>-01-01" AND resolved < "<YEAR+1>-01-01"`, fields `summary, issuetype, labels, priority, parent, project, created, resolutiondate, status`. Page through all results.
   - **GitHub Issues**: if a GitHub connector (MCP) is connected, use its issue search with `is:issue assignee:@me is:closed closed:<YEAR>-01-01..<YEAR>-12-31`, 100 per page, every page, and save each raw page. Then run one more search, `is:pr author:@me is:merged merged:<YEAR>-01-01..<YEAR>-12-31`, read only its `total_count`, and pass it as `--prs <n>`. If no GitHub connector is there, or it fails, add `--github` instead: it does both through the `gh` CLI.
   - **ClickUp, Asana, anything else**: fetch the closed tasks assigned to the user and save the raw JSON. If the shape isn't recognized, write a file in the format in `references/tasks-format.md`.

   If the tracker shows nothing before some month while git has commits earlier, that's normal: the user probably started using the tracker mid-year. The page says so. Don't go hunting in other trackers unless the user asks.

4. **Build it.** The script prints progress to stderr and the page path to stdout, then opens the page (WSL, macOS, Windows and Linux are handled).

   ```bash
   node "<this skill folder>/scripts/wrapped.mjs" --lang en --tasks "<file1>,<file2>" [--github] [--year 2026] [--name Alex]
   ```

   - Repositories are found from the folders Claude Code ran in, their sibling folders, and the current folder. Add more roots with `--repos ~/work,~/oss`. Worktrees of the same repo count once.
   - Commits are matched against `git config user.email` and `user.name`. If the user commits with another identity, add `--author other@email.com` (repeatable).
   - A big Claude history takes a minute or two. Run it in the background if your harness allows, and tell them it's scanning.
   - `--prs <n>` sets the merged pull request count when you got it from a connector.
   - `--no-claude` and `--no-git` skip a source. `--chat <claude.ai export>` adds Claude app chats to the Claude part. `--out <dir>` changes the output folder (default `~/dev-wrapped/`). `--no-open` skips the browser.

5. **Tease it.** Read `dev-wrapped-<year>.json` next to the page and give a short teaser without spoiling the reveals: tasks closed, commits, hours with Claude, and that a dev personality waits at the end. Give the page path (on WSL also the `\\wsl.localhost\...` path from `wslpath -w`) and tell them to turn the sound on. Controls: tap right/left, the pause button or `p`, `m` for mute.

6. **Flag gaps in one line each**, only when they apply:
   - `claude.partial` is true: Claude Code deletes sessions older than 30 days by default, so the Claude part starts on `claude.since`. Adding `"cleanupPeriodDays": 400` to `~/.claude/settings.json` keeps a full year next time. Don't change their settings unless they ask.
   - `cross.preTrackerCommits` > 0: the tracker only starts on `tasks.firstDay`; earlier work shows up in git only.
   - `git` is null although they code: wrong identity or repos outside the scanned folders. Suggest `--author` or `--repos`.

## What's in the story

Cover (a git graph that draws itself), intro, a guess-the-number quiz, tasks closed (tasks vs sub-tasks), month by month (tasks as bars, commits as a line), bug hunt, top labels, git totals, a teaser and reveal of the top repo with the rest of the lineup, commit types, languages, the biggest day, the commit clock (night and weekend share), cycle time and the longest task, the biggest parent task and boards, hours with Claude Code, tracker × git × Claude cross metrics (merged PRs with `--github`), patch notes (six little counts with a quip each), a personality teaser, the dev personality (8 types, a four-letter code, trait meters and a runner-up) and the release notes card (a `git diff --stat` of the year with diff-stat language bars and a contribution heatmap; four color themes, save, share, replay).

## Privacy

- Reads `~/.claude/projects/**.jsonl` (via the bundled scanner), `git log` of the user's repos, and the task files you saved. Nothing is uploaded. The only network use is the tracker connector you call, `gh` when `--github` is passed, and Google Fonts on the page.
- The page shows repo names, label and board names, and the titles of the longest task and the biggest parent task. The **share card shows only numbers**, so it's safe to post. Say so if they ask.

## Files

- `scripts/wrapped.mjs`: entry point. Runs the three sources, scores the personality, writes the JSON and the page. There is deliberately no bug-fixer personality: bug counts mostly reflect who was on duty, not the person.
- `scripts/git.mjs`: repo discovery (Claude project folders, siblings, `--repos`), worktree dedupe, parallel `git log --numstat`.
- `scripts/tasks.mjs`: normalizes tracker exports, computes task stats, and the `gh` fetcher.
- `assets/template.html`: story player, strings in English and Portuguese, music engine, share card.
- `references/tasks-format.md`: the normalized task format, for trackers the normalizer doesn't recognize.
- `vendor/claude-wrapped/`: the Claude Code scanner from github.com/nateherkai/claude-wrapped (MIT), code unchanged; the AIS logo files are blank placeholders (see its NOTICE.md).
