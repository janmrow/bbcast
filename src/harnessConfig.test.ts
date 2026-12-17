import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

type Rule = {
  action: string;
  resource: string;
  effect: string;
};

type AgentConfig = {
  mode?: unknown;
  permissions?: Rule[];
};

type HarnessConfig = {
  default_agent?: unknown;
  permissions?: Rule[];
  agents?: Record<string, AgentConfig>;
};

const HARNESS_AGENTS: Record<string, string> = {
  developer: 'primary',
  principal: 'subagent',
  designer: 'subagent',
  reviewer: 'subagent',
  tester: 'subagent',
  challenger: 'subagent',
  mutator: 'subagent',
};

const DELEGATES = [
  'principal',
  'designer',
  'reviewer',
  'tester',
  'challenger',
  'mutator',
];

const SPECIALISTS = ['challenger', 'mutator'];

// grep is intentionally absent: OpenCode matches grep permissions against the
// requested regex rather than the search path, so it would bypass .env read denies.
const SPECIALIST_ALLOWED_ACTIONS = ['read', 'glob', 'shell'];

const SAFE_INSPECTION_COMMANDS = new Set([
  'pwd',
  'ls *',
  'node --version',
  'npm --version',
  'git status *',
  'git diff *',
  'git log *',
  'git show *',
  'git branch --show-current',
  'git rev-parse *',
  'git merge-base *',
  'git ls-files *',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRule(value: unknown): value is Rule {
  return (
    isRecord(value) &&
    typeof value.action === 'string' &&
    typeof value.resource === 'string' &&
    typeof value.effect === 'string'
  );
}

/**
 * Uses the installed TypeScript JSONC parser instead of stripping comments or
 * configuring another dependency. This checks the configuration structure; it
 * does not evaluate OpenCode's runtime permission semantics.
 */
function parseHarnessConfig(source: string): HarnessConfig {
  const result = ts.parseConfigFileTextToJson('opencode.jsonc', source);
  if (result.error) {
    const message = ts.flattenDiagnosticMessageText(result.error.messageText, '\n');
    throw new Error(`Invalid JSONC configuration: ${message}`);
  }
  if (!isRecord(result.config)) {
    throw new Error('Configuration root must be an object.');
  }

  return result.config as HarnessConfig;
}

function validateHarnessConfig(config: HarnessConfig): void {
  if (config.default_agent !== 'developer') {
    throw new Error('The default agent must remain developer.');
  }

  const agents = config.agents;
  if (!isRecord(agents)) {
    throw new Error('Configuration must define agents.');
  }

  for (const [id, expectedMode] of Object.entries(HARNESS_AGENTS)) {
    const agent: unknown = agents[id];
    if (!isRecord(agent) || agent.mode !== expectedMode) {
      throw new Error(`${id} must have mode ${expectedMode}.`);
    }
  }

  const globalSubagentRules = Array.isArray(config.permissions)
    ? config.permissions.filter(
        (rule) => isRule(rule) && rule.action === 'subagent',
      )
    : [];
  const lastGlobalSubagentRule = globalSubagentRules.at(-1);
  if (
    !lastGlobalSubagentRule ||
    lastGlobalSubagentRule.resource !== '*' ||
    lastGlobalSubagentRule.effect !== 'deny'
  ) {
    throw new Error('Global delegation must remain denied by default.');
  }

  for (const [id, agent] of Object.entries(agents)) {
    const permissions: unknown = agent.permissions;
    if (permissions === undefined && !Object.hasOwn(HARNESS_AGENTS, id)) {
      continue;
    }
    if (!Array.isArray(permissions) || !permissions.every(isRule)) {
      throw new Error(`${id} must define structured permission rules.`);
    }

    const delegateRules = permissions.filter((rule) => rule.action === 'subagent');
    const delegateAllows = delegateRules
      .filter((rule) => rule.effect === 'allow')
      .map((rule) => rule.resource);

    if (id === 'developer') {
      if (
        delegateAllows.includes('*') ||
        delegateAllows.length !== DELEGATES.length ||
        !DELEGATES.every((delegate) => delegateAllows.includes(delegate))
      ) {
        throw new Error('Developer must delegate only to the named harness roles.');
      }
    } else if (delegateRules.some((rule) => rule.effect !== 'deny')) {
      throw new Error(
        `Only developer may delegate; ${id} has a non-deny subagent rule.`,
      );
    }
  }

  for (const id of SPECIALISTS) {
    const permissions = agents[id].permissions ?? [];
    const first = permissions[0];
    if (
      !first ||
      first.action !== '*' ||
      first.resource !== '*' ||
      first.effect !== 'deny'
    ) {
      throw new Error(`${id} must start with a deny-all rule.`);
    }

    for (const rule of permissions) {
      if (rule.effect !== 'allow' && rule.effect !== 'deny') {
        throw new Error(`${id} has an unexpected permission effect: ${rule.effect}.`);
      }
      if (rule.effect !== 'allow') {
        continue;
      }
      if (!SPECIALIST_ALLOWED_ACTIONS.includes(rule.action)) {
        throw new Error(`${id} has an unexpected allow action: ${rule.action}.`);
      }
      if (rule.action === 'shell') {
        if (!SAFE_INSPECTION_COMMANDS.has(rule.resource)) {
          throw new Error(`${id} has an unexpected shell command: ${rule.resource}.`);
        }
      } else if (rule.resource !== '*') {
        throw new Error(`${id} has an unexpected ${rule.action} scope: ${rule.resource}.`);
      }
    }

    const lastReadAllowIndex = permissions.reduce(
      (last, rule, index) =>
        rule.action === 'read' && rule.resource === '*' && rule.effect === 'allow'
          ? index
          : last,
      -1,
    );
    for (const sensitivePattern of ['*.env', '*.env.*']) {
      const lastDenyIndex = permissions.reduce(
        (last, rule, index) =>
          rule.action === 'read' &&
          rule.resource === sensitivePattern &&
          rule.effect === 'deny'
            ? index
            : last,
        -1,
      );
      if (lastReadAllowIndex < 0 || lastDenyIndex <= lastReadAllowIndex) {
        throw new Error(`${id} must deny ${sensitivePattern} after the read allow.`);
      }
    }
  }
}

function readProjectConfig(): HarnessConfig {
  const source = readFileSync(resolve(process.cwd(), 'opencode.jsonc'), 'utf8');
  return parseHarnessConfig(source);
}

function validConfig(): HarnessConfig {
  return structuredClone(readProjectConfig());
}

function specialist(config: HarnessConfig, id: string): AgentConfig {
  const agent = config.agents?.[id];
  if (!agent?.permissions) {
    throw new Error(`Missing test setup for ${id}.`);
  }
  return agent;
}

describe('harness configuration invariants', () => {
  it('accepts the committed JSONC configuration and its JSONC syntax', () => {
    expect(() => validateHarnessConfig(readProjectConfig())).not.toThrow();
    expect(parseHarnessConfig('{ // comment\n "a": 1, }')).toEqual({ a: 1 });
  });

  it('rejects invalid JSONC syntax', () => {
    expect(() => parseHarnessConfig('{ "agents": }')).toThrow(/Invalid JSONC/);
  });

  it('rejects edit or arbitrary shell grants to a specialist', () => {
    const withEdit = validConfig();
    specialist(withEdit, 'mutator').permissions?.push({
      action: 'edit',
      resource: 'src/*',
      effect: 'allow',
    });
    expect(() => validateHarnessConfig(withEdit)).toThrow(/unexpected allow action: edit/);

    const withBuild = validConfig();
    specialist(withBuild, 'challenger').permissions?.push({
      action: 'shell',
      resource: 'npm run build',
      effect: 'allow',
    });
    expect(() => validateHarnessConfig(withBuild)).toThrow(
      /unexpected shell command: npm run build/,
    );

    const withGrep = validConfig();
    specialist(withGrep, 'challenger').permissions?.push({
      action: 'grep',
      resource: '*',
      effect: 'allow',
    });
    expect(() => validateHarnessConfig(withGrep)).toThrow(
      /unexpected allow action: grep/,
    );
  });

  it('rejects delegation outside the developer or a wildcard delegate', () => {
    const testerDelegates = validConfig();
    specialist(testerDelegates, 'tester').permissions?.push({
      action: 'subagent',
      resource: 'challenger',
      effect: 'allow',
    });
    expect(() => validateHarnessConfig(testerDelegates)).toThrow(
      /Only developer may delegate/,
    );

    const developerWildcard = validConfig();
    specialist(developerWildcard, 'developer').permissions?.push({
      action: 'subagent',
      resource: '*',
      effect: 'allow',
    });
    expect(() => validateHarnessConfig(developerWildcard)).toThrow(
      /Developer must delegate only to the named harness roles/,
    );

    const askDelegation = validConfig();
    specialist(askDelegation, 'tester').permissions?.push({
      action: 'subagent',
      resource: 'challenger',
      effect: 'ask',
    });
    expect(() => validateHarnessConfig(askDelegation)).toThrow(
      /Only developer may delegate/,
    );

    const lateGlobalAllow = validConfig();
    lateGlobalAllow.permissions?.push({
      action: 'subagent',
      resource: '*',
      effect: 'allow',
    });
    expect(() => validateHarnessConfig(lateGlobalAllow)).toThrow(
      /Global delegation must remain denied by default/,
    );
  });

  it('rejects sensitive-file denies that do not override the broad read allow', () => {
    const config = validConfig();
    const permissions = specialist(config, 'challenger').permissions!;
    const readAllow = permissions.findIndex(
      (rule) => rule.action === 'read' && rule.resource === '*' && rule.effect === 'allow',
    );
    const [envDeny] = permissions.splice(
      permissions.findIndex(
        (rule) =>
          rule.action === 'read' &&
          rule.resource === '*.env' &&
          rule.effect === 'deny',
      ),
      1,
    );
    permissions.splice(readAllow, 0, envDeny);
    expect(() => validateHarnessConfig(config)).toThrow(
      /challenger must deny \*\.env after the read allow/,
    );

    const lateReadAllow = validConfig();
    specialist(lateReadAllow, 'mutator').permissions?.push({
      action: 'read',
      resource: '*',
      effect: 'allow',
    });
    expect(() => validateHarnessConfig(lateReadAllow)).toThrow(
      /mutator must deny \*\.env after the read allow/,
    );
  });

  it('rejects ask permissions on a specialist', () => {
    const config = validConfig();
    specialist(config, 'challenger').permissions?.push({
      action: 'read',
      resource: '*.env',
      effect: 'ask',
    });
    expect(() => validateHarnessConfig(config)).toThrow(
      /challenger has an unexpected permission effect: ask/,
    );
  });

  it('rejects a missing deny-first rule on a specialist', () => {
    const config = validConfig();
    specialist(config, 'mutator').permissions?.shift();
    expect(() => validateHarnessConfig(config)).toThrow(
      /mutator must start with a deny-all rule/,
    );
  });
});
