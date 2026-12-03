# Security and privacy

## What this skill touches

- **Reads** `~/.claude/projects/**/*.jsonl`, `~/.claude/history.jsonl` and `~/.claude/stats-cache.json` (through the bundled claude-wrapped scanner), `git log` of your own repositories, `git config user.name` / `user.email`, and the task files you pass with `--tasks`.
- **Runs** only `git` (read-only: `log`, `rev-parse`, `config`), `gh` when you pass `--github` (read-only search API), and your OS "open file" command at the end.
- **Writes** only to the output folder (`~/dev-wrapped/` by default): one HTML page, one JSON file, and the claude-wrapped intermediate files under `.claude-part/`.
- **Network**: none from the scripts, except `gh` with `--github`. The generated page loads two fonts from Google Fonts. Tracker data is fetched by your Claude Code session through connectors you already authorized; the skill never asks for or stores API tokens.

## What ends up where

- The page and JSON stay on your computer. They contain repo names, label and board names, and the titles of your longest task and biggest parent task, so treat them as private.
- The **share card** (the PNG) contains only numbers, top languages, top labels, the busiest month and the personality. No task titles, no repo names, no prompts.
- `.gitignore` blocks generated pages, JSON and task exports, so a fork can't commit them by accident.

## Reporting a problem

Open a GitHub issue without attaching your generated files. If the problem involves private data, describe it in general terms and ask for a private channel first.
