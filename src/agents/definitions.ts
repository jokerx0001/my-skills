import { homedir, platform } from 'os';
import { dirname, isAbsolute, join, resolve } from 'path';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { sanitizeName } from '../skills/sanitize.ts';
import type { AgentConfig, AgentType } from '../types.ts';
import { diagnostics, warn } from '../diagnostics.ts';

interface PathContext {
  home: string;
  configHome: string;
}

type PathResolver = (ctx: PathContext) => string | undefined;

interface DetectContext extends PathContext {
  cwd: string;
}

type AgentSpec = Omit<AgentConfig, 'name' | 'globalSkillsDir' | 'detectInstalled'> & {
  /** Relative to `home`, dynamic resolver, or `undefined` for project-only agents. */
  globalSkillsDir?: string | PathResolver;
  /** Former project skill dirs replaced by `.agents/skills` (kept for discovery and migration). */
  legacySkillsDirs?: readonly string[];
  /** Former global skill dirs replaced by `~/.agents/skills` (kept for migration). */
  legacyGlobalSkillsDirs?: readonly (string | PathResolver)[];
  /** Path marker under `home`, or custom detector callback. */
  detect: string | ((ctx: DetectContext) => boolean);
  /** User configuration explicitly replaced the project skills directory. */
  configuredProjectSkillsDir?: boolean;
  /** User configuration explicitly replaced the global skills directory. */
  configuredGlobalSkillsDir?: boolean;
};

// Match xdg-basedir (like OpenCode/Amp/Goose) across platforms.
function getConfigHome(home: string): string {
  return process.env.XDG_CONFIG_HOME?.trim() || join(home, '.config');
}

function createDetectContext(cwd: string): DetectContext {
  const home = homedir();
  return { cwd, home, configHome: getConfigHome(home) };
}

function envHome(envVar: string, fallbackDir: string, home: string): string {
  return process.env[envVar]?.trim() || join(home, fallbackDir);
}

function getReasonixHome(home: string): string {
  return (
    process.env.REASONIX_HOME?.trim() ||
    (platform() === 'win32'
      ? join(process.env.APPDATA?.trim() || join(home, 'AppData', 'Roaming'), 'reasonix')
      : join(home, '.reasonix'))
  );
}

function packageJsonHasDependency(packageJsonPath: string, dependencyName: string): boolean {
  try {
    const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8')) as {
      dependencies?: Record<string, unknown>;
      devDependencies?: Record<string, unknown>;
    };
    return !!(
      packageJson.dependencies?.[dependencyName] || packageJson.devDependencies?.[dependencyName]
    );
  } catch {
    return false;
  }
}

// Only expand a standalone home prefix; paths such as ~other-user stay literal.
function expandHomePrefix(value: string, homeDir: string): string {
  if (value === '~') return homeDir;
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    return join(homeDir, ...value.slice(2).split(/[/\\]+/));
  }
  return value;
}

function getQwenHome(home: string): string {
  // Qwen resolves QWEN_HOME against cwd, without trimming or expanding env variables.
  return process.env.QWEN_HOME
    ? resolve(expandHomePrefix(process.env.QWEN_HOME, home))
    : join(home, '.qwen');
}

function getHermesHome(home: string): string {
  const env = process.env;
  const isWin = platform() === 'win32';
  const override = env.HERMES_HOME?.trim();
  if (override) {
    // Hermes applies expandvars before expanduser. Leave undefined variables literal.
    const lookup = (name: string) => (Object.hasOwn(env, name) ? env[name] : undefined);
    let expanded = override.replace(
      /\$(?:\{([^}]+)\}|(\w+))/g,
      (match, braced, name) => lookup(braced ?? name) ?? match
    );
    if (isWin) {
      expanded = expanded.replace(/%([^%]+)%/g, (match, name) => lookup(name) ?? match);
    }
    return expandHomePrefix(expanded, home);
  }
  const suffix = env.HERMES_DATA_DIR_SUFFIX ?? '';
  return isWin
    ? join(env.LOCALAPPDATA?.trim() || join(home, 'AppData', 'Local'), `hermes${suffix}`)
    : join(home, `.hermes${suffix}`);
}

export function getOpenClawGlobalSkillsDir(
  homeDir = homedir(),
  pathExists: (path: string) => boolean = existsSync
) {
  const overrideHome = process.env.OPENCLAW_HOME?.trim();
  if (overrideHome && overrideHome !== 'undefined' && overrideHome !== 'null') {
    homeDir = resolve(expandHomePrefix(overrideHome, homeDir));
  }
  const stateDir = process.env.OPENCLAW_STATE_DIR?.trim();
  if (stateDir) {
    return join(resolve(expandHomePrefix(stateDir, homeDir)), 'skills');
  }
  // Preserve legacy discovery only when no explicit state directory was selected.
  if (pathExists(join(homeDir, '.openclaw'))) {
    return join(homeDir, '.openclaw/skills');
  }
  if (pathExists(join(homeDir, '.clawdbot'))) {
    return join(homeDir, '.clawdbot/skills');
  }
  if (pathExists(join(homeDir, '.moltbot'))) {
    return join(homeDir, '.moltbot/skills');
  }
  return join(homeDir, '.openclaw/skills');
}

export function isZCodeInstalled(
  homeDir = homedir(),
  pathExists: (path: string) => boolean = existsSync
) {
  return pathExists(join(homeDir, '.zcode')) || pathExists('/Applications/ZCode.app');
}

export function isKimchiInstalled(
  homeDir = homedir(),
  pathExists: (path: string) => boolean = existsSync
) {
  return pathExists(join(homeDir, '.config', 'kimchi'));
}

export function isMiniMaxCodeInstalled(
  homeDir = homedir(),
  pathExists: (path: string) => boolean = existsSync
) {
  return pathExists(join(homeDir, '.minimax')) || pathExists('/Applications/MiniMax Code.app');
}

