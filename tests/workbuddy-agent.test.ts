import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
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

  it('installs packaged and built-in Agents into their user-level directories', () => {
    const project = mkdtempSync(join(tmpdir(), 'workbuddy-global-project-'));
    const home = mkdtempSync(join(tmpdir(), 'workbuddy-home-'));
    const source = createSkillSource();
    try {
      const result = runCli(
        ['add', source, '--agent', 'workbuddy', 'codebuddy', '--copy', '--global', '-y'],
        project,
        { HOME: home, USERPROFILE: home }
      );
      expect(result.exitCode).toBe(0);
      expect(existsSync(join(home, '.workbuddy', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(
        true
      );
      expect(existsSync(join(home, '.codebuddy', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(
        true
      );
      expect(existsSync(join(project, '.workbuddy', 'skills', 'workbuddy-test'))).toBe(false);
      expect(existsSync(join(project, '.codebuddy', 'skills', 'workbuddy-test'))).toBe(false);
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('uses explicit directories when overriding a built-in Universal Agent', () => {
    const project = mkdtempSync(join(tmpdir(), 'agent-override-project-'));
    const home = mkdtempSync(join(tmpdir(), 'agent-override-home-'));
    const source = createSkillSource();
    const absoluteGlobalDir = join(project, 'absolute-global', 'skills');
    try {
      const configDir = join(home, '.config', 'my-skills');
      mkdirSync(configDir, { recursive: true });
      writeFileSync(
        join(configDir, 'agents.json'),
        JSON.stringify({
          universal: {
            name: 'Universal Override',
            projectSkillDir: '.custom/skills',
            globalSkillDir: '.custom-global/skills',
          },
          workbuddy: {
            globalSkillDir: absoluteGlobalDir,
          },
        })
      );

      const projectResult = runCli(
        ['add', source, '--agent', 'universal', '--copy', '-y'],
        project,
        { HOME: home, USERPROFILE: home }
      );
      expect(projectResult.exitCode).toBe(0);
      expect(existsSync(join(project, '.custom', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(
        true
      );
      expect(existsSync(join(project, '.agents', 'skills', 'workbuddy-test'))).toBe(false);

      const globalResult = runCli(
        ['add', source, '--agent', 'universal', 'workbuddy', '--copy', '--global', '-y'],
        project,
        { HOME: home, USERPROFILE: home }
      );
      expect(globalResult.exitCode).toBe(0);
      expect(existsSync(join(home, '.custom-global', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(
        true
      );
      expect(existsSync(join(absoluteGlobalDir, 'workbuddy-test', 'SKILL.md'))).toBe(true);
      expect(existsSync(join(project, '.custom-global', 'skills', 'workbuddy-test'))).toBe(false);
      expect(existsSync(join(home, '.agents', 'skills', 'workbuddy-test'))).toBe(false);
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('installs once when two configured Agents resolve to one project directory', () => {
    const project = mkdtempSync(join(tmpdir(), 'agent-shared-project-'));
    const home = mkdtempSync(join(tmpdir(), 'agent-shared-home-'));
    const source = createSkillSource();
    try {
      const configDir = join(home, '.config', 'my-skills');
      mkdirSync(configDir, { recursive: true });
      writeFileSync(
        join(configDir, 'agents.json'),
        JSON.stringify({
          'claude-code': {
            projectSkillDir: '.shared/skills',
            globalSkillDir: '.shared-global/skills',
          },
          codex: {
            projectSkillDir: '.shared/skills',
            globalSkillDir: '.shared-global/skills',
          },
        })
      );

      const result = runCli(
        ['add', source, '--agent', 'claude-code', 'codex', '--copy', '-y'],
        project,
        { HOME: home, USERPROFILE: home }
      );
      expect(result.exitCode).toBe(0);
      expect(existsSync(join(project, '.shared', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(
        true
      );
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });
  it('lists a project Skill for WorkBuddy and supports Agent filtering', () => {
    const project = mkdtempSync(join(tmpdir(), 'workbuddy-list-project-'));
    const home = mkdtempSync(join(tmpdir(), 'workbuddy-list-home-'));
    const source = createSkillSource();
    try {
      const added = runCli(['add', source, '--agent', 'workbuddy', '--copy', '-y'], project, {
        HOME: home,
        USERPROFILE: home,
      });
      expect(added.exitCode).toBe(0);

      const listed = runCli(['list', '--json', '--agent', 'workbuddy'], project, {
        HOME: home,
        USERPROFILE: home,
      });
      expect(listed.exitCode).toBe(0);
      expect(JSON.parse(listed.stdout)).toContainEqual(
        expect.objectContaining({
          name: 'workbuddy-test',
          agentIds: ['workbuddy'],
          agents: ['WorkBuddy'],
        })
      );
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('removes a project WorkBuddy Skill, target directory, and lock entry', () => {
    const project = mkdtempSync(join(tmpdir(), 'workbuddy-remove-project-'));
    const home = mkdtempSync(join(tmpdir(), 'workbuddy-remove-home-'));
    const source = createSkillSource();
    try {
      const added = runCli(['add', source, '--agent', 'workbuddy', '--copy', '-y'], project, {
        HOME: home,
        USERPROFILE: home,
      });
      expect(added.exitCode).toBe(0);

      const removed = runCli(['remove', 'workbuddy-test', '--agent', 'workbuddy', '-y'], project, {
        HOME: home,
        USERPROFILE: home,
      });
      expect(removed.exitCode).toBe(0);
      expect(existsSync(join(project, '.workbuddy', 'skills', 'workbuddy-test'))).toBe(false);
      expect(existsSync(join(project, '.agents', 'skills', 'workbuddy-test'))).toBe(false);
      const lock = JSON.parse(readFileSync(join(project, 'skills-lock.json'), 'utf8')) as {
        skills: Record<string, unknown>;
      };
      expect(lock.skills['workbuddy-test']).toBeUndefined();
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('removes a global WorkBuddy Skill, target directory, and global lock entry', () => {
    const project = mkdtempSync(join(tmpdir(), 'workbuddy-remove-global-project-'));
    const home = mkdtempSync(join(tmpdir(), 'workbuddy-remove-global-home-'));
    const source = createSkillSource();
    try {
      const added = runCli(
        ['add', source, '--agent', 'workbuddy', '--copy', '--global', '-y'],
        project,
        { HOME: home, USERPROFILE: home }
      );
      expect(added.exitCode).toBe(0);

      const removed = runCli(
        ['remove', 'workbuddy-test', '--agent', 'workbuddy', '--global', '-y'],
        project,
        { HOME: home, USERPROFILE: home }
      );
      expect(removed.exitCode).toBe(0);
      expect(existsSync(join(home, '.workbuddy', 'skills', 'workbuddy-test'))).toBe(false);
      expect(existsSync(join(home, '.agents', 'skills', 'workbuddy-test'))).toBe(false);
      const lockPath = join(home, '.local', 'state', 'skills', '.skill-lock.json');
      const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as {
        skills: Record<string, unknown>;
      };
      expect(lock.skills['workbuddy-test']).toBeUndefined();
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('lists and removes a user-configured Agent in project and global scopes', () => {
    const project = mkdtempSync(join(tmpdir(), 'custom-agent-list-remove-project-'));
    const home = mkdtempSync(join(tmpdir(), 'custom-agent-list-remove-home-'));
    const projectSkillDir = join(project, 'private-agent', 'skills');
    const globalSkillDir = join('~', 'private-agent', 'skills');
    const configPath = join(home, '.config', 'my-skills', 'agents.json');
    const source = createSkillSource();
    try {
      mkdirSync(join(home, '.config', 'my-skills'), { recursive: true });
      writeFileSync(
        configPath,
        JSON.stringify({
          'private-agent': {
            name: 'Private Agent',
            projectSkillDir,
            globalSkillDir,
          },
        })
      );

      const env = { HOME: home, USERPROFILE: home };
      expect(
        runCli(['add', source, '--agent', 'private-agent', '--copy', '-y'], project, env).exitCode
      ).toBe(0);
      const listed = runCli(['list', '--json', '--agent', 'private-agent'], project, env);
      expect(listed.exitCode).toBe(0);
      expect(JSON.parse(listed.stdout)).toContainEqual(
        expect.objectContaining({ agentIds: ['private-agent'], agents: ['Private Agent'] })
      );

      expect(
        runCli(['remove', 'workbuddy-test', '--agent', 'private-agent', '-y'], project, env)
          .exitCode
      ).toBe(0);
      expect(existsSync(join(projectSkillDir, 'workbuddy-test'))).toBe(false);
      const projectLock = JSON.parse(readFileSync(join(project, 'skills-lock.json'), 'utf8')) as {
        skills: Record<string, unknown>;
      };
      expect(projectLock.skills['workbuddy-test']).toBeUndefined();

      expect(
        runCli(
          ['add', source, '--agent', 'private-agent', '--copy', '--global', '-y'],
          project,
          env
        ).exitCode
      ).toBe(0);
      expect(existsSync(join(home, 'private-agent', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(
        true
      );
      expect(
        runCli(
          ['remove', 'workbuddy-test', '--agent', 'private-agent', '--global', '-y'],
          project,
          env
        ).exitCode
      ).toBe(0);
      expect(existsSync(join(home, 'private-agent', 'skills', 'workbuddy-test'))).toBe(false);
      const globalLock = JSON.parse(
        readFileSync(join(home, '.local', 'state', 'skills', '.skill-lock.json'), 'utf8')
      ) as { skills: Record<string, unknown> };
      expect(globalLock.skills['workbuddy-test']).toBeUndefined();
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('ignores malformed user configuration while keeping packaged Agents usable', () => {
    const project = mkdtempSync(join(tmpdir(), 'custom-agent-invalid-json-project-'));
    const home = mkdtempSync(join(tmpdir(), 'custom-agent-invalid-json-home-'));
    const source = createSkillSource();
    try {
      mkdirSync(join(home, '.config', 'my-skills'), { recursive: true });
      writeFileSync(join(home, '.config', 'my-skills', 'agents.json'), '{ invalid json');
      const result = runCli(['add', source, '--agent', 'workbuddy', '--copy', '-y'], project, {
        HOME: home,
        USERPROFILE: home,
      });
      expect(result.exitCode).toBe(0);
      expect(result.stderr).toContain('agents');
      expect(existsSync(join(project, '.workbuddy', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(
        true
      );
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });

  it('drops invalid user entries without dropping valid custom Agents', () => {
    const project = mkdtempSync(join(tmpdir(), 'custom-agent-invalid-entry-project-'));
    const home = mkdtempSync(join(tmpdir(), 'custom-agent-invalid-entry-home-'));
    const source = createSkillSource();
    try {
      mkdirSync(join(home, '.config', 'my-skills'), { recursive: true });
      writeFileSync(
        join(home, '.config', 'my-skills', 'agents.json'),
        JSON.stringify({
          broken: { name: 'Broken', projectSkillDir: '' },
          private: {
            name: 'Private Agent',
            projectSkillDir: '.private/skills',
            globalSkillDir: '.private/skills',
            ignoredMetadata: 'ignored',
          },
        })
      );
      const result = runCli(['add', source, '--agent', 'private', '--copy', '-y'], project, {
        HOME: home,
        USERPROFILE: home,
      });
      expect(result.exitCode).toBe(0);
      expect(result.stderr).toContain('broken');
      expect(existsSync(join(project, '.private', 'skills', 'workbuddy-test', 'SKILL.md'))).toBe(
        true
      );
    } finally {
      rmSync(project, { recursive: true, force: true });
      rmSync(home, { recursive: true, force: true });
      rmSync(source, { recursive: true, force: true });
    }
  });
});
