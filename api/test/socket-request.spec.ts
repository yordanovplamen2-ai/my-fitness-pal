import { describe, expect, it, vi } from 'vitest';
import { requestOverSocket, type Socket } from '../src/foods/socket-request';

const URL_WITH_QUERY = new URL('https://food.test/product/3800123456787?fields=code');

/** Creates a socket that receives the parts one after another, and stays open without an end. */
function createSocket(parts: readonly string[], ends = true) {
  const sent: string[] = [];
  const close = vi.fn(() => Promise.resolve());
  const socket: Socket = {
    readable: new ReadableStream<Uint8Array>({
      start(controller) {
        parts.forEach((part) => controller.enqueue(Buffer.from(part, 'latin1')));
        if (ends) {
          controller.close();
        }
      },
    }),
    writable: new WritableStream<Uint8Array>({
      write: (chunk) => void sent.push(Buffer.from(chunk).toString()),
    }),
    opened: Promise.resolve(),
    closed: Promise.resolve(),
    close,
  };
  return { socket, sent, close };
}

function send(
  socket: Socket | Error,
  { signal = AbortSignal.timeout(5000), maxBytes = 1000 } = {},
) {
  const open = () => (socket instanceof Error ? Promise.reject(socket) : socket);
  return requestOverSocket(open, URL_WITH_QUERY, { 'User-Agent': 'App/1' }, { signal, maxBytes });
}

describe('requestOverSocket', () => {
  it('should send only what it was given, and read the answer', async () => {
    const { socket, sent, close } = createSocket([
      'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n',
      // A letter in two parts.
      '\r\n{"name":"\xd0',
      '\xaf"}',
    ]);

    expect(await send(socket)).toEqual({ status: 200, location: null, body: '{"name":"Я"}' });
    expect(sent.join('')).toBe(
      'GET /product/3800123456787?fields=code HTTP/1.0\r\n' +
        'Host: food.test\r\nUser-Agent: App/1\r\nConnection: close\r\n\r\n',
    );
    expect(close).toHaveBeenCalled();
  });

  it('should return a redirect without following it', async () => {
    const { socket } = createSocket(['HTTP/1.1 302 Found\r\nlocation: https://else.test/\r\n\r\n']);

    expect(await send(socket)).toEqual({ status: 302, location: 'https://else.test/', body: '' });
  });

  it('should stop reading an answer that is too large', async () => {
    const { socket, close } = createSocket(['HTTP/1.1 200 OK\r\n\r\n', 'x'.repeat(1000)], false);

    await expect(send(socket)).rejects.toThrow('too large');
    expect(close).toHaveBeenCalled();
  });

  it('should give up on a server that never ends its answer', async () => {
    const { socket, close } = createSocket(['HTTP/1.1 200 OK\r\n\r\n'], false);

    await expect(send(socket, { signal: AbortSignal.timeout(20) })).rejects.toThrow('timeout');
    expect(close).toHaveBeenCalled();
  });

  it.each([[[]], [['SSH-2.0-OpenSSH']], [['HTTP/1.1 200 OK\r\n']]])(
    'should refuse the answer %j',
    async (parts) => {
      await expect(send(createSocket(parts).socket)).rejects.toThrow('not HTTP');
    },
  );

  it('should fail when there is no connection', async () => {
    await expect(send(new Error('refused'))).rejects.toThrow('refused');
  });
});