export function isPositAssistantInstalled(
  homeDir = homedir(),
  pathExists: (path: string) => boolean = existsSync
) {
  // ~/.positai is the pre-rename config dir.
  return pathExists(join(homeDir, '.posit/assistant')) || pathExists(join(homeDir, '.positai'));
}

export function isAstrBotProjectInstalled(
  cwd = process.cwd(),
  pathExists: (path: string) => boolean = existsSync
) {
  // Project-local markers only (exclude ASTRBOT_ROOT, ~/.astrbot, and bare data/).
  if (pathExists(join(cwd, 'astrbot'))) {
    return true;
  }
  return pathExists(join(cwd, 'data', 'plugins'));
}

export function isAstrBotInstalled(
  cwd = process.cwd(),
  homeDir = homedir(),
  pathExists: (path: string) => boolean = existsSync
) {
  if (process.env.ASTRBOT_ROOT?.trim()) {
    return true;
  }
  if (pathExists(join(homeDir, '.astrbot'))) {
    return true;
  }
  return isAstrBotProjectInstalled(cwd, pathExists);
}

export const EVE_SUBAGENTS_DIR = join('agent', 'subagents');

function isEveProjectInstalled(cwd: string): boolean {
  return (
    existsSync(join(cwd, 'agent')) && packageJsonHasDependency(join(cwd, 'package.json'), 'eve')
  );
}

