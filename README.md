# Polaris Flow

Polaris Flow is an all-in-one workflow platform for AI coding environments. It provides installation, OpenSpec workflow schema configuration, skill distribution, and a local dashboard — from project setup through change tracking to visualization.

## Core capabilities

| Capability | Description | Primary locations |
| --- | --- | --- |
| **Install** | Initialize workflow tooling in user projects and supported AI platforms | `src/commands/init.ts`, `src/core/` |
| **Workflow schema** | Ship and configure OpenSpec schemas (backend / frontend / test, etc.) | `assets/`, `src/core/` |
| **Skills** | Bundle and distribute workflow skills (EN/ZH) to target platforms | `assets/skills/`, `assets/skills-zh/`, `assets/manifest.json` |
| **Dashboard** | Local workbench: one process serves both the API and the web UI | `dashboard/` (frontend), `src/dashboard/` (API) |
| **Lifecycle** | Status, doctor, update, uninstall, remove | `src/commands/` |

## Related repositories

| Repository | Relationship |
| --- | --- |
| **polaris-flow** (this repo) | Workflow platform: CLI + schema + skills + Dashboard (frontend and API) |
| **polaris-flow2** | Historical OpenSpec schema and skill content; content may be migrated into this repo over time |

The former `polaris-web` and `polaris-cli` repositories were merged into this repo on 2026-09-18.

## Requirements

- Node.js >= 20
- pnpm 10.18.3

## Development

```bash
pnpm install
pnpm run build
pnpm test
node bin/polaris-flow.js --version
```

## Commands (`polaris`)

User-facing CLI only (runtime hooks use `polaris-flow`):

- `polaris init` — install workflow, schemas, and skills into a project
- `polaris status` — show active changes and workflow status
- `polaris dashboard` — start the local workbench (API + web UI on a single port; `--api-only` for frontend HMR dev)
- `polaris doctor` — diagnose environment, schema, and skill installation
- `polaris update` — update the program, workflow assets, and dependencies (scope selectable)
- `polaris uninstall` — uninstall the Polaris framework (global program); optionally clean up registered projects
- `polaris remove` — opt the current project out of Polaris support (removes in-project Polaris artifacts; scope selectable, assets by default)

Besides installing the workflow, `polaris init` does three more things: when the project is not under git yet, it asks for the main branch name (`main` / `master`; `main` under `--yes`) and runs `git init`; it creates the worktree container `.worktree/` inside the project (one sub-directory per task's worktree; registered in `.git/info/exclude`, never committed); and at the end it reminds you that `git flow init` is optional (reminder only, never run for you; without it Polaris runs tasks in simple branch mode — a `feature/<task_id>` branch off the main branch; gives the install command when git-flow is not installed).

### `polaris update` scope

Three layers, independently selectable; all by default.

| Layer | Members | Notes |
|---|---|---|
| `program` | — | The CLI itself (npm package). Detects the package manager in use and installs `@latest` globally; degrades to a hint under `npx` |
| `assets` | `skills` `commands` `agents` `rules` `hooks` | Gated by asset source fingerprints; skipped entirely when on-disk content already matches |
| `deps` | `openspec` `superpowers` `codegraph` | Reuses the installers from `init` |

| Option | Description |
|---|---|
| `--only <items>` | Only update the listed targets (comma-separated, groups allowed); mutually exclusive with `--skip` |
| `--skip <items>` | Update everything except the listed targets |
| `--force` | Ignore asset source fingerprints and rewrite the selected targets |
| `--prune` | Remove stale artifacts in Polaris-owned directories (currently `skills` / `commands`) |
| `--lang <lang>` | Skill language: `zh` or `en`; defaults to `.polaris/config.yaml` |
| `--scope <scope>` | Install scope: `project` or `global`; defaults to `.polaris/config.yaml` |
| `--json` | Output structured JSON |

Examples: `polaris update --only skills,commands`, `polaris update --skip deps`, `polaris update --only assets --prune`

### `polaris uninstall` framework uninstall

Removes the Polaris global program: `~/.polaris` (including the global project registry `projects.json`) plus global npm `polaris-flow` (located by actual install position, including the `~/.polaris/cli` candidate prefix and `npm link`-style symlinks).

The uninstall **first asks whether to also uninstall the companion global tools (OpenSpec, Superpowers, CodeGraph)**: only on "yes" are they removed too (superpowers via `npx skills remove`); "no" (default) keeps all three. It then reads the project registry and lets you **multi-select** (space to toggle, none is fine) registered projects to clean up; selected projects get their Polaris content removed at both the `assets` and `deps` layers. Interactive only (no `--yes`); exits with an error in non-interactive terminals; `--dry-run` previews the plan without deleting.

Examples: `polaris uninstall` (companion tools → multi-select projects → confirm), `polaris uninstall --dry-run`

### `polaris remove` opt out of Polaris support

Run `polaris remove` in the project root to opt the **current project** out of Polaris support (the working directory is the project root; no path argument). The command first checks whether Polaris artifacts exist: if they do, it announces "Polaris will be removed from this project", lists the plan, and asks for confirmation (`--yes` to skip, `--dry-run` to preview only); if not, it says so. Mirrors the update layers; `assets` by default.

| Layer | Removes |
|---|---|
| `assets` | `.polaris/`, per-platform `skills/polaris`, `commands/psfl`, managed hook entries |
| `deps` | in-project `openspec` / `codegraph` artifacts (`openspec/`, matching skills/commands) |

- `--targets assets|deps|all` (default `assets`); `--keep-data` keeps `.polaris` runtime data (tasks/sessions/metrics/archive); `--yes` / `--dry-run` / `--json`
- After removal the project is unregistered from the global project registry (`~/.polaris/projects.json`); skipped when not registered, untouched under `--dry-run`
- `agents` / `rules` are not removed (shared with user-owned content); `superpowers` is a standalone skill pack and is also left untouched
- The `.worktree/` container is **kept by default** (it may hold unmerged worktrees): removal is opt-in via a separate interactive prompt; `--yes` and `--dry-run` never ask and always keep it

Examples: `polaris remove --targets deps --dry-run`, `polaris remove --targets all --yes`

## License

MIT
