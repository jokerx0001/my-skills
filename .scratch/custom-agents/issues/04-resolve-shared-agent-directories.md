# 04: Honor Agent directory overrides and shared targets

Blocked by: 03 (Add and override Agents in user configuration)
Status: resolved

## What to build

Agent installation follows the configured Skill directory and writes a Skill once when multiple selected Agents target the same directory.

- [ ] Overriding a built-in Agent's Skill directory sends the installation to the configured directory. An overridden Universal Agent uses the explicit directory as an independent target in the affected scope.
- [ ] Selecting two Agents with the same resolved Skill directory produces one effective installation. Copy and symlink modes retain their established behavior.
- [ ] CLI tests verify the installation paths, effective target count, and symlink destination where applicable. The existing installer path safety checks still apply.

## Answer

Implemented on `integration/custom-agents`. Explicit directory overrides bypass Universal canonical sharing in the affected scope, project roots resolve consistently, and copy installs are grouped by effective directory so shared targets receive one installation.