/** Sorted Eve subagent names under `agent/subagents/` (empty when absent). */
export function getEveSubagents(cwd: string = process.cwd()): string[] {
  const dir = join(cwd, EVE_SUBAGENTS_DIR);
  if (!existsSync(dir)) {
    return [];
  }
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

/** Resolve sanitized `agent/subagents/<name>/skills` path. */
export function getEveSubagentSkillsDir(subagent: string, cwd?: string): string {
  const baseDir = cwd || process.cwd();
  return join(baseDir, EVE_SUBAGENTS_DIR, sanitizeName(subagent), 'skills');
}

async function stripIgnoredEveFrontmatter(raw: string): Promise<string> {
  const { parseFrontmatterAsync } = await import('../skills/frontmatter-fast.ts');
  const { data, content } = await parseFrontmatterAsync(raw);
  const eveData: Record<string, unknown> = {};

  if (typeof data.name === 'string') {
    eveData.name = data.name;
  }
  if (typeof data.description === 'string') {
    eveData.description = data.description;
  }
  if (typeof data.license === 'string') {
    eveData.license = data.license;
  }
  if (data.compatibility !== undefined) {
    eveData.compatibility = data.compatibility;
  }
  if (typeof data.version === 'string' || typeof data.version === 'number') {
    eveData.version = data.version;
  }
  if (data.metadata && typeof data.metadata === 'object' && !Array.isArray(data.metadata)) {
    eveData.metadata = data.metadata;
  }

  const keys = Object.keys(eveData);
  if (keys.length === 0) {
    return content.replace(/^\r?\n/u, '');
  }

  // Real nested YAML, not inline JSON
  const { stringify } = await import('yaml');
  const frontmatter = stringify(eveData).trimEnd();
  return `---\n${frontmatter}\n---\n${content.replace(/^\r?\n/u, '')}`;
}

type BuiltInAgentType = Exclude<AgentType, 'workbuddy'>;

const BUILTIN_AGENT_SPECS: Record<BuiltInAgentType, AgentSpec> = {
  'aider-desk': {
    displayName: 'AiderDesk',
    skillsDir: '.aider-desk/skills',
    globalSkillsDir: '.aider-desk/skills',
    detect: '.aider-desk',
  },
  amp: {
    displayName: 'Amp',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacyGlobalSkillsDirs: [({ configHome }) => join(configHome, 'agents/skills')],
    detect: ({ configHome }) => existsSync(join(configHome, 'amp')),
  },
  antigravity: {
    displayName: 'Antigravity',
    skillsDir: '.agents/skills',
    // agy, IDE, and Antigravity 2.0 read global skills from ~/.gemini/config/skills only.
    globalSkillsDir: '.gemini/config/skills',
    globalReadsCanonical: false,
    showInUniversalPrompt: false,
    detect: ({ home }) =>
      existsSync(join(home, '.gemini/antigravity')) ||
      existsSync(join(home, '.gemini/antigravity-ide')) ||
      existsSync(join(home, '.gemini/config/skills')) ||
      existsSync(join(home, '.gemini/config/config.json')),
  },
  'antigravity-cli': {
    displayName: 'Antigravity CLI',
    skillsDir: '.agents/skills',
    // Antigravity CLI reads ~/.agents/skills; standalone Antigravity IDE still uses ~/.gemini/config/skills.
    globalSkillsDir: '.agents/skills',
    legacyGlobalSkillsDirs: ['.gemini/config/skills'],
    showInUniversalPrompt: false,
    detect: '.gemini/antigravity-cli',
  },
  astrbot: {
    displayName: 'AstrBot',
    skillsDir: 'data/skills',
    globalSkillsDir: '.astrbot/data/skills',
    detect: ({ cwd, home }) => isAstrBotInstalled(cwd, home),
    detectProject: (cwd) => isAstrBotProjectInstalled(cwd),
  },
  'autohand-code': {
    displayName: 'Autohand Code CLI',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.autohand/skills'],
    legacyGlobalSkillsDirs: [
      ({ home }) => join(envHome('AUTOHAND_HOME', '.autohand', home), 'skills'),
    ],
    showInUniversalPrompt: false,
    detect: ({ home }) => existsSync(envHome('AUTOHAND_HOME', '.autohand', home)),
  },
  augment: {
    displayName: 'Augment',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.augment/skills'],
    legacyGlobalSkillsDirs: ['.augment/skills'],
    showInUniversalPrompt: false,
    detect: '.augment',
  },
  bob: {
    displayName: 'IBM Bob',
    skillsDir: '.bob/skills',
    globalSkillsDir: '.bob/skills',
    detect: '.bob',
  },
  'claude-code': {
    displayName: 'Claude Code',
    skillsDir: '.claude/skills',
    globalSkillsDir: ({ home }) => join(envHome('CLAUDE_CONFIG_DIR', '.claude', home), 'skills'),
    // Preserve project-install behavior (#1138, #1607).
    createProjectSkillsDirByDefault: true,
    useCommand: 'claude',
    detect: ({ home }) => existsSync(envHome('CLAUDE_CONFIG_DIR', '.claude', home)),
  },
  openclaw: {
    displayName: 'OpenClaw',
    skillsDir: '.agents/skills',
    globalSkillsDir: ({ home }) => getOpenClawGlobalSkillsDir(home),
    globalReadsCanonical: false,
    showInUniversalPrompt: false,
    detect: ({ home }) => existsSync(dirname(getOpenClawGlobalSkillsDir(home))),
  },
  cline: {
    displayName: 'Cline',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.cline/skills'],
    legacyGlobalSkillsDirs: ['.cline/skills'],
    detect: '.cline',
  },
  'codearts-agent': {
    displayName: 'CodeArts Agent',
    skillsDir: '.codeartsdoer/skills',
    globalSkillsDir: '.codeartsdoer/skills',
    detect: '.codeartsdoer',
  },
  codebuddy: {
    displayName: 'CodeBuddy',
    skillsDir: '.codebuddy/skills',
    globalSkillsDir: '.codebuddy/skills',
    detect: ({ cwd, home }) =>
      existsSync(join(cwd, '.codebuddy')) || existsSync(join(home, '.codebuddy')),
  },
  codemaker: {
    displayName: 'Codemaker',
    skillsDir: '.codemaker/skills',
    globalSkillsDir: '.codemaker/skills',
    detect: '.codemaker',
  },
  codestudio: {
    displayName: 'Code Studio',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.codestudio/skills'],
    legacyGlobalSkillsDirs: ['.codestudio/skills'],
    showInUniversalPrompt: false,
    detect: '.codestudio',
  },
  codex: {
    displayName: 'Codex',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.codex/skills'],
    legacyGlobalSkillsDirs: [({ home }) => join(envHome('CODEX_HOME', '.codex', home), 'skills')],
    useCommand: 'codex',
    detect: ({ home }) =>
      existsSync(envHome('CODEX_HOME', '.codex', home)) || existsSync('/etc/codex'),
  },
  'command-code': {
    displayName: 'Command Code',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.commandcode/skills'],
    legacyGlobalSkillsDirs: ['.commandcode/skills'],
    showInUniversalPrompt: false,
    detect: '.commandcode',
  },
  continue: {
    displayName: 'Continue',
    skillsDir: '.continue/skills',
    globalSkillsDir: '.continue/skills',
    detect: ({ cwd, home }) =>
      existsSync(join(cwd, '.continue')) || existsSync(join(home, '.continue')),
  },
  cortex: {
    displayName: 'Cortex Code',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.snowflake/cortex/skills',
    legacySkillsDirs: ['.cortex/skills'],
    globalReadsCanonical: false,
    showInUniversalPrompt: false,
    detect: '.snowflake/cortex',
  },
  crush: {
    displayName: 'Crush',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.crush/skills'],
    legacyGlobalSkillsDirs: ['.config/crush/skills'],
    showInUniversalPrompt: false,
    detect: '.config/crush',
  },
  cursor: {
    displayName: 'Cursor',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacyGlobalSkillsDirs: ['.cursor/skills'],
    detect: '.cursor',
  },
  deepagents: {
    displayName: 'Deep Agents',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacyGlobalSkillsDirs: ['.deepagents/agent/skills'],
    showInUniversalPrompt: false,
    detect: '.deepagents',
  },
  devin: {
    displayName: 'Devin for Terminal',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.devin/skills'],
    legacyGlobalSkillsDirs: [({ configHome }) => join(configHome, 'devin/skills')],
    showInUniversalPrompt: false,
    detect: ({ configHome }) => existsSync(join(configHome, 'devin')),
  },
  dexto: {
    displayName: 'Dexto',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    showInUniversalPrompt: false,
    detect: '.dexto',
  },
  droid: {
    displayName: 'Droid',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.factory/skills'],
    legacyGlobalSkillsDirs: ['.factory/skills'],
    detect: '.factory',
  },
  eve: {
    displayName: 'Eve',
    skillsDir: 'agent/skills',
    globalSkillsDir: undefined,
    ownsCanonicalDir: true,
    transformSkillMd: stripIgnoredEveFrontmatter,
    supportsFlatMarkdownSkill: true,
    subagents: {
      discover: getEveSubagents,
      getSkillsDir: getEveSubagentSkillsDir,
      formatHint: (safeName) => `agent/subagents/${safeName}/skills`,
      promptMessage: 'Where should Eve skills be installed?',
    },
    projectExclusive: {
      targetLabel: 'eve agent',
      formatInstallPrompt: (subject) =>
        `Detected an eve project. Install ${subject} for your eve agent to use?`,
    },
    detect: ({ cwd }) => isEveProjectInstalled(cwd),
    detectProject: (cwd) => isEveProjectInstalled(cwd),
  },
  firebender: {
    displayName: 'Firebender',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacyGlobalSkillsDirs: ['.firebender/skills'],
    showInUniversalPrompt: false,
    detect: '.firebender',
  },
  forgecode: {
    displayName: 'ForgeCode',
    skillsDir: '.forge/skills',
    globalSkillsDir: '.agents/skills',
    legacyGlobalSkillsDirs: ['.forge/skills'],
    detect: '.forge',
  },
  fx: {
    displayName: 'fx',
    // fx reads .agents/skills alongside .fx/skills.
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    detect: '.fx',
  },
  'gemini-cli': {
    displayName: 'Gemini CLI',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacyGlobalSkillsDirs: ['.gemini/skills'],
    detect: '.gemini',
  },
  'github-copilot': {
    displayName: 'GitHub Copilot',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.github/skills'],
    legacyGlobalSkillsDirs: ['.copilot/skills'],
    detect: '.copilot',
  },
  goose: {
    displayName: 'Goose',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.goose/skills'],
    legacyGlobalSkillsDirs: [({ configHome }) => join(configHome, 'goose/skills')],
    detect: ({ configHome }) => existsSync(join(configHome, 'goose')),
  },
  grok: {
    displayName: 'Grok Build',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.grok/skills'],
    legacyGlobalSkillsDirs: [({ home }) => join(envHome('GROK_HOME', '.grok', home), 'skills')],
    showInUniversalPrompt: false,
    detect: ({ home }) => existsSync(envHome('GROK_HOME', '.grok', home)),
  },
  'hermes-agent': {
    displayName: 'Hermes Agent',
    skillsDir: '.agents/skills',
    globalSkillsDir: ({ home }) => join(getHermesHome(home), 'skills'),
    legacySkillsDirs: ['.hermes/skills'],
    globalReadsCanonical: false,
    showInUniversalPrompt: false,
    detect: ({ home }) => existsSync(getHermesHome(home)),
  },
  'inference-sh': {
    displayName: 'inference.sh',
    skillsDir: '.inferencesh/skills',
    globalSkillsDir: '.inferencesh/skills',
    detect: '.inferencesh',
  },
  jazz: {
    displayName: 'Jazz',
    skillsDir: '.jazz/skills',
    globalSkillsDir: '.agents/skills',
    legacyGlobalSkillsDirs: ['.jazz/skills'],
    detect: ({ cwd, home }) => existsSync(join(home, '.jazz')) || existsSync(join(cwd, '.jazz')),
  },
  junie: {
    displayName: 'Junie',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.junie/skills'],
    legacyGlobalSkillsDirs: ['.junie/skills'],
    showInUniversalPrompt: false,
    detect: '.junie',
  },
  kilo: {
    displayName: 'Kilo Code',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.kilo/skills', '.kilocode/skills'],
    legacyGlobalSkillsDirs: ['.kilo/skills', '.kilocode/skills'],
    detect: ({ home }) =>
      // Keep legacy `.kilocode` dir for detection.
      existsSync(join(home, '.kilo')) || existsSync(join(home, '.kilocode')),
  },
  kimchi: {
    displayName: 'Kimchi',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.kimchi/skills'],
    legacyGlobalSkillsDirs: ['.config/kimchi/harness/skills'],
    showInUniversalPrompt: false,
    detect: ({ home }) => isKimchiInstalled(home),
  },
  'kimi-code-cli': {
    displayName: 'Kimi Code CLI',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    detect: ({ home }) => existsSync(join(home, '.kimi-code')) || existsSync(join(home, '.kimi')),
  },
  'kiro-cli': {
    displayName: 'Kiro CLI',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.kiro/skills'],
    legacyGlobalSkillsDirs: ['.kiro/skills'],
    showInUniversalPrompt: false,
    detect: '.kiro',
  },
  kode: {
    displayName: 'Kode',
    skillsDir: '.kode/skills',
    globalSkillsDir: '.kode/skills',
    detect: '.kode',
  },
  lingma: {
    displayName: 'Lingma',
    skillsDir: '.lingma/skills',
    globalSkillsDir: '.lingma/skills',
    detect: '.lingma',
  },
  loaf: {
    displayName: 'Loaf',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    showInUniversalPrompt: false,
    detect: '.loaf',
  },
  mcpjam: {
    displayName: 'MCPJam',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.mcpjam/skills'],
    legacyGlobalSkillsDirs: ['.mcpjam/skills'],
    showInUniversalPrompt: false,
    detect: '.mcpjam',
  },
  'minimax-code': {
    displayName: 'MiniMax Code',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.minimax/skills'],
    legacyGlobalSkillsDirs: ['.minimax/skills'],
    showInUniversalPrompt: false,
    detect: ({ home }) => isMiniMaxCodeInstalled(home),
  },
  'mistral-vibe': {
    displayName: 'Mistral Vibe',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.vibe/skills'],
    legacyGlobalSkillsDirs: [({ home }) => join(envHome('VIBE_HOME', '.vibe', home), 'skills')],
    showInUniversalPrompt: false,
    detect: ({ home }) => existsSync(envHome('VIBE_HOME', '.vibe', home)),
  },
  moxby: {
    displayName: 'Moxby',
    skillsDir: '.moxby/skills',
    globalSkillsDir: '.moxby/skills',
    detect: '.moxby',
  },
  mux: {
    displayName: 'Mux',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.mux/skills'],
    legacyGlobalSkillsDirs: ['.mux/skills'],
    showInUniversalPrompt: false,
    detect: '.mux',
  },
  opencode: {
    displayName: 'OpenCode',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.opencode/skills'],
    legacyGlobalSkillsDirs: [({ configHome }) => join(configHome, 'opencode/skills')],
    detect: ({ configHome }) => existsSync(join(configHome, 'opencode')),
  },
  openhands: {
    displayName: 'OpenHands',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.openhands/skills'],
    legacyGlobalSkillsDirs: ['.openhands/skills'],
    showInUniversalPrompt: false,
    detect: '.openhands',
  },
  ona: {
    displayName: 'Ona',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.ona/skills',
    legacySkillsDirs: ['.ona/skills'],
    globalReadsCanonical: false,
    showInUniversalPrompt: false,
    detect: '.ona',
  },
  pi: {
    displayName: 'Pi',
    // Pi reads `.agents/skills/` and `~/.agents/skills/`: https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/skills.md
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.pi/skills'],
    legacyGlobalSkillsDirs: ['.pi/agent/skills'],
    detect: '.pi/agent',
  },
  'posit-assistant': {
    displayName: 'Posit Assistant',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.posit/assistant/skills'],
    legacyGlobalSkillsDirs: ['.posit/assistant/skills'],
    showInUniversalPrompt: false,
    detect: ({ home }) => isPositAssistantInstalled(home),
  },
  qoder: {
    displayName: 'Qoder',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.qoder/skills'],
    legacyGlobalSkillsDirs: ['.qoder/skills'],
    showInUniversalPrompt: false,
    detect: '.qoder',
  },
  'qoder-cn': {
    displayName: 'Qoder CN',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.qoder/skills'],
    legacyGlobalSkillsDirs: ['.qoder-cn/skills'],
    showInUniversalPrompt: false,
    detect: '.qoder-cn',
  },
  'qwen-code': {
    displayName: 'Qwen Code',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.qwen/skills'],
    legacyGlobalSkillsDirs: [({ home }) => join(getQwenHome(home), 'skills')],
    showInUniversalPrompt: false,
    detect: ({ home }) => existsSync(getQwenHome(home)),
  },
  replit: {
    displayName: 'Replit',
    skillsDir: '.agents/skills',
    globalSkillsDir: undefined,
    legacyGlobalSkillsDirs: [({ configHome }) => join(configHome, 'agents/skills')],
    showInUniversalList: false,
    showInUniversalPrompt: false,
    excludeFromFindSkills: true,
    detect: ({ cwd }) => existsSync(join(cwd, '.replit')),
  },
  reasonix: {
    displayName: 'Reasonix',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.reasonix/skills'],
    legacyGlobalSkillsDirs: [({ home }) => join(getReasonixHome(home), 'skills')],
    showInUniversalPrompt: false,
    detect: ({ home }) => existsSync(getReasonixHome(home)),
  },
  rovodev: {
    displayName: 'Rovo Dev',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.rovodev/skills'],
    legacyGlobalSkillsDirs: ['.rovodev/skills'],
    showInUniversalPrompt: false,
    // Rovo CLI (`rovo`) uses ~/.rovo; ~/.rovodev is from the older `acli rovodev`.
    detect: ({ home }) => existsSync(join(home, '.rovo')) || existsSync(join(home, '.rovodev')),
  },
  roo: {
    displayName: 'Roo Code',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.roo/skills'],
    legacyGlobalSkillsDirs: ['.roo/skills'],
    showInUniversalPrompt: false,
    detect: '.roo',
  },
  'sarvam-code': {
    displayName: 'Sarvam Code',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    showInUniversalPrompt: false,
    useCommand: 'sarvam-code',
    detect: ({ home }) => existsSync(envHome('SARVAM_HOME', '.sarvam', home)),
  },
  'tabnine-cli': {
    displayName: 'Tabnine CLI',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.tabnine/agent/skills'],
    legacyGlobalSkillsDirs: ['.tabnine/agent/skills'],
    showInUniversalPrompt: false,
    detect: '.tabnine',
  },
  terramind: {
    displayName: 'Terramind',
    skillsDir: '.terramind/skills',
    globalSkillsDir: '.terramind/skills',
    detect: '.terramind',
  },
  tinycloud: {
    displayName: 'Tinycloud',
    skillsDir: '.tinycloud/skills',
    globalSkillsDir: '.tinycloud/skills',
    detect: '.tinycloud',
  },
  trae: {
    displayName: 'Trae',
    skillsDir: '.trae/skills',
    globalSkillsDir: '.trae/skills',
    detect: '.trae',
  },
  'trae-cn': {
    displayName: 'Trae CN',
    skillsDir: '.trae/skills',
    globalSkillsDir: '.trae-cn/skills',
    detect: '.trae-cn',
  },
  warp: {
    displayName: 'Warp',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    detect: '.warp',
  },
  windsurf: {
    displayName: 'Windsurf',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.windsurf/skills'],
    legacyGlobalSkillsDirs: ['.codeium/windsurf/skills'],
    showInUniversalPrompt: false,
    detect: '.codeium/windsurf',
  },
  zed: {
    displayName: 'Zed',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    detect: ({ configHome }) => {
      // Per Zed's config_dir() in crates/paths/src/paths.rs.
      const zedAppDataHome = process.env.APPDATA?.trim();
      const zedFlatpakConfigHome = process.env.FLATPAK_XDG_CONFIG_HOME?.trim();
      return (
        existsSync(join(configHome, 'zed')) ||
        (!!zedAppDataHome && existsSync(join(zedAppDataHome, 'Zed'))) ||
        (!!zedFlatpakConfigHome && existsSync(join(zedFlatpakConfigHome, 'zed')))
      );
    },
  },
  zcode: {
    displayName: 'ZCode',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.zcode/skills'],
    legacyGlobalSkillsDirs: ['.zcode/skills'],
    showInUniversalPrompt: false,
    detect: ({ home }) => isZCodeInstalled(home),
  },
  zencoder: {
    displayName: 'Zencoder',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.zencoder/skills'],
    legacyGlobalSkillsDirs: ['.zencoder/skills'],
    detect: '.zencoder',
  },
  zenflow: {
    displayName: 'Zenflow',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.zencoder/skills'],
    legacyGlobalSkillsDirs: ['.zencoder/skills'],
    showInUniversalPrompt: false,
    detect: '.zencoder',
  },
  neovate: {
    displayName: 'Neovate',
    skillsDir: '.neovate/skills',
    globalSkillsDir: '.neovate/skills',
    detect: '.neovate',
  },
  pochi: {
    displayName: 'Pochi',
    skillsDir: '.agents/skills',
    globalSkillsDir: '.agents/skills',
    legacySkillsDirs: ['.pochi/skills'],
    legacyGlobalSkillsDirs: ['.pochi/skills'],
    showInUniversalPrompt: false,
    detect: '.pochi',
  },
  promptscript: {
    displayName: 'PromptScript',
    skillsDir: '.agents/skills',
    globalSkillsDir: undefined,
    showInUniversalPrompt: false,
    detect: ({ cwd }) =>
      existsSync(join(cwd, '.promptscript')) || existsSync(join(cwd, 'promptscript.yaml')),
  },
  adal: {
    displayName: 'AdaL',
    skillsDir: '.adal/skills',
    globalSkillsDir: '.adal/skills',
    detect: '.adal',
  },
  universal: {
    displayName: 'Universal',
    skillsDir: '.agents/skills',
    globalSkillsDir: ({ configHome }) => join(configHome, 'agents/skills'),
    showInUniversalList: false,
    detect: () => false,
  },
};

/**
 * The built-in registry is used by library callers. CLI startup opts into the
 * packaged registry through `configureCliAgents`, keeping configuration reads
 * out of programmatic API calls.
 */
let AGENT_SPECS = { ...BUILTIN_AGENT_SPECS } as Record<AgentType, AgentSpec>;
let AGENT_IDS = Object.keys(BUILTIN_AGENT_SPECS) as AgentType[];
const agentCache = new Map<AgentType, AgentConfig>();
let packagedAgentsLoaded = false;

interface PackagedAgentEntry {
  name: string;
  projectSkillDir: string;
  globalSkillDir: string;
}

interface UserAgentEntry {
  name?: unknown;
  projectSkillDir?: unknown;
  globalSkillDir?: unknown;
  [key: string]: unknown;
}

function packagedAgentsPath(): string {
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  // Source execution is rooted at src/agents, while packed output is rooted at
  // dist. Keeping both candidates lets the installed CLI load its own baseline.
  const candidates = [join(moduleDir, '../../agents.json'), join(moduleDir, '../agents.json')];
  return candidates.find((path) => existsSync(path)) ?? candidates[0]!;
}

function readPackagedAgents(): Record<string, PackagedAgentEntry> {
  const path = packagedAgentsPath();
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error(`Invalid packaged agents.json at ${path}: ${(error as Error).message}`);
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Invalid packaged agents.json at ${path}: expected an object`);
  }

  const entries: Record<string, PackagedAgentEntry> = {};
  for (const [id, entry] of Object.entries(value)) {
    if (!/^[a-z][a-z0-9-]*$/u.test(id) || id in BUILTIN_AGENT_SPECS) {
      throw new Error(`Invalid packaged agent id "${id}"`);
    }
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Invalid packaged agent "${id}": expected an object`);
    }
    const candidate = entry as Record<string, unknown>;
    if (
      typeof candidate.name !== 'string' ||
      candidate.name.trim() === '' ||
      typeof candidate.projectSkillDir !== 'string' ||
      candidate.projectSkillDir.trim() === '' ||
      typeof candidate.globalSkillDir !== 'string' ||
      candidate.globalSkillDir.trim() === ''
    ) {
      throw new Error(`Invalid packaged agent "${id}": name and skill directories are required`);
    }
    entries[id] = {
      name: candidate.name,
      projectSkillDir: candidate.projectSkillDir,
      globalSkillDir: candidate.globalSkillDir,
    };
  }
  return entries;
}

