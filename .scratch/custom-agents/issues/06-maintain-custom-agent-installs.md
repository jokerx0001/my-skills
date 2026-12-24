# 06: Update, restore, and sync Skills for custom Agents

Blocked by: 03 (Add and override Agents in user configuration)
Status: resolved

## What to build

Users can keep Skills for their custom Agents current, restore them from a lock file, and sync Skills from installed packages.

- [ ] `update` places changed Skill content in the configured Agent directory and refreshes the existing lock entry through the standard update flow.
- [ ] `install` restores a Skill from an existing project lock file to the configured Agent directory using the existing target selection and installation mode rules.
- [ ] `sync` installs Skills from `node_modules` into the configured Agent's project-level Skill directory.
- [ ] CLI tests exercise all three flows and assert installed content, target paths, and lock-file behavior. Existing source resolution, security checks, and lock-file compatibility remain covered by the upstream suite.

## Answer

Implemented on `integration/custom-agents`. Existing update, lock restore, and sync pipelines now use configured project and global directories through the shared target resolver, including creation of configured project roots.
