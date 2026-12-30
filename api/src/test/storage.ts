import { once } from 'node:events';
import { createServer, type Server, type ServerResponse } from 'node:http';
import { stored } from './stored-files.ts';

/** What storage holds for a file. */
export const bytesOf = (id: string) => `the bytes of ${id}`;

/** Writes until the other side stops reading, and then until it leaves. */
const pour = (res: ServerResponse) => {
  while (res.writable && res.write(Buffer.alloc(65_536)));

  res.once('drain', () => pour(res));
};

/** Promises more than it sends, then drops the connection. */
const halve = (res: ServerResponse) => {
  res.writeHead(200, { 'content-length': 1000 }).write('half', () => res.destroy());
};

/** How storage answers for the files that are not simply there. */
const ANSWERS = new Map<string, (res: ServerResponse) => void>([
  ['gone', (res) => res.writeHead(404).end('no such key')],
  ['refused', (res) => res.writeHead(500).end('try later')],
  ['halved', halve],
  ['endless', (res) => pour(res.writeHead(200))],
]);

/** The endless files storage is still sending. */
export const sending = new Set<string>();

/** File storage, played by a server of the test's own: each file in `stored` at its id. */
export const storageServer = () =>
  createServer((req, res) => {
    const id = [...stored.keys()].find((key) => req.url === `/${key}`);

    if (!id) {
      res.writeHead(404).end();

      return;
    }

    sending.add(id);
    res.once('close', () => sending.delete(id));

    const answer = ANSWERS.get(id);

    if (answer) answer(res);
    else res.writeHead(200, { 'content-type': 'text/plain' }).end(bytesOf(id));
  });

/** Starts a server on a free port and gives its address. */
export const listen = async (server: Server) => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  return `http://127.0.0.1:${address.port}`;
};
