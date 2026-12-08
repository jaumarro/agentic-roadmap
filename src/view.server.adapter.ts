import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** What the server serves: the page for a script nonce, and a cheap reading of the plan that changes when it does. */
export type ViewSource = {
  render: (nonce: string) => string;
  read: () => string;
  /** Told why a page could not be drawn, as the browser that asked is not where the command runs. */
  report: (reason: string) => void;
};

/** A running viewer: the address to print, and how to stop it with its open streams. */
export type ViewServer = { url: string; close: () => Promise<void> };

// How often the source is read again: often enough to feel live, rare enough to cost nothing.
const POLL_MS = 1500;
// Proxies close a stream that stays silent; a comment line every so often keeps it open.
const KEEP_ALIVE_MS = 25_000;
const HOST = '127.0.0.1';

function readPolicy(nonce: string): string {
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    "style-src 'unsafe-inline'",
    'img-src data:',
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/**
 * Whether the request names this server by a loopback name: a page elsewhere that points its own domain at 127.0.0.1
 * (DNS rebinding) sends its own name, and is refused.
 */
function isLocal(request: IncomingMessage, port: number): boolean {
  return [`${HOST}:${port}`, `localhost:${port}`].includes(request.headers.host ?? '');
}

/** Where the server really listens, which is what the printed address and the Host check go by. */
function readBound(address: AddressInfo | string | null, port: number): { host: string; port: number } {
  return typeof address === 'object' && address !== null
    ? { host: address.address, port: address.port }
    : { host: HOST, port };
}

/** The path of a request target, without `new URL`, which throws on a target as `//[`. */
function readPath(target: string | undefined): string {
  return (target ?? '/').split('?')[0] ?? '/';
}

function sendText(response: ServerResponse, status: number, text: string): void {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' });
  response.end(text);
}

/** Opens `url` in the system's browser, without waiting for it; a machine with none just keeps the printed address. */
export function openBrowser(url: string): void {
  const [command, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['explorer.exe', [url]]
        : ['xdg-open', [url]];
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', () => undefined);
  child.unref();
}

/** Serves the viewer on the loopback interface only, and tells open pages through server-sent events when to reload. */
export function serveView(source: ViewSource, port: number): Promise<ViewServer> {
  const streams = new Set<ServerResponse>();
  let last = '';
  const readSafely = (): string => {
    try {
      return source.read();
    } catch (error) {
      return error instanceof Error ? `error:${error.message}` : 'error';
    }
  };

  const server = createServer((request, response) => {
    const own = readBound(server.address(), port).port;
    if (!isLocal(request, own)) return sendText(response, 403, 'Only this machine can open the viewer.\n');
    if (request.method !== 'GET') return sendText(response, 405, 'The viewer only reads.\n');
    const path = readPath(request.url);
    if (path === '/events') {
      response.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-store',
        connection: 'keep-alive',
      });
      response.write('retry: 2000\n\n');
      streams.add(response);
      request.on('close', () => streams.delete(response));
      return;
    }
    if (path !== '/') return sendText(response, 404, 'Not here: the viewer is at /.\n');
    const nonce = randomBytes(16).toString('base64');
    try {
      const page = source.render(nonce);
      response.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': readPolicy(nonce),
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'cache-control': 'no-store',
      });
      response.end(page);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'The plan could not be read.';
      source.report(reason);
      sendText(response, 500, `${reason}\n`);
    }
  });

  const poll = setInterval(() => {
    // With no page open there is nobody to tell, and a page that opens later is drawn fresh.
    if (streams.size === 0) return;
    const now = readSafely();
    if (now === last) return;
    last = now;
    for (const stream of streams) stream.write('event: change\ndata: \n\n');
  }, POLL_MS);
  const keepAlive = setInterval(() => {
    for (const stream of streams) stream.write(': still here\n\n');
  }, KEEP_ALIVE_MS);
  last = readSafely();

  return new Promise((resolve, reject) => {
    server.once('error', (error) => {
      clearInterval(poll);
      clearInterval(keepAlive);
      reject(error);
    });
    server.listen(port, HOST, () => {
      const bound = readBound(server.address(), port);
      resolve({
        url: `http://${bound.host}:${bound.port}/`,
        close: () =>
          new Promise((done) => {
            clearInterval(poll);
            clearInterval(keepAlive);
            for (const stream of streams) stream.end();
            server.close(() => done());
          }),
      });
    });
  });
}

/** Serves on the first of `ports` nobody else listens on; null when every one is taken. */
export async function serveOnFirstFree(source: ViewSource, ports: number[]): Promise<ViewServer | null> {
  for (const port of ports) {
    try {
      return await serveView(source, port);
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EADDRINUSE')) throw error;
    }
  }
  return null;
}