function createPackagedAgentSpec(entry: PackagedAgentEntry): AgentSpec {
  return {
    displayName: entry.name,
    skillsDir: entry.projectSkillDir,
    globalSkillsDir: ({ home }) => resolveConfiguredPath(entry.globalSkillDir, home),
    // Packaged agents are explicit installation targets. Their project root
    // must be created even when a multi-agent install chooses symlink mode.
    createProjectSkillsDirByDefault: true,
    detect: () => false,
  };
}

function userAgentsPath(home: string): string {
  return join(home, '.config', 'my-skills', 'agents.json');
}

function isPathValue(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && !value.includes('\0');
}

function warnInvalidUserAgents(path: string, key: string, expected: string): void {
  warn(diagnostics.SKILLS_CONFIG_INVALID_VALUE({ path, key, expected }));
}

function readUserAgents(home: string): Record<string, UserAgentEntry> {
  const path = userAgentsPath(home);
  if (!existsSync(path)) return {};

  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    warnInvalidUserAgents(path, 'agents', 'valid JSON object');
    return {};
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    warnInvalidUserAgents(path, 'agents', 'JSON object');
    return {};
  }

  const entries: Record<string, UserAgentEntry> = {};
  for (const [id, raw] of Object.entries(value)) {
    if (
      !/^[a-z][a-z0-9-]*$/u.test(id) ||
      raw === null ||
      typeof raw !== 'object' ||
      Array.isArray(raw)
    ) {
      warnInvalidUserAgents(path, id, 'an agent object with valid fields');
      continue;
    }
    const entry = raw as UserAgentEntry;
    const hasName = Object.hasOwn(entry, 'name');
    const hasProject = Object.hasOwn(entry, 'projectSkillDir');
    const hasGlobal = Object.hasOwn(entry, 'globalSkillDir');
    const validName = !hasName || typeof entry.name === 'string' && entry.name.trim() !== '';
    const validProject = !hasProject || isPathValue(entry.projectSkillDir);
    const validGlobal = !hasGlobal || isPathValue(entry.globalSkillDir);
    const known = AGENT_SPECS[id as AgentType];
    if (
      !validName ||
      !validProject ||
      !validGlobal ||
      (!known && (!hasName || !hasProject || !hasGlobal))
    ) {
      warnInvalidUserAgents(path, id, 'name, projectSkillDir, and globalSkillDir');
      continue;
    }
    entries[id] = entry;
  }
  return entries;
}

