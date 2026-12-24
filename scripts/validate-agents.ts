#!/usr/bin/env node

import { homedir } from 'os';
import { readFileSync } from 'fs';
import { join } from 'path';
import { agents } from '../src/agents/definitions.ts';

let hasErrors = false;

function error(message: string) {
  console.error(message);
  hasErrors = true;
}

/**
 * Checks for duplicate `displayName` values among the agents.
 *
 * Iterates through the `agents` object, collecting all `displayName` values (case-insensitive)
 * and mapping them to their corresponding agent keys. If any `displayName` is associated with
 * more than one agent, an error is reported listing the duplicate names and their keys.
 *
 * @throws Will call the `error` function if duplicate display names are found.
 */

function checkDuplicateDisplayNames() {
  const displayNames = new Map<string, string[]>();

  for (const [key, config] of Object.entries(agents)) {
    const name = config.displayName.toLowerCase();
    if (!displayNames.has(name)) {
      displayNames.set(name, []);
    }
    displayNames.get(name)!.push(key);
  }

  for (const [name, keys] of displayNames) {
    if (keys.length > 1) {
      error(`Duplicate displayName "${name}" found in agents: ${keys.join(', ')}`);
    }
  }
}

/**
 * Checks for duplicate `skillsDir` and `globalSkillsDir` values among agents.
 *
 * Iterates through the `agents` object, collecting all `skillsDir` and normalized `globalSkillsDir`
 * paths. If any directory is associated with more than one agent, an error is reported listing the
 * conflicting agents.
 *
 * @remarks
 * - The `globalSkillsDir` path is normalized by replacing the user's home directory with `~`.
 * - Errors are reported using the `error` function.
 *
 * @throws Will call `error` if duplicate directories are found.
 */

function checkDuplicateSkillsDirs() {
  const skillsDirs = new Map<string, string[]>();
  const globalSkillsDirs = new Map<string, string[]>();

  for (const [key, config] of Object.entries(agents)) {
    if (!skillsDirs.has(config.skillsDir)) {
      skillsDirs.set(config.skillsDir, []);
    }
    skillsDirs.get(config.skillsDir)!.push(key);

    const globalPath = config.globalSkillsDir?.replace(homedir(), '~');
    if (globalPath) {
      if (!globalSkillsDirs.has(globalPath)) {
        globalSkillsDirs.set(globalPath, []);
      }
      globalSkillsDirs.get(globalPath)!.push(key);
    }
  }

  for (const [dir, keys] of skillsDirs) {
    if (keys.length > 1) {
      error(`Duplicate skillsDir "${dir}" found in agents: ${keys.join(', ')}`);
    }
  }

  for (const [dir, keys] of globalSkillsDirs) {
    if (keys.length > 1) {
      error(`Duplicate globalSkillsDir "${dir}" found in agents: ${keys.join(', ')}`);
    }
  }
}

function checkPackagedAgents() {
  const path = join(import.meta.dirname, '..', 'agents.json');
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch (cause) {
    error(`Invalid packaged agents.json: ${(cause as Error).message}`);
    return;
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    error('Invalid packaged agents.json: expected an object');
    return;
  }
  for (const [id, entry] of Object.entries(value)) {
    const candidate = entry as Record<string, unknown>;
    if (!/^[a-z][a-z0-9-]*$/u.test(id) || Object.hasOwn(agents, id)) {
      error(`Invalid packaged agent id "${id}"`);
    } else if (
      candidate === null ||
      typeof candidate !== 'object' ||
      Array.isArray(candidate) ||
      typeof candidate.name !== 'string' ||
      candidate.name.trim() === '' ||
      typeof candidate.projectSkillDir !== 'string' ||
      candidate.projectSkillDir.trim() === '' ||
      typeof candidate.globalSkillDir !== 'string' ||
      candidate.globalSkillDir.trim() === ''
    ) {
      error(`Invalid packaged agent "${id}": name and skill directories are required`);
    }
  }
}

console.log('Validating agents...\n');

checkDuplicateDisplayNames();
checkPackagedAgents();
// It's fine to have duplicate skills dirs
// checkDuplicateSkillsDirs();

if (hasErrors) {
  console.log('\nValidation failed.');
  process.exit(1);
} else {
  console.log('All agents valid.');
}
