import express from 'express';
import { pino } from 'pino';
import { pinoHttp } from 'pino-http';
import { once } from 'node:events';
import { Writable } from 'node:stream';
import { describe, expect, it } from 'vite-plus/test';
import { loggerOptions } from '#/logger.ts';

/** A request through the same request logging as the API, and the lines it wrote. */
const logOf = async (headers: Record<string, string>, path = '/ping') => {
  const lines: string[] = [];

  const sink = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString());
      done();
    },
  });

  const app = express()
    .use(pinoHttp({ logger: pino({ ...loggerOptions, level: 'info' }, sink) }))
    .get('/ping', (_req, res) => {
      res.cookie('session', 'cookie-secret').send('pong');
    });

  const server = app.listen(0, '127.0.0.1');

  await once(server, 'listening');

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  await fetch(`http://127.0.0.1:${address.port}${path}`, { headers });
  server.close();

  return lines.join('');
};

describe('request logs', () => {
  it('never hold a session token, a portal token or a cookie', async () => {
    const log = await logOf({
      authorization: 'Bearer session-secret',
      'x-portal-token': 'portal-token-secret',
      cookie: 'session=cookie-secret',
    });

    expect(log).toContain('/ping');
    expect(log).not.toMatch(/session-secret|token-secret|cookie-secret/u);
  });

  it('never hold the token in an address, and keep the rest of it', async () => {
    const log = await logOf({}, '/ping?page=2&token=link-secret&size=3');

    expect(log).toContain('/ping?page=2&token=[Redacted]&size=3');
    expect(log).not.toContain('link-secret');
  });

  it('never hold the secret fields core redacts, at the top of a line or one level down', () => {
    const lines: string[] = [];
    const log = pino({ ...loggerOptions, level: 'info' }, { write: (line) => lines.push(line) });

    log.info({ password: 'pass-secret', input: { clientSecret: 'client-secret' } }, 'sign in');

    expect(lines.join('')).toContain('sign in');
    expect(lines.join('')).not.toMatch(/pass-secret|client-secret/u);
  });
});
