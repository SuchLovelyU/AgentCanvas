import { safeStorage } from 'electron';
import { join } from 'node:path';
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { z } from 'zod';
const provider = z.enum(['codex', 'claudecode', 'geminicli', 'opencode']);
const settings = z.object({
  agent: provider,
  effort: z.enum(['default', 'low', 'medium', 'high', 'xhigh']).default('default'),
  capabilities: z.array(z.string().max(160)).max(5000).default([]),
  mode: z.enum(['login', 'key']),
  url: z.string().trim().max(2048),
  model: z.string().trim().max(200),
});
const stored = settings.extend({ encrypted: z.string().optional() });
export function connectionStore(dir: string) {
  function file(agent: string) {
    return join(dir, `agent-${provider.parse(agent)}.json`);
  }
  function get(value: unknown) {
    const agent = provider.parse(value);
    const path = file(agent);
    return existsSync(path)
      ? stored.parse(JSON.parse(readFileSync(path, 'utf8')))
      : stored.parse({ agent, mode: 'login', model: '', url: '' });
  }
  return {
    read(value: unknown) {
      const { encrypted, ...profile } = get(value);
      return { ...profile, hasKey: !!encrypted };
    },
    save(value: unknown) {
      const profile = settings.parse(value);
      const previous = get(profile.agent);
      let encrypted: string | undefined;
      if (profile.mode === 'key') {
        const url = new URL(profile.url);
        if (
          url.username ||
          url.password ||
          url.search ||
          url.hash ||
          !(
            url.protocol === 'https:' ||
            (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
          )
        )
          throw Error('invalid endpoint');
        const { secret } = z
          .object({ secret: z.string().trim().max(8192).optional() })
          .parse(value);
        if (secret) {
          if (
            !safeStorage.isEncryptionAvailable() ||
            (process.platform === 'linux' &&
              safeStorage.getSelectedStorageBackend() === 'basic_text')
          )
            throw Error('secure storage unavailable');
          encrypted = safeStorage.encryptString(secret).toString('base64');
        } else if (previous.url === profile.url && previous.encrypted)
          encrypted = previous.encrypted;
        else throw Error('missing key');
      } else profile.url = '';
      const path = file(profile.agent);
      writeFileSync(path + '.tmp', JSON.stringify({ ...profile, encrypted }), { mode: 0o600 });
      renameSync(path + '.tmp', path);
    },
  };
}
