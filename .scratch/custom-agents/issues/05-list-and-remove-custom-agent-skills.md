# 05: List and remove Skills for custom Agents

Blocked by: 03 (Add and override Agents in user configuration)
Status: resolved

## What to build

Users can see and remove Skills installed for a custom Agent through the standard CLI commands.

- [ ] After an install, `list` shows the Skill for the configured Agent. Filtering by that Agent ID works in the relevant scope.
- [ ] `remove` cleans the managed Skill targets for the configured Agent and applies the existing lock-file cleanup rules.
- [ ] CLI tests verify visible list results, the removed target, and lock-file behavior for configured project-level and user-level directories.

## Answer

Implemented on `integration/custom-agents`. Listing and filtering discover configured target directories, and removal cleans project/global targets with the existing lock-file lifecycle. CLI coverage includes configured Agent list and remove flows.
