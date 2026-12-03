# Dev Wrapped

**Your year, shipped.** dev-wrapped writes the release notes for your year of work. Type `/dev-wrapped` in Claude Code and it reads three things that already know what you did: your **Claude Code** history, your **git** commits, and the **tasks** you closed in your tracker (Linear, Jira, GitHub Issues, ClickUp, Asana). You get a story you tap through, with its own soundtrack, and a release notes card to share at the end. In English or Portuguese.

It started as an experiment on top of [claude-wrapped](https://github.com/nateherkai/claude-wrapped) by Nate Herk: what if the recap also knew about my tickets and my commits? An unofficial project, not affiliated with Anthropic, Spotify, Linear or Atlassian.

![dev-wrapped slides: cover, tasks shipped, hours pairing with Claude, patch notes, your dev personality, and the release notes card](docs/hero-2026.jpg)

## What you'll get

Up to 23 full-screen slides you tap through like a story, drawn in a git-graph style, with a soundtrack that builds as the reveals get bigger. These screenshots come from a real 2026 release; slides that would show private repo names or task titles are left out here.

| | | | |
|:---:|:---:|:---:|:---:|
| <img src="docs/cover-2026.jpg" width="180" alt="Cover slide"> | <img src="docs/tasks-2026.jpg" width="180" alt="Tasks closed, split into tasks and sub-tasks"> | <img src="docs/timeline-2026.jpg" width="180" alt="Month by month: tasks as bars, commits as a line"> | <img src="docs/types-2026.jpg" width="180" alt="What your commits say"> |
| Cover | Shipped (after a quiz) | Commit history | Changelog by type |
| <img src="docs/clock-2026.jpg" width="180" alt="When you commit"> | <img src="docs/hours-2026.jpg" width="180" alt="Hours with Claude Code"> | <img src="docs/receipts-2026.jpg" width="180" alt="The receipts"> | <img src="docs/personality-2026.jpg" width="180" alt="Dev personality"> |
| Commit clock | Pair programming | Patch notes | Signed-off-by: you |

Along the way it also covers the bugs you fixed, your top labels, your diff stats, a teaser and reveal of your main repo with the rest of the lineup, languages, your peak day, your lead time from start to finish, your biggest epic and boards, and what happens when the ticket meets the terminal (tasks per Claude hour, commits per task, merged PRs).

There are seven personalities (The Integrator, The Legacy Cleaner, The Builder, The Night Owl, The Weekend Warrior, The Slicer, The Shipper), each with a four-letter code, trait meters and a runner-up. There's deliberately no "bug hunter": bug counts mostly reflect who was on duty, not the person.

At the end you get your **release notes**: a 1080x1920 card written as a `git diff --stat` of your year, with a `+` line for everything you shipped, fixed, committed, merged and paired on, your languages as diff-stat bars, and a contribution heatmap of the whole year. Four colors: paper (the default), navy, midnight and blue. It leaves out task titles and repo names, so it's safe to post.

| | | | |
|:---:|:---:|:---:|:---:|
| <img src="docs/card-paper.jpg" width="180" alt="Release notes card, paper"> | <img src="docs/card-navy.jpg" width="180" alt="Release notes card, navy"> | <img src="docs/card-midnight.jpg" width="180" alt="Release notes card, midnight"> | <img src="docs/card-blue.jpg" width="180" alt="Release notes card, blue"> |

## Install

You need [Claude Code](https://claude.com/claude-code) and Node 18 or newer (`node --version`; get it at [nodejs.org](https://nodejs.org)). `git` is assumed. For GitHub Issues and merged PRs, either connect GitHub in Claude Code or install the [GitHub CLI](https://cli.github.com) (`gh`).

**Easiest:** open Claude Code and paste this:

```
Install the skill from https://github.com/matheusgnetto/dev-wrapped into my ~/.claude/skills/dev-wrapped folder
```

**Or do it yourself:**

Mac or Linux:

```bash
git clone https://github.com/matheusgnetto/dev-wrapped ~/.claude/skills/dev-wrapped
```

Windows (PowerShell):

```powershell
git clone https://github.com/matheusgnetto/dev-wrapped "$env:USERPROFILE\.claude\skills\dev-wrapped"
```

## Connect your tracker

Dev Wrapped reads your tasks through the tracker connector you already use in Claude Code. It never asks for an API token.

| Tracker | How |
|---|---|
| Linear | Connect Linear in Claude Code. Claude fetches your closed issues, every page. |
| Jira / Atlassian | Connect Atlassian in Claude Code. Claude runs a JQL search for your resolved issues. |
| GitHub Issues | Connect GitHub in Claude Code, or log in with `gh auth login`. Either way it fetches your closed issues and counts your merged PRs. |
| ClickUp, Asana, others | Connect the tracker. Claude saves the raw export; unknown shapes can be written in [the documented format](references/tasks-format.md). |

No tracker? It still works with just Claude Code and git.

## Run

Start a new Claude Code chat and type:

```
/dev-wrapped
```

Or just ask: "make my dev wrapped", "meu dev wrapped em português". Claude fetches your tasks, scans your history and repos, builds the page, and opens it in your browser. Turn the sound on and tap through. At the end, pick a color and save your release notes.

**Language:** the page comes in English or Portuguese, matching the language you talk to Claude in. You can ask for either one.

You can also run it without Claude:

```bash
node ~/.claude/skills/dev-wrapped/scripts/wrapped.mjs --lang en --tasks linear-page1.json,linear-page2.json --github
```

| Option | What it does |
|---|---|
| `--lang en\|pt` | Page language (default: your OS locale, else English) |
| `--year 2025` | Wrap an earlier year |
| `--tasks a.json,b.json` | Raw tracker exports ([format](references/tasks-format.md)) |
| `--github` | Fetch your closed GitHub issues and count merged PRs with `gh` |
| `--prs 120` | Merged PR count, when you got it some other way (e.g. a GitHub connector) |
| `--repos ~/work,~/oss` | Extra folders to look for git repos in |
| `--author me@old.com` | Extra git identity to count as you |
| `--name Alex` | Name on the cover and card |
| `--chat <export.zip>` | Add your claude.ai chats ([how to export](https://github.com/nateherkai/claude-wrapped#use-the-claude-app-too)) |
| `--no-claude`, `--no-git` | Skip a source |
| `--out <folder>`, `--no-open` | Output folder (default `~/dev-wrapped/`), don't open the browser |

The page is saved to `~/dev-wrapped/dev-wrapped-<year>.html`. It's one file, so you can open it again any time.

## How it finds your work

- **Claude Code:** the session logs in `~/.claude/projects`, read with claude-wrapped's scanner.
- **git:** every repo Claude Code ran in, the repos next to them, the current folder, and any `--repos`. Worktrees of the same repo count once. Commits are matched to your `git config user.email` and `user.name`; add `--author` for older identities.
- **Tasks:** only tasks assigned to you and completed in the year. Canceled and duplicate tasks are dropped.

If your tracker starts mid-year (you joined the team, or the company switched tools), the commit history slide says so: the earlier months show up in git only.

## Privacy

Everything runs on your computer and nothing is uploaded. The page shows repo names, label and board names, and the titles of your longest task and biggest parent task. The share card leaves all of those out, so it's safe to post. The generated files are in `.gitignore`, so a fork can't commit them by accident. Details in [SECURITY.md](SECURITY.md).

## Want a full year next time?

Claude Code deletes sessions older than 30 days by default. To keep a whole year, add this to `~/.claude/settings.json`:

```json
{ "cleanupPeriodDays": 400 }
```

## Credits and license

MIT. The story format, the Claude Code scanner and the music engine come from [claude-wrapped](https://github.com/nateherkai/claude-wrapped) by Nate Herk (MIT); its code is vendored unchanged in `vendor/claude-wrapped/`. The git-graph visuals, the release notes card, the git and tracker scanners and the copy are dev-wrapped's own. The AIS logo is not included: the two logo files there are blank placeholders (see [the notice](vendor/claude-wrapped/NOTICE.md)).
