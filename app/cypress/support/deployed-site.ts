import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, request, type Server } from 'node:http';
import type { Socket } from 'node:net';
import { extname, join } from 'node:path';
import { BUILT_COMMIT } from './built-commit';
import { DEPLOYED_SITE_PORT } from './service-worker';

const BUILT_FILES = join(import.meta.dirname, '../../dist/app/browser');
const API_PORT = 4201;
const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
};

/** What a site has after a deploy. */
interface Deployed {
  readonly commit: string;
  readonly files: ReadonlyMap<string, Buffer>;
}

let deployed: Deployed | undefined;
let server: Server | undefined;
const sockets = new Set<Socket>();

/**
 * Makes another version out of the built app, with another commit and other names of its files.
 *
 * @param commit - The commit, as long as the built one. The built one leaves the app as it is.
 */
function createVersion(commit: string): Deployed {
  const rename = (text: string) =>
    commit === BUILT_COMMIT
      ? text
      : text
          .replaceAll(BUILT_COMMIT, commit)
          .replace(/\b(chunk|main|styles)-(?=[A-Z0-9]{8}\.)/g, `$1-${commit.slice(0, 4)}`);
  const files = new Map<string, Buffer>();
  for (const name of readdirSync(BUILT_FILES, { recursive: true, encoding: 'utf8' })) {
    const path = join(BUILT_FILES, name);
    if (statSync(path).isFile()) {
      const content = readFileSync(path);
      const isText = /\.(js|css|html|json)$/.test(name);
      files.set(`/${rename(name)}`, isText ? Buffer.from(rename(content.toString())) : content);
    }
  }
  const list = JSON.parse(String(files.get('/ngsw.json'))) as {
    timestamp: number;
    hashTable: Record<string, string>;
  };
  // As every build has, also one of an earlier commit.
  list.timestamp = Date.now();
  for (const name of Object.keys(list.hashTable)) {
    list.hashTable[name] = createHash('sha1')
      .update(files.get(name) ?? '')
      .digest('hex');
  }
  files.set('/ngsw.json', Buffer.from(JSON.stringify(list)));
  return { commit, files };
}

/** Passes a request on to the API, and says which commit is deployed. */
async function askApi(incoming: IncomingMessage) {
  // Compressed answers can't be changed.
  const headers = { ...incoming.headers, 'accept-encoding': 'identity' };
  return new Promise<{ status: number; headers: IncomingMessage['headers']; body: Buffer }>(
    (resolve, reject) => {
      const outgoing = request(
        { port: API_PORT, path: incoming.url, method: incoming.method, headers },
        (answer) => {
          const parts: Buffer[] = [];
          answer.on('data', (part: Buffer) => parts.push(part));
          answer.on('end', () => {
            const { statusCode = 500, headers: answered } = answer;
            let body = Buffer.concat(parts);
            if (incoming.url?.startsWith('/api/site')) {
              const site = JSON.parse(String(body)) as object;
              body = Buffer.from(JSON.stringify({ ...site, commit: deployed?.commit }));
              delete answered['content-length'];
            }
            resolve({ status: statusCode, headers: answered, body });
          });
        },
      );
      outgoing.on('error', reject);
      incoming.pipe(outgoing);
    },
  );
}

/**
 * Deploys a version to a site that only the tests of the service worker use. Like Cloudflare, it answers
 * with `index.html` for files that it does not have.
 *
 * @param commit - The commit of the version.
 * @returns Nothing, as `null` for Cypress.
 */
export async function deploySite(commit: string): Promise<null> {
  deployed = createVersion(commit);
  if (!server) {
    await startSite();
  }
  return null;
}

/** Starts the site with the last version, such as after {@link stopSite}. */
export async function startSite(): Promise<null> {
  const started = createServer((incoming, outgoing) => {
    const { pathname } = new URL(incoming.url ?? '/', 'http://localhost');
    if (pathname.startsWith('/api/')) {
      askApi(incoming).then(
        ({ status, headers, body }) => outgoing.writeHead(status, headers).end(body),
        () => outgoing.destroy(),
      );
      return;
    }
    const found = deployed?.files.get(pathname);
    const type = TYPES[found ? extname(pathname) : '.html'];
    outgoing
      .writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' })
      .end(found ?? deployed?.files.get('/index.html'));
  });
  started.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((resolve, reject) => {
    started.once('error', reject);
    started.listen(DEPLOYED_SITE_PORT, resolve);
  });
  server = started;
  return null;
}

/** Stops the site, which looks like no connection to the app. */
export async function stopSite(): Promise<null> {
  const stopped = server;
  server = undefined;
  if (stopped) {
    const closed = new Promise((resolve) => stopped.close(resolve));
    sockets.forEach((socket) => socket.destroy());
    await closed;
  }
  return null;
}

/** Replaces the service worker by the one that removes itself, as the README says. */
export function switchOffServiceWorker(): null {
  const off = deployed?.files.get('/safety-worker.js');
  if (deployed && off) {
    deployed = { ...deployed, files: new Map(deployed.files).set('/ngsw-worker.js', off) };
  }
  return null;
}
