import type { Agent } from './model';
export type Resource = { id: string; kind: 'Skill' | 'MCP'; name: string; source: string };
export type Connection = {
  agent: Exclude<Agent, 'mock'>;
  mode: 'login' | 'key';
  url: string;
  model: string;
  effort: 'default' | 'low' | 'medium' | 'high' | 'xhigh';
  capabilities: string[];
};
export type AgentClient = {
  inventory: () => Promise<LocalAgent[]>;
  versions: () => Promise<{ agent: Provider; version?: string }[]>;
  manage: (
    agent: Provider,
    path: string | undefined,
    english: boolean,
  ) => Promise<'done' | 'cancelled' | 'external' | 'npm' | 'store'>;
  resources: () => Promise<{ items: Resource[]; skipped: string[] }>;
  connection: (agent: Connection['agent']) => Promise<Connection & { hasKey: boolean }>;
  configure: (data: Connection & { secret?: string }) => Promise<void>;
};
export type Provider = Connection['agent'];
export type Installation = {
  path: string;
  source: 'npm' | 'WinGet' | 'Store' | 'PATH';
  version?: string;
};
export type LocalAgent = { agent: Provider; copies: Installation[]; latest?: string };
