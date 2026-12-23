/**
 * A development-only static file server for `game/` (Node 22, standard library only).
 *
 *   node serve.ts [--port 8080]   ->   http://localhost:8080
 *
 * The game needs no server to exist — `game/index.html` is plain static files — but a module
 * script will not load over `file:`, so this serves the folder with the right MIME types while
 * developing and while capturing screenshots in headless Chrome. It binds to loopback only,
 * refuses any path that resolves outside `game/`, and is deliberately not hardened for the
 * internet: it ships as a convenience, not as part of the game.
 */

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The one directory this server will ever read from. */
const GAME_ROOT = resolve(fileURLToPath(new URL('./game', import.meta.url)));

/** Content types for everything the game ships; anything else is served as a plain byte stream. */
const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

/** The port from `--port <n>`, or 8080 when it is absent or not a usable port number. */
function readPortArgument(argv: readonly string[]): number {
  const at = argv.indexOf('--port');
  const asked = at === -1 ? NaN : Number(argv[at + 1]);
  return Number.isInteger(asked) && asked > 0 && asked < 65536 ? asked : 8080;
}

/**
 * The file a request URL names inside `game/`, or null when it escapes the root. A trailing slash
 * means that directory's index.html; the query string (the `?shot=` capture modes) is ignored here
 * because it is read by the game in the browser, never by the server.
 */
function resolveRequestedFile(requestUrl: string): string | null {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(requestUrl, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(GAME_ROOT, normalize(pathname)));
  if (file !== GAME_ROOT && !file.startsWith(GAME_ROOT + sep)) return null;
  return file;
}

const port = readPortArgument(process.argv.slice(2));

createServer((request, response) => {
  const file = resolveRequestedFile(request.url ?? '/');
  if (file === null) {
    response.writeHead(403, { 'content-type': 'text/plain' }).end('forbidden\n');
    return;
  }
  let bytes: number;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) throw new Error('not a regular file');
    bytes = stats.size;
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain' }).end('not found\n');
    return;
  }
  response.writeHead(200, {
    'content-type': CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': bytes,
    'cache-control': 'no-store',
  });
  createReadStream(file).pipe(response);
}).listen(port, '127.0.0.1', () => {
  console.log(`PRISM POP is served from game/ on http://localhost:${port}`);
  console.log(`screenshot modes: /?shot=action  /?shot=chain  /?shot=levels  /?shot=clear`);
});
