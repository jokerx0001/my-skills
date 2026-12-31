# my-skills

**Add your own agent to the skills CLI with a single JSON entry.**

`my-skills` is a fork of [Vercel's skills CLI](https://github.com/vercel-labs/skills) that lets you add installation targets through configuration. If your team's agent has its own skill directories, you can start using it right away without waiting for upstream support or rebuilding the CLI.

## Add a custom agent

Suppose your team's agent reads skills from `.team-agent/skills` in each project and `~/.team-agent/skills` for your user account. Add this entry to `~/.config/my-skills/agents.json`, creating the file if needed.

```json
{
  "team-agent": {
    "name": "Team Agent",
    "projectSkillDir": ".team-agent/skills",
    "globalSkillDir": ".team-agent/skills"
  }
}
```

The CLI resolves `projectSkillDir` relative to the current project and `globalSkillDir` relative to your home directory. To install a local skill for this agent, run the following command from your project directory.

```bash
npx @jokerx0001/my-skills add ./my-skill --agent team-agent
```

Append `-g` to install the skill for your user account. You can then list, update, and remove skills with the usual CLI commands.

The same file lets you override an existing agent's display name or directories. Use its agent ID and include only the fields you want to change.

This fork ships with [WorkBuddy](agents.json) configured as an installation target. Use `--agent workbuddy` to select it directly.

## Built-in agents

<!-- agent-list:start -->
Supports **OpenCode**, **Claude Code**, **Codex**, **Cursor**, and [74 more](docs/agents.md).
<!-- agent-list:end -->

<p>
  <a href="https://vercel.com/labs#labs-products"><img alt="Vercel Labs Product" src="https://img.shields.io/badge/LABS-PRODUCT-0a0a0a.svg?style=for-the-badge&amp;logo=Vercel&amp;labelColor=000000" height="28"></a>
  <a href="https://www.npmjs.com/package/@jokerx0001/my-skills"><img alt="npm version: @jokerx0001/my-skills" src="https://img.shields.io/npm/v/@jokerx0001/my-skills.svg?style=for-the-badge&amp;labelColor=000000" height="28"></a>
  <a href="https://github.com/jokerx0001/my-skills/blob/main/LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/jokerx0001/my-skills.svg?style=for-the-badge&amp;labelColor=000000" height="28"></a>
  <a href="https://www.npmjs.com/package/@jokerx0001/my-skills"><img alt="npm downloads per month: @jokerx0001/my-skills" src="https://img.shields.io/npm/dm/@jokerx0001/my-skills.svg?style=for-the-badge&amp;labelColor=000000&amp;label=npm%20downloads" height="28"></a>
  <a href="https://skills.sh/vercel-labs/skills"><img alt="skills.sh" src="https://skills.sh/b/vercel-labs/skills?style=for-the-badge" height="28"></a>
</p>

## Quick Start

Requires Node.js >= 22.20. Install to the current project by default; pass `-g` for user-wide installs:

```bash
# Add skills from a repo (interactive)
npx @jokerx0001/my-skills add vercel-labs/agent-skills

# Target one skill and agent
npx @jokerx0001/my-skills add vercel-labs/agent-skills --skill web-design-guidelines -a claude-code

# Search skills.sh
npx @jokerx0001/my-skills find

# Run one skill without installing (omit --agent to print the prompt)
npx @jokerx0001/my-skills use vercel-labs/agent-skills@web-design-guidelines --agent claude-code

# Sync skills bundled in npm dependencies and package.json
npx @jokerx0001/my-skills sync -y

# Restore project skills from skills-lock.json
npx @jokerx0001/my-skills install

# Scaffold a new SKILL.md
npx @jokerx0001/my-skills init my-skill
```

## Commands

| Command | Description |
| --- | --- |
| [`npx @jokerx0001/my-skills add <source>`](docs/commands.md#my-skills-add) | Install skills from git repos, URLs, or local paths |
| [`npx @jokerx0001/my-skills find [query]`](docs/commands.md#my-skills-find) | Search for skills |
| [`npx @jokerx0001/my-skills install`](docs/commands.md#my-skills-install) | Restore skills from `skills-lock.json` |
| [`npx @jokerx0001/my-skills sync`](docs/commands.md#my-skills-sync) | Sync skills from npm packages and `package.json` |
| [`npx @jokerx0001/my-skills list`](docs/commands.md#my-skills-list) | List installed skills |
| [`npx @jokerx0001/my-skills use <source>@<skill>`](docs/commands.md#my-skills-use) | Run one skill without installing |
| [`npx @jokerx0001/my-skills check`](docs/commands.md#my-skills-check) | Check for updates and local changes |
| [`npx @jokerx0001/my-skills update [skills...]`](docs/commands.md#my-skills-update) | Update installed skills |
| [`npx @jokerx0001/my-skills remove [skills...]`](docs/commands.md#my-skills-remove) | Remove installed skills |
| [`npx @jokerx0001/my-skills init [name]`](docs/commands.md#my-skills-init) | Create a `SKILL.md` template |
| [`npx @jokerx0001/my-skills config`](docs/commands.md#my-skills-config) | View, edit, and validate YAML config |

Run `npx @jokerx0001/my-skills --help` or read the [CLI reference](docs/commands.md) for all flags and source formats.

## Lock File Content Hash

`skills-lock.json` (version 2) stores a `computedHash` for each project skill over the files installed into `.agents/skills/<name>`. `list`, `check`, and `install --frozen-lockfile` compare it against disk. External tools can reproduce it:

1. Collect every file in the skill folder, skipping `metadata.json`, `.git`, `__pycache__`, and `__pypackages__`. Follow symlinks to files or folders; skip broken symlinks, loops, symlinks into `.git`, and symlinks outside the limit (repo root for `github`, `gitlab`, and `git` sources; skill folder for local paths).
2. Normalize each file path relative to the skill folder with `/` separators.
3. Replace CRLF with LF in text files (files without a NUL byte). Leave binary files unchanged.
4. Sort files by raw UTF-8 path bytes (no locale-aware sort).
5. Feed `path`, NUL, decimal ASCII byte length (after step 3), NUL, and file content for each file into one SHA-256 digest.
6. Format the digest as lowercase hex.

Test vectors:

| Files | `computedHash` |
| --- | --- |
| none | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` |
| `SKILL.md` = `# hi\n` | `93c36952d8843b33e68ae970ebabcc03e1687c9bb0dd1ecaf357060318952f55` |
| `SKILL.md` = `a\n`, `docs/b.md` = `b\n` | `b22c4d22aa319d2924312fa18fcbfedc88fa89c74dbd8f298c683e1caf7b7f24` |

The last vector equals `printf 'SKILL.md\0002\000a\ndocs/b.md\0002\000b\n' | sha256sum`.

Git entries also store `commit`. `my-skills install` (with or without `--frozen-lockfile`) and `my-skills sync --frozen-lockfile` fetch that commit instead of the latest commit on `ref`, keeping `computedHash` stable after upstream changes. `my-skills update` advances `commit` and backfills it on older entries. The Git host must support fetching commits by SHA (GitHub and GitLab do).

Skills installed with `--rename` hash the installed copy (whose `SKILL.md` frontmatter holds the new `name`), so the hash differs from upstream.

Reading a v1 lock upgrades it offline: installed skills matching their v1 hash receive a computed v2 hash; other entries receive an empty hash until `my-skills install` refetches them (`--frozen-lockfile` fails until then).

## Documentation

- [CLI reference](docs/commands.md): source formats, flags, sync, restore, and config
- [Supported agents](docs/agents.md): agent IDs, skill directories, and feature matrix
- [Creating skills](docs/creating-skills.md): `SKILL.md` frontmatter, discovery paths, and plugin manifests
- [Troubleshooting and configuration](docs/troubleshooting.md): common fixes, env vars, submodules, and telemetry
- [Programmatic API](docs/api.md): library entry (`import { installSkills } from '@jokerx0001/my-skills'`)

## Telemetry

`skills` sends anonymous usage telemetry. Set `DISABLE_TELEMETRY=1` or `DO_NOT_TRACK=1` to disable telemetry and security-audit requests. See [telemetry details](docs/troubleshooting.md#telemetry).

## Related Links

- [Skills Directory](https://skills.sh)
- [Agent Skills Specification](https://agentskills.io)
- [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills)

## License

[MIT License](LICENSE).
