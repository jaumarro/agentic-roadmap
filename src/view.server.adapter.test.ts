import { request } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { serveOnFirstFree, serveView, type ViewServer } from './view.server.adapter.ts';

type Reply = { status: number; headers: Record<string, string | string[] | undefined>; body: string };

type Asked = { host?: string | undefined; path?: string; method?: string };

function fetchWithHost(url: string, { host, path = '/', method = 'GET' }: Asked = {}): Promise<Reply> {
  const { hostname, port } = new URL(url);
  const headers = host === undefined ? {} : { host };
  return new Promise((resolve, reject) => {
    const sent = request({ hostname, port, path, method, headers }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => (body += chunk));
      response.on('end', () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body }));
    });
    sent.on('error', reject);
    sent.end();
  });
}

let server: ViewServer | null = null;
let plan = 'one';
let reads = 0;
let reported: string[] = [];

afterEach(async () => {
  await server?.close();
  server = null;
});

async function start(render: (nonce: string) => string = (nonce) => `<p>${nonce}</p>`): Promise<string> {
  plan = 'one';
  reads = 0;
  reported = [];
  const read = (): string => {
    reads += 1;
    return plan;
  };
  server = await serveView({ render, read, report: (reason) => reported.push(reason) }, 0);
  return server.url;
}

describe('serveView', () => {
  it('serves the page on loopback with a policy that only runs its own script', async () => {
    const url = await start();
    const reply = await fetchWithHost(url);
    const nonce = /<p>(.*)<\/p>/.exec(reply.body)?.[1] ?? '';

    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
    expect(reply.status).toBe(200);
    expect(nonce).not.toBe('');
    expect(reply.headers['content-security-policy']).toContain(`script-src 'nonce-${nonce}'`);
    expect(reply.headers['content-security-policy']).toContain("default-src 'none'");
  });

  it.each<[string, Asked, number]>([
    ['a request that names another host', { host: 'evil.example:80' }, 403],
    ['a loopback name without the port', { host: '127.0.0.1' }, 403],
    ['the same port named as localhost', { host: 'localhost' }, 200],
    ['any path but the page and its events', { path: '/secret' }, 404],
    ['a path no URL parser takes, without falling over', { path: '//[' }, 404],
    ['a query after the page’s path', { path: '/?x=1' }, 200],
    ['anything but a GET', { method: 'POST' }, 405],
  ])('answers %s with its status', async (_, asked, status) => {
    const url = await start();
    const port = new URL(url).port;
    const host = asked.host === 'localhost' ? `localhost:${port}` : asked.host;

    expect((await fetchWithHost(url, { ...asked, host })).status).toBe(status);
    expect((await fetchWithHost(url)).status).toBe(200);
  });

  it('answers 500 with plain text when the plan cannot be drawn', async () => {
    const url = await start(() => {
      throw new Error('roadmap/GET.yaml is not YAML.');
    });
    const reply = await fetchWithHost(url);

    expect(reply.status).toBe(500);
    expect(reply.headers['content-type']).toContain('text/plain');
    expect(reply.body).toBe('roadmap/GET.yaml is not YAML.\n');
    expect(reported).toEqual(['roadmap/GET.yaml is not YAML.']);
  });

  it('reads the plan again only while a page is open to be told', async () => {
    await start();
    const atStart = reads;

    await new Promise((resolve) => setTimeout(resolve, 1700));

    expect(reads).toBe(atStart);
  });

  it('tells an open page when the plan changes', async () => {
    const url = await start();
    const response = await fetch(`${url}events`);
    const decoder = new TextDecoder();
    let text = '';
    plan = 'two';
    for await (const chunk of response.body ?? []) {
      text += decoder.decode(chunk);
      if (text.includes('event: change')) break;
    }

    expect(response.headers.get('content-type')).toBe('text/event-stream');
    expect(text).toContain('event: change');
  });
});

describe('serveOnFirstFree', () => {
  it('skips a port another server holds, and gives up with null when every one is taken', async () => {
    const held = Number(new URL(await start()).port);
    const source = { render: () => '', read: () => '', report: () => undefined };
    const next = await serveOnFirstFree(source, [held, 0]);
    const none = await serveOnFirstFree(source, [held]);
    await next?.close();

    expect(next).not.toBeNull();
    expect(new URL(next?.url ?? '').port).not.toBe(String(held));
    expect(none).toBeNull();
  });
});