function applyUserAgent(id: string, entry: UserAgentEntry): void {
  const current = AGENT_SPECS[id as AgentType];
  const hasProjectOverride = Object.hasOwn(entry, 'projectSkillDir');
  const hasGlobalOverride = Object.hasOwn(entry, 'globalSkillDir');
  const previouslyReadCanonical = current
    ? current.globalSkillsDir !== undefined &&
      current.globalReadsCanonical !== false &&
      (current.skillsDir === '.agents/skills' || current.globalSkillsDir === '.agents/skills')
    : false;
  const name = (entry.name as string | undefined) ?? current?.displayName;
  const projectSkillDir = (entry.projectSkillDir as string | undefined) ?? current?.skillsDir;
  const globalSkillDir = hasGlobalOverride
    ? (entry.globalSkillDir as string)
    : current?.globalSkillsDir;
  if (!name || !projectSkillDir) return;
  AGENT_SPECS[id as AgentType] = {
    ...(current ?? { detect: () => false }),
    displayName: name,
    skillsDir: projectSkillDir,
    ...(current === undefined || Object.hasOwn(entry, 'projectSkillDir')
      ? { createProjectSkillsDirByDefault: true }
      : {}),
    ...(hasGlobalOverride
      ? { globalSkillsDir: ({ home }) => resolveConfiguredPath(globalSkillDir as string, home) }
      : { globalSkillsDir: globalSkillDir }),
    ...(hasProjectOverride && { configuredProjectSkillsDir: true }),
    ...(hasGlobalOverride && { configuredGlobalSkillsDir: true }),
    ...(hasProjectOverride &&
      !hasGlobalOverride && { globalReadsCanonical: previouslyReadCanonical }),
    detect: current?.detect ?? (() => false),
  } as AgentSpec;
}

