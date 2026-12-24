Status: ready-for-agent

# Custom Agent Configuration for my-skills

## Problem Statement

The forked `skills` CLI can install Skills for its built-in Agent list, but users cannot add a tool that is absent from that list. WorkBuddy and private tools may already have a Skill directory, yet the installer cannot present them as installation targets. Users also need personal overrides without changing the fork's packaged defaults.

## Solution

Ship the fork as `my-skills` and preserve the existing `skills` CLI behavior. Add a packaged `agents.json` baseline and a user-level `~/.config/my-skills/agents.json` override file.

The CLI merges the built-in Agent definitions, the packaged baseline, and the user's overrides. The merged Agent configuration participates in the existing Agent picker, `--agent` validation, project and global installation, update, remove, list, install, sync, and lock-file behavior.

The packaged baseline includes WorkBuddy. Users can add their own Agent or override an existing Agent's display name and Skill directories. The fork keeps the original programmatic exports and API behavior. Custom Agent configuration is a CLI feature and does not introduce implicit disk configuration reads into the programmatic API.

## User Stories

1. As a CLI user, I want to run `my-skills` with the same commands and options as `skills`, so that the fork remains a drop-in replacement for the original CLI behavior.
2. As a CLI user, I want the original Skill source formats to keep working, so that local directories, GitHub sources, GitLab sources, generic Git URLs, downloads, and Well-Known sources retain their existing behavior.
3. As a WorkBuddy user, I want WorkBuddy to appear in the Agent selection list, so that I can install Skills into WorkBuddy's Skill directories.
4. As a WorkBuddy user, I want project and global WorkBuddy Skill directories to be configured separately, so that project installs and user installs resolve to the correct locations.
5. As a repository maintainer, I want to define packaged custom Agents in `agents.json`, so that every user of the package sees the repository's default Agent targets.
6. As a user, I want to add custom Agents in `~/.config/my-skills/agents.json`, so that I can configure private tools without editing the package.
7. As a user, I want my Agent configuration to override the packaged configuration, so that personal paths and display names take precedence.
8. As a user, I want a custom Agent to have a project Skill directory and a global Skill directory, so that it follows the same scope model as built-in Agents.
9. As a user, I want to invoke `my-skills add ... --agent <custom-agent>`, so that a custom Agent participates in the existing installation flow.
10. As a user, I want custom Agents to appear in the interactive Agent picker, so that I can choose them without memorizing every identifier.
11. As a user, I want custom Agents to work with `--agent '*'`, so that the existing all-Agent installation behavior includes configured Agents.
12. As a user, I want custom Agents to work with project scope, so that their project Skill directory receives the same symlink or copy behavior as built-in Agents.
13. As a user, I want custom Agents to work with global scope, so that their global Skill directory receives the same behavior as built-in Agents.
14. As a user, I want custom Agents to participate in `my-skills update`, so that installed Skills remain current through the existing lock-file update flow.
15. As a user, I want custom Agents to participate in `my-skills remove`, so that removal cleans the same managed targets as installation.
16. As a user, I want custom Agents to appear in `my-skills list`, so that the installed Skill report reflects their target directories.
17. As a user, I want custom Agents to work with `my-skills install`, so that existing lock files can restore installations using the configured paths.
18. As a user, I want custom Agents to work with `my-skills sync`, so that the existing synchronization command recognizes their directories.
19. As a user, I want two Agents pointing at the same Skill directory to be deduplicated, so that a Skill is installed once and managed consistently.
20. As a user, I want overriding a built-in Agent's Skill path to use the configured path directly, so that the command follows my explicit configuration.
21. As a user, I want an overridden Universal Agent to use the configured directory as an independent target, so that the explicit path takes precedence over the original shared-directory classification.
22. As a user, I want unknown JSON fields to be ignored silently, so that unrelated metadata does not affect installation.
23. As a user, I want malformed user JSON to produce a warning and be ignored, so that built-in Agents and valid packaged configuration continue to work.
24. As a user, I want a malformed user Agent entry to produce a warning and be ignored, so that other valid Agent entries remain usable.
25. As a user, I want a missing or invalid path field to make only that Agent unavailable, so that one invalid custom entry does not disable other Agents.
26. As a package maintainer, I want the packaged `agents.json` to be validated during build and test, so that an invalid baseline cannot be shipped.
27. As a package user, I want the packaged baseline to be included with the installed package, so that `my-skills` does not need access to the source Git repository at runtime.
28. As a user of the original library entry points, I want the existing exports and call behavior preserved, so that existing code importing the package does not break.
29. As a user, I want custom Agent configuration to remain a CLI feature, so that programmatic calls do not gain hidden filesystem reads.
30. As a user, I want the original symlink, copy, and automatic installation mode behavior preserved, so that the fork does not impose a new installation policy.
31. As a user, I want the original source security checks and path safety checks preserved, so that adding custom Agents does not weaken installation safety.
32. As a user, I want the original lock-file format and lifecycle preserved, so that existing installations remain restorable and updatable.
33. As a user, I want the existing CLI aliases and subcommands to remain available under `my-skills`, so that scripts and habits continue to work.
34. As a user who already has `skills` installed, I want `my-skills` to use its own command name, so that installing the fork does not replace or alter the original `skills` command.

