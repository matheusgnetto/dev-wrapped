# Task file format

`scripts/tasks.mjs` reads any JSON file passed with `--tasks`. It accepts:

- a plain array of records, or
- an object that holds the array under `issues`, `nodes`, `tasks`, `items`, `data`, `results`, `values` or `records` (nested one level is fine, e.g. Jira's `{ "issues": [...] }` or a Linear MCP page `{ "issues": [...], "hasNextPage": ... }`).

An optional top-level `"source": "Linear"` names the tracker on the page. Without it the source is guessed from the shape.

## Fields it looks for

For each field, the first path that has a value wins. Dates can be ISO strings or Unix timestamps (seconds or milliseconds).

| Meaning | Paths tried |
|---|---|
| id | `identifier`, `key`, `number`, `id`, `gid` |
| title | `title`, `summary`, `fields.summary`, `name` |
| completed at (required) | `completedAt`, `completed_at`, `closedAt`, `closed_at`, `resolutiondate`, `fields.resolutiondate`, `resolved`, `mergedAt`, `doneAt`, `date_done`, `date_closed` |
| created at | `createdAt`, `created_at`, `created`, `fields.created`, `date_created` |
| started at | `startedAt`, `started_at`, `date_started` |
| status | `statusType`, `statusCategory`, `fields.status.statusCategory.key`, `status.type`, `stateReason`, `state`, `status.status`, `status` |
| parent (makes it a sub-task) | `parentId`, `parent.identifier`, `parent.key`, `fields.parent.key`, `parent.id`, `parent.gid`, `parent`; also Jira `fields.issuetype.subtask` or a type named "sub-task" |
| labels | `labels`, `fields.labels`, `tags` (strings or objects with `name`) |
| type | `fields.issuetype.name`, `issuetype.name`, `issueType`, `type`, `resource_subtype` |
| board / team | `team`, `fields.project`, `project`, `list`, `projects.0`, then the repo from `repository_url` or `repository` |
| priority | `priority.value` (Linear 0–4), `priority.priority`, `priority.name`, `fields.priority.name`, `priority`, `priorityLabel` |

GitHub records get `owner/repo#number` as id, so equal issue numbers from different repos don't collide, and pull requests mixed into an issue search are skipped.

Records are dropped when they have no completion date, when their status says canceled, duplicate, won't do, rejected or not planned, or when they were completed in a different year. The same id from the same source counts once, so overlapping pages are fine.

## Kinds

Each task gets a kind from its labels, type and title:

- **bug**: bug, defect, incident, hotfix, error, or a title starting with `[BUG]`, `[FIX]` or `[HOTFIX]`
- **maintenance**: debt, chore, refactor, maintenance, cleanup, upgrade
- **feature**: feature, story, enhancement, feat
- **other**: everything else

## Minimal hand-made file

When a tracker's export isn't recognized, write this shape:

```json
{
  "source": "ClickUp",
  "tasks": [
    {
      "id": "CU-123",
      "title": "Fix checkout rounding",
      "createdAt": "2026-03-02T10:00:00Z",
      "startedAt": "2026-03-03T09:00:00Z",
      "completedAt": "2026-03-04T17:30:00Z",
      "labels": ["bug"],
      "parentId": "CU-100",
      "team": "Payments",
      "priority": "high"
    }
  ]
}
```
