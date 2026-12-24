# 01: Ship the my-skills package and CLI

Blocked by: None (can start immediately)
Status: resolved

## What to build

Users can install the fork alongside upstream `skills` and invoke it as `my-skills`.

- [ ] The packed npm package is named `my-skills` and provides a working `my-skills` command. Its binaries leave the existing upstream `skills` command available.
- [ ] Help and command examples use `my-skills`. Existing subcommands, flags, aliases, and Skill source formats continue to work.
- [ ] The package preserves its programmatic entry points, named exports, and call behavior. The API snapshot check passes.
- [ ] A packed-package test checks the command and library entry points. CLI preview snapshots reflect the changed output.

## Answer

Implemented on `integration/custom-agents`. The package and primary binary are now `my-skills`, user-facing CLI text and preview snapshots use the new name, and packed-package tests cover the command and library entry points.