export function resolveProjectSkillsDir(value: string, cwd: string): string {
  const home = homedir();
  const expanded = expandHomePrefix(value, home);
  return isAbsolute(expanded) ? resolve(expanded) : join(cwd, expanded);
}

export function resolveConfiguredPath(value: string, base: string): string {
  return resolve(expandHomePrefix(value, base));
}

/** Load the packaged custom Agent baseline for CLI commands. Idempotent per process. */
export function configureCliAgents(): void {
  if (packagedAgentsLoaded) return;
  const packaged = readPackagedAgents();
  for (const [id, entry] of Object.entries(packaged)) {
    AGENT_SPECS[id as AgentType] = createPackagedAgentSpec(entry);
  }
  const home = process.env.HOME?.trim() || process.env.USERPROFILE?.trim() || homedir();
  for (const [id, entry] of Object.entries(readUserAgents(home))) applyUserAgent(id, entry);
  AGENT_IDS = [...Object.keys(AGENT_SPECS)] as AgentType[];
  AGENT_PROJECT_SKILL_DIRS = buildProjectSkillDirs();
  agentCache.clear();
  packagedAgentsLoaded = true;
}

function resolveGlobalSkillsDir(spec: AgentSpec, ctx?: PathContext): string | undefined {
  const resolver = spec.globalSkillsDir;
  if (resolver === undefined) return undefined;
  const home = ctx ? ctx.home : homedir();
  if (typeof resolver === 'string') return join(home, resolver);
  return resolver(ctx ?? { home, configHome: getConfigHome(home) });
}

