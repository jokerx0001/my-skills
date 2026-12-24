import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { describe, expect, it } from 'vitest';
import { getSupportedAgents } from '../src/api/agents.ts';
import { runCli } from '../src/utils/test-utils.ts';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

function createSkillSource(): string {
  const source = mkdtempSync(join(tmpdir(), 'workbuddy-source-'));
  writeFileSync(
    join(source, 'SKILL.md'),
    '---\nname: workbuddy-test\ndescription: WorkBuddy test skill\n---\nBody\n'
  );
  return source;
}

describe('packaged WorkBuddy Agent', () => {
  it('ships a valid sparse baseline without changing the programmatic Agent set', () => {
    const baseline = JSON.parse(readFileSync(join(repoRoot, 'agents.json'), 'utf8')) as Record<
      string,
      Record<string, string>
    >;
    expect(baseline).toEqual({
      workbuddy: {
        name: 'WorkBuddy',
        projectSkillDir: '.workbuddy/skills',
        globalSkillDir: '.workbuddy/skills',
      },
    });
    expect(getSupportedAgents().some((agent) => agent.id === 'workbuddy')).toBe(false);
  });

  it('selects WorkBuddy by id and wildcard for project installs', () => {
    const project = mkdtempSync(join(tmpdir(), 'workbuddy-project-'));
    const source = createSkillSource();
    try {
      const selected = runCli(['add', source, '--agent', 'workbuddy', '--copy', '-y'], project);
      expect(selected.exitCode).toBe(0);
      expect(existsSync(join(project, '.workbuddy', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(
        true
      );

      const wildcardProject = mkdtempSync(join(tmpdir(), 'workbuddy-wildcard-'));
      try {
        const wildcard = runCli(['add', source, '--agent', '*', '--copy', '-y'], wildcardProject);
        expect(wildcard.exitCode).toBe(0);
        expect(
          existsSync(join(wildcardProject, '.workbuddy', 'skills', 'workbuddy-test', 'SKILL.md'))
        ).toBe(true);
      } finally {
        rmSync(wildcardProject, { recursive: true, force: true });
      }
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('installs WorkBuddy skills into the user-level directory', () => {
    const project = mkdtempSync(join(tmpdir(), 'workbuddy-global-project-'));
    const home = mkdtempSync(join(tmpdir(), 'workbuddy-home-'));
    const source = createSkillSource();
    try {
      const result = runCli(
        ['add', source, '--agent', 'workbuddy', '--copy', '--global', '-y'],
        project,
        { HOME: home, USERPROFILE: home }
      );
      expect(result.exitCode).toBe(0);
      expect(existsSync(join(home, '.workbuddy', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(true);
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });
});
