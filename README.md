# Dev Wrapped

A Claude Code skill that turns your year of work into a Wrapped-style story: **Claude Code** sessions, **git** commits and the **tasks** you closed in your tracker (Linear, Jira, GitHub Issues, ClickUp, Asana), in English or Portuguese.

## Install

```bash
git clone https://github.com/matheusgnetto/dev-wrapped ~/.claude/skills/dev-wrapped
```

Then in Claude Code type `/dev-wrapped` or ask for "my dev wrapped" (or "meu dev wrapped"). Needs Node 18+. `gh` is optional (for `--github`). To pull your tasks, connect your tracker to Claude Code first (Linear, Atlassian/Jira, …); the skill uses the connector you already have.

## Language

The page comes in English or Portuguese. Claude picks the language you're talking to it in. Running the script by hand, `--lang en|pt` decides; without it, the OS locale (`LC_ALL`, `LANG`) is used, and English is the default.

## Run by hand

```bash
node scripts/wrapped.mjs --lang en --tasks linear-page1.json,linear-page2.json --github
```

| Flag | What it does |
|---|---|
| `--year 2026` | Year to wrap (default: current year) |
| `--lang en\|pt` | Page language |
| `--tasks a.json,b.json` | Raw tracker exports (see `references/tasks-format.md`) |
| `--github` | Fetch your closed GitHub issues and count merged PRs with `gh` |
| `--repos ~/work,~/oss` | Extra folders to look for git repos in |
| `--author me@old.com` | Extra git identity to count as you |
| `--name Alex` | Name on the cover |
| `--chat <export.zip>` | Add claude.ai chats (claude-wrapped feature) |
| `--no-claude`, `--no-git` | Skip a source |
| `--out <dir>` | Output folder (default `~/dev-wrapped/`) |
| `--no-open` | Don't open the browser |

Output: `dev-wrapped-<year>.html` (self-contained page) and `dev-wrapped-<year>.json`.

## Privacy

Everything is computed locally and nothing is uploaded. The share card has numbers only: no task titles, no repo names. Details in [SECURITY.md](SECURITY.md).

## Credits

The Claude Code scanner, music engine and shapes come from [claude-wrapped](https://github.com/nateherkai/claude-wrapped) by Nate Herk (MIT).