function runDetect(spec: AgentSpec, ctx: DetectContext): boolean {
  if (typeof spec.detect === 'string') {
    return existsSync(join(ctx.home, spec.detect));
  }
  return spec.detect(ctx);
}

function createAgentConfig(type: AgentType, spec: AgentSpec): AgentConfig {
  const {
    detect: _detect,
    globalSkillsDir: _globalSkillsDir,
    legacySkillsDirs: _legacySkillsDirs,
    legacyGlobalSkillsDirs: _legacyGlobalSkillsDirs,
    ...rest
  } = spec;
  return {
    name: type,
    ...rest,
    get globalSkillsDir() {
      return resolveGlobalSkillsDir(spec);
    },
    detectInstalled: async (cwd = process.cwd()) => runDetect(spec, createDetectContext(cwd)),
  };
}

export const UNIVERSAL_AGENT_ID: AgentType = 'universal';

/** Agents pre-selected when prompting with no detected agents and no selection history. */
export const DEFAULT_SELECTED_AGENTS: readonly AgentType[] = [
  'claude-code',
  'opencode',
  'codex',
  'grok',
];

export function isValidAgentId(id: string): id is AgentType {
  return Object.hasOwn(AGENT_SPECS, id);
}

export function getAgentIds(): readonly AgentType[] {
  return AGENT_IDS;
}

export function getAgent(type: AgentType): AgentConfig {
  let config = agentCache.get(type);
  if (!config) {
    config = createAgentConfig(type, AGENT_SPECS[type]);
    agentCache.set(type, config);
  }
  return config;
}

/** Lazy agent registry: zero fs I/O, `homedir()`, or env lookups at import time. */
export const agents: Record<AgentType, AgentConfig> = new Proxy(
  {} as Record<AgentType, AgentConfig>,
  {
    get(_target, prop) {
      if (typeof prop === 'string' && isValidAgentId(prop)) {
        return getAgent(prop);
      }
      return undefined;
    },
    has(_target, prop) {
      return typeof prop === 'string' && isValidAgentId(prop);
    },
    ownKeys() {
      return AGENT_IDS;
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (typeof prop === 'string' && isValidAgentId(prop)) {
        return {
          configurable: true,
          enumerable: true,
          get: () => getAgent(prop),
        };
      }
      return undefined;
    },
  }
);

