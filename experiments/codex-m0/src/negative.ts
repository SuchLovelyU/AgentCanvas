import { category, Fault } from './rpc.ts';
import { isolated, managed } from './worker.ts';

// Real protocol error, no model turn. Never resume a real user's session here.
try {
  const code = await isolated((cwd) =>
    managed(cwd, async (client) => {
      try {
        await client.call('thread/resume', {
          threadId: 'invalid-m0-id',
          cwd,
          sandbox: 'read-only',
          approvalPolicy: 'never',
        });
      } catch (error) {
        const result = category(error);
        if (result === 'rpc:-32600') return result;
        throw error;
      }
      throw new Fault('unexpected-resume');
    }),
  );
  console.log(JSON.stringify({ scenario: 'invalid-thread-id', code, modelTurns: 0, closed: true }));
} catch (error) {
  console.error(category(error));
  process.exitCode = 1;
}
