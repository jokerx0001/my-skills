# 02: Install Skills for WorkBuddy

Blocked by: None (can start immediately)
Status: ready-for-agent

## What to build

Users can install Skills for WorkBuddy using the Agent configuration shipped with the CLI.

- [ ] WorkBuddy appears in the Agent picker without requiring the WorkBuddy app to be installed. `--agent workbuddy` and `--agent '*'` both select it.
- [ ] Project-level and user-level installs land in their respective WorkBuddy Skill directories and follow the existing copy, symlink, and automatic mode behavior.
- [ ] The package includes the sparse `agents.json` baseline and the installed command can read it outside the source checkout. An invalid packaged baseline fails the build.
- [ ] CLI tests exercise Agent selection and both installation scopes. Programmatic calls retain the built-in Agent set and existing filesystem behavior.
