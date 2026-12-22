import { expect, it, vi } from 'vite-plus/test';
import { portalRead } from '../read-limit.ts';

it('shares capacity across concurrent reads and keeps another organisation responsive', async () => {
  const gate = Promise.withResolvers<void>();
  let running = 0;

  const reads = Array.from({ length: 14 }, () =>
    portalRead('one', async () => {
      running++;
      await gate.promise;
      running--;
    }),
  );

  expect(running).toBe(2);
  await expect(portalRead('one', async () => 1)).rejects.toMatchObject({ status: 429 });
  await expect(portalRead('two', async () => 2)).resolves.toBe(2);
  gate.resolve();
  await Promise.all(reads);
  expect(running).toBe(0);
});

it('expires queued work and releases slots on database failure', async () => {
  vi.useFakeTimers();

  try {
    const gate = Promise.withResolvers<void>();
    const reads = [portalRead('slow', () => gate.promise), portalRead('slow', () => gate.promise)];
    const expired = vi.fn<() => Promise<number>>(async () => 1);
    const rejection = portalRead('slow', expired).catch((error: unknown) => error);

    await vi.advanceTimersByTimeAsync(1500);
    expect(await rejection).toMatchObject({ status: 429 });
    gate.reject(new Error('database unavailable'));
    await Promise.allSettled(reads);
    expect(expired).not.toHaveBeenCalled();
    await expect(portalRead('slow', async () => 3)).resolves.toBe(3);
  } finally {
    vi.useRealTimers();
  }
});
