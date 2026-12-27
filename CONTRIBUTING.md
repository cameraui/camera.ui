# camera.ui Contributing Guide

Thanks for your interest in contributing to camera.ui. Before you submit something, please read through the following guidelines:

- [Issue Reporting Guidelines](#issue-reporting-guidelines)
- [Pull Request Guidelines](#pull-request-guidelines)
- [Development Setup](#development-setup)
- [Scripts](#scripts)
- [Project Structure](#project-structure)

## Issue Reporting Guidelines

- Always use the [issue templates](https://github.com/cameraui/camera.ui/issues/new/choose) when opening an issue. The issue list is **exclusively** for bug reports and feature requests.
- For support and questions, use [GitHub Discussions](https://github.com/cameraui/camera.ui/discussions/new/choose), [Discord](https://discord.gg/bBGnGcbz8N), or [Reddit](https://www.reddit.com/r/cameraui/) instead. Support requests opened as issues are converted to discussions.
- For security vulnerabilities, please do **not** open a public issue. Follow the [Security Policy](./SECURITY.md) instead.
- Include your camera.ui version, deployment type (desktop app, Docker, Proxmox, bare-metal), relevant logs, and the steps that led to the problem. Issues without enough information to reproduce may be closed.
- Write issues and comments in your own words. AI tools are fine as a help, see the [AI Policy](./AI_POLICY.md).

## Pull Request Guidelines

### What kinds of Pull Requests are accepted?

- **Bug fix.** If it solves a specific issue, reference it in the PR (e.g. `fix #123`). If it fixes something not yet reported, describe the bug and how to reproduce it in the PR.
- **New feature.** Please open a [feature request](https://github.com/cameraui/camera.ui/issues/new/choose) or a discussion **first** so we can give feedback on the approach before you invest time. Features that only serve a very specific setup may be better suited as a [plugin](https://docs.cameraui.com/plugins/).
- **Translations.** Fixes to existing languages and new languages are both welcome, see [i18n](#i18n) below.
- **Chores.** Typos, comment clarity, small cleanups.
- **Code refactors** without a concrete benefit (bug fix, measurable performance, objectively better maintainability) are generally discouraged: they cost review time and risk regressions.

### Pull Request Checklist

- Base your PR on the **default branch** and keep it **small and focused**, one concern per PR.
- Check the "Allow edits from maintainers" box so maintainers can make small adjustments directly.
- Make sure lint, format, and type checks pass locally before pushing (see [Scripts](#scripts)).
- Avoid drive-by reformatting or unrelated changes. They bloat the diff and hide the actual change.
- There is no automated test suite in this repository yet, so please describe **how you verified your change** in the PR description (setup, steps, expected vs. actual behavior).
- Write clear, descriptive commit messages. There is no enforced commit convention, readability is what counts.
- If AI tools helped with the change, say how in the pull request and make sure you can explain every line. See the [AI Policy](./AI_POLICY.md).

### i18n

All user-facing strings in the UI must go through i18n. The texts live in the package [`@camera.ui/locales`](https://github.com/cameraui/locales), one file per topic:

- Use the text that is already there when it means the same thing. A new text goes into that package first, its [CONTRIBUTING](https://github.com/cameraui/locales/blob/main/CONTRIBUTING.md) explains the names.
- `npm run check:texts` in `ui/` finds names without a text and missing placeholders.
- Dates, numbers, sizes and durations go through `ui/src/common/format.ts`, they follow the chosen language.
- Translations and new languages are welcome there too, no code needed.

## Development Setup

You will need:

- **[Node.js](https://nodejs.org/)** v24 or newer and **git**
- **Python** 3.11 or newer, the server build runs `mypy` over the bundled Python plugin runtime
- **Go**, only if you work on Go-based plugin support

The setup script checks the prerequisites and tells you if something is missing.

```bash
# 1. Clone including submodules
git clone --recurse-submodules https://github.com/cameraui/camera.ui.git
cd camera.ui

# 2. Install dependencies for all packages and link the workspace
npm run setup

# 3. Build everything
npm run build
```

### Development workflow

Run the server and the web UI in two terminals:

```bash
# Terminal 1: the camera.ui server, auto-restarts on changes
cd service && npm run watch

# Terminal 2: the web UI with hot reload
cd ui && npm run dev
```

Then open the URL Vite prints. The `watch:alt` / `dev:alt` script variants run a second, isolated instance on different ports, useful for testing multi-instance and worker setups.

## Scripts

Run from the **repository root** (they apply to all packages):

| Script | What it does |
| --- | --- |
| `npm run setup` | Install dependencies everywhere, link the workspace, check prerequisites |
| `npm run build` | Build all packages (service, server, ui) |
| `npm run lint` | ESLint with auto-fix across the repo |
| `npm run format` | Prettier across the repo |

Per package:

| Script | Where | What it does |
| --- | --- | --- |
| `npm run watch` | `service/` | Run the server in dev mode (nodemon) |
| `npm run dev` | `ui/` | Vite dev server with HMR |
| `npm run type-check` | `ui/` | `vue-tsc` over the UI (also enforces locale key parity) |
| `npm run check` | `server/` | `tsc --noEmit` over the server |
| `npm run build` | `server/` | Full server build including `mypy` over the Python runtime |

## Project Structure

| Path | What it is |
| --- | --- |
| `service/` | The `camera.ui` npm package, a thin launcher/CLI that installs, updates, and runs the server |
| `server/` | The camera.ui server (Node.js / Fastify / TypeScript): API, streaming, recording, detection, plugin host |
| `ui/` | The web interface (Vue 3 / Vite / TypeScript), built into `server/dist/interface` |
| `externals/` | Git submodules for shared packages: `sdk`, `rpc`, `common`, `cli`, `plugins` |
| `scripts/` | Build, lint, format, and release tooling for the whole repo |

Changes to code under `externals/` belong in the respective repositories ([cameraui/sdk](https://github.com/cameraui/sdk), [cameraui/rpc](https://github.com/cameraui/rpc), [cameraui/common](https://github.com/cameraui/common), [cameraui/cli](https://github.com/cameraui/cli), [cameraui/plugins](https://github.com/cameraui/plugins)). Please open your PR there.

## Credits

Thank you to everyone who reports bugs, improves translations, writes plugins, and contributes code. You make camera.ui better.
