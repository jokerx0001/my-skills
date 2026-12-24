# 03: Add and override Agents in user configuration

Blocked by: 02 (Install Skills for WorkBuddy)
Status: resolved

## What to build

Users can install Skills for private tools and change an existing Agent's display name or Skill directories through `~/.config/my-skills/agents.json`.

- [ ] A new entry supplies `name`, `projectSkillDir`, and `globalSkillDir`. It can be selected in the picker, by ID, and with `--agent '*'`.
- [ ] User values override packaged values, which override built-in values. A partial override inherits any omitted fields. Relative project and user directories resolve against the project and home, respectively. Absolute and home-prefixed paths follow the existing path-resolution behavior.
- [ ] Malformed JSON warns once and the CLI uses the built-in and packaged definitions. An invalid entry warns and is ignored independently of other entries, including when a new Agent omits a required path or a path field is invalid. Unknown fields are ignored silently.
- [ ] CLI tests verify both scopes, partial overrides, warning and fallback behavior, and that valid Agents remain usable. Library calls continue to work without loading user Agent configuration.

## Answer

Implemented on `integration/custom-agents`. The CLI loads `~/.config/my-skills/agents.json`, merges valid entries over packaged and built-in definitions, resolves project and home paths, warns on malformed values, and leaves library calls disk-free.