## Implementation Decisions

- The fork remains based on the upstream `skills` implementation and its existing CLI architecture.
- The package and primary binary are renamed to `my-skills`. A `skills` binary alias is not added.
- The packaged `agents.json` is a sparse baseline. It contains only WorkBuddy and any future custom or overridden Agents. Built-in Agent definitions remain in the upstream implementation.
- The user-level `agents.json` is loaded from `~/.config/my-skills/agents.json`.
- Agent configuration is merged in this order, with later values taking precedence. Built-in definitions, packaged baseline, then user configuration.
- A new custom Agent supplies `name`, `projectSkillDir`, and `globalSkillDir`. An override of an existing Agent may provide only the fields it changes, inheriting the remaining built-in values.
- `projectSkillDir` resolves relative to the current project. `globalSkillDir` resolves relative to the user's home directory. Absolute paths and home-prefixed paths follow the existing path-resolution behavior.
- Configuration handling reads only the fields needed by the Agent configuration. Unknown fields are ignored without warnings.
- Invalid user JSON produces a warning and causes the complete user file to be ignored. An invalid user Agent entry produces a warning and causes only that entry to be ignored.
- The packaged baseline is validated during build or test. A malformed packaged baseline is a build failure rather than a recoverable runtime case.
- A configured Agent is available in the CLI Agent list without a separate installation detector. Custom Agents have no additional detection, migration, `use`, subagent, or frontmatter transformation behavior.
- Existing Agent selection, target calculation, installation, symlink and copy behavior, update, remove, list, install, sync, lock-file handling, source resolution, and security checks are reused.
- If an overridden built-in Agent changes its Skill directory, the configured directory determines the target behavior. The original Universal sharing relationship is not retained for that override.
- Programmatic exports and existing API behavior remain compatible. User-level Agent configuration is not read implicitly by programmatic calls.
- No `--path` lifecycle, repository-level installation record, persistent clone directory, `git pull` update model, or direct local-source linking model is added.

## Testing Decisions

- Tests use the existing `runCli` test helper for command-line integration. It launches the real CLI in isolated temporary HOME and project directories and checks observable results.
- Tests must assert external behavior such as exit codes, warnings, command output, installed directory paths, symlink targets, lock-file entries, and preserved original behavior.
- A CLI integration scenario covers packaged WorkBuddy configuration, user-level custom Agents, field overrides, project and global scopes, and Agent selection.
- A CLI integration scenario covers malformed user JSON, invalid user entries, silent unknown-field handling, and continued operation of valid Agents.
- A CLI integration scenario covers update, remove, list, install, and sync behavior for a custom Agent.
- A CLI integration scenario covers two Agents sharing a directory and verifies one effective installation.
- Existing upstream installer, update, remove, source, lock, and CLI tests remain required to pass unchanged where their behavior is unrelated to custom Agent configuration.
- Existing unit-test conventions remain in place for configuration parsing and Agent definition helpers. The core behavior test remains the real CLI command flow through `runCli`.
- Validation includes the upstream build, type check, complete test suite, and focused custom Agent CLI tests.

## Out of Scope

- A separate `--path` target lifecycle.
- `installed.json` or another repository-level installation registry.
- Persistent Git checkouts under a managed source directory.
- Repository-level `git pull` update commands.
- New repository-level deletion commands.
- Direct symlinks from local source repositories into Agent directories.
- A new installation mode or a forced Symlink default.
- A second installer, updater, remover, lock-file format, or source resolver.
- Automatic detection or advanced built-in capabilities for custom Agents.
- A `skills` binary alias that could conflict with the upstream installation.
- Changes to the user's original `skills` installation.

## Further Notes

The fork is located at `/Users/jokerx/project/my-skills`. The original personal Skill repository remains separate at `/Users/jokerx/project/skill`.

The repository glossary defines the terms Skill, Agent, Agent installation, custom Agent, Agent configuration, project Skill directory, and user Skill directory. The specification uses those terms consistently.