/** Agent project skill dirs scanned during discovery (excludes root `skills/`). */
function buildProjectSkillDirs(): string[] {
  return [
    ...new Set(
      AGENT_IDS.flatMap((id) => {
        const spec = AGENT_SPECS[id];
        return [spec.skillsDir, ...(spec.legacySkillsDirs ?? [])];
      })
    ),
  ]
    .filter((dir) => dir !== 'skills')
    .sort();
}

/** Agent project skill dirs scanned during discovery (excludes root `skills/`). */
export let AGENT_PROJECT_SKILL_DIRS = buildProjectSkillDirs();

/** Resolve unique legacy skill directories eligible for migration (excludes canonical and any active agent dir). */
export function getMigratableLegacySkillsDirs(
  isGlobal: boolean,
  cwd: string = process.cwd()
): string[] {
  const activeDirs = new Set<string>();
  const legacyDirs = new Set<string>();

  if (isGlobal) {
    const home = homedir();
    const ctx: PathContext = { home, configHome: getConfigHome(home) };
    activeDirs.add(resolve(join(home, '.agents', 'skills')));

    for (const id of AGENT_IDS) {
      const spec = AGENT_SPECS[id];
      if (!readsCanonicalGlobally(id)) {
        const active = resolveGlobalSkillsDir(spec, ctx);
        if (active) activeDirs.add(resolve(active));
      }
      for (const entry of spec.legacyGlobalSkillsDirs ?? []) {
        const dir = typeof entry === 'string' ? join(home, entry) : entry(ctx);
        if (dir) legacyDirs.add(resolve(dir));
      }
    }
  } else {
    activeDirs.add(resolve(join(cwd, '.agents', 'skills')));

    for (const id of AGENT_IDS) {
      const spec = AGENT_SPECS[id];
      activeDirs.add(resolveProjectSkillsDir(spec.skillsDir, cwd));
      for (const entry of spec.legacySkillsDirs ?? []) {
        if (entry === 'skills') continue;
        legacyDirs.add(resolve(join(cwd, entry)));
      }
    }
  }

  return [...legacyDirs].filter((dir) => !activeDirs.has(dir)).sort();
}

export async function detectInstalledAgents(cwd: string = process.cwd()): Promise<AgentType[]> {
  const ctx = createDetectContext(cwd);
  const installed: AgentType[] = [];
  for (const id of AGENT_IDS) {
    if (runDetect(AGENT_SPECS[id], ctx)) {
      installed.push(id);
    }
  }
  return installed;
}

export function getUniversalAgents(): AgentType[] {
  return AGENT_IDS.filter((id) => {
    const spec = AGENT_SPECS[id];
    return spec.skillsDir === '.agents/skills' && spec.showInUniversalList !== false;
  });
}

/** Universal agents shown in the interactive locked section (all universal agents still install). */
export function getVisibleUniversalAgents(): AgentType[] {
  return AGENT_IDS.filter((id) => {
    const spec = AGENT_SPECS[id];
    return (
      spec.skillsDir === '.agents/skills' &&
      spec.showInUniversalList !== false &&
      spec.showInUniversalPrompt !== false
    );
  });
}

export function getNonUniversalAgents(): AgentType[] {
  return AGENT_IDS.filter((id) => AGENT_SPECS[id].skillsDir !== '.agents/skills');
}

export function isUniversalAgent(type: AgentType): boolean {
  const spec = AGENT_SPECS[type];
  return spec.skillsDir === '.agents/skills' && !spec.configuredProjectSkillsDir;
}

export function readsCanonicalGlobally(type: AgentType): boolean {
  const spec = AGENT_SPECS[type];
  if (spec.globalSkillsDir === undefined || spec.globalReadsCanonical === false) return false;
  if (spec.configuredGlobalSkillsDir) return false;
  if (spec.globalReadsCanonical === true) return true;
  return isUniversalAgent(type) || spec.globalSkillsDir === '.agents/skills';
}

export function supportsGlobalInstall(type: AgentType): boolean {
  return AGENT_SPECS[type].globalSkillsDir !== undefined;
}

/** Resolve all agent skills dirs with one `homedir()`/`configHome` lookup and no Proxy materialization. */
export function getAgentSkillsDirMap(
  isGlobal: boolean,
  cwd: string = process.cwd()
): Map<AgentType, string> {
  const dirs = new Map<AgentType, string>();
  if (isGlobal) {
    const home = homedir();
    const ctx: PathContext = { home, configHome: getConfigHome(home) };
    for (const id of AGENT_IDS) {
      const dir = resolveGlobalSkillsDir(AGENT_SPECS[id], ctx);
      if (dir !== undefined) dirs.set(id, dir);
    }
  } else {
    for (const id of AGENT_IDS) {
      dirs.set(id, resolveProjectSkillsDir(AGENT_SPECS[id].skillsDir, cwd));
    }
  }
  return dirs;
}

export function getSubagentAgents(): AgentType[] {
  return AGENT_IDS.filter((id) => AGENT_SPECS[id].subagents !== undefined);
}

export function getOwnCanonicalAgents(): AgentType[] {
  return AGENT_IDS.filter((id) => AGENT_SPECS[id].ownsCanonicalDir === true);
}

export function getUseSupportedAgents(): AgentType[] {
  return AGENT_IDS.filter((id) => AGENT_SPECS[id].useCommand !== undefined);
}

export function getAllSubagentSkillsDirs(
  cwd: string = process.cwd()
): Array<{ agent: AgentType; dir: string }> {
  const dirs: Array<{ agent: AgentType; dir: string }> = [];
  for (const id of AGENT_IDS) {
    const subagents = AGENT_SPECS[id].subagents;
    if (!subagents) continue;
    for (const name of subagents.discover(cwd)) {
      dirs.push({ agent: id, dir: subagents.getSkillsDir(name, cwd) });
    }
  }
  return dirs;
}
