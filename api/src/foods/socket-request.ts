/** The parts we use of a socket of Cloudflare Workers. */
export interface Socket {
  readonly readable: ReadableStream<Uint8Array>;
  readonly writable: WritableStream<Uint8Array>;
  readonly opened: Promise<unknown>;
  readonly closed: Promise<unknown>;
  close(): Promise<void>;
}

/** Opens a connection with TLS, which checks the server's certificate. */
export type OpenSocket = (hostname: string) => Socket | Promise<Socket>;

/** The answer to a request. */
export interface Answer {
  readonly status: number;
  /** Where a redirect leads, which is not followed. */
  readonly location: string | null;
  readonly body: string;
}

/**
 * Sends a `GET` over a socket.
 *
 * Cloudflare adds the site's address to every `fetch` of a Worker, in the header `CF-Worker`. Ours
 * contains the developer's name, which others don't need. A socket sends only what is written here.
 *
 * It uses HTTP/1.0, whose answers end when the server closes the connection.
 *
 * @param open - Opens the connection.
 * @param url - The address, with HTTPS.
 * @param headers - The headers besides `Host`.
 * @param options - When to give up, and how many bytes the answer can have.
 * @returns The answer.
 * @throws Error when the request fails, or the answer is too large or not HTTP.
 */
export async function requestOverSocket(
  open: OpenSocket,
  url: URL,
  headers: Readonly<Record<string, string>>,
  { signal, maxBytes }: { readonly signal: AbortSignal; readonly maxBytes: number },
): Promise<Answer> {
  signal.throwIfAborted();
  const socket = await open(url.hostname);
  // Failures also reach the reader below.
  socket.opened.catch(() => undefined);
  socket.closed.catch(() => undefined);
  const close = () => void socket.close().catch(() => undefined);
  const aborted = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true });
  });
  aborted.catch(() => undefined);
  try {
    return parseAnswer(await Promise.race([exchange(), aborted]));
  } finally {
    close();
  }

  async function exchange(): Promise<string> {
    const lines = Object.entries({ Host: url.hostname, ...headers, Connection: 'close' }).map(
      ([name, value]) => `${name}: ${value}`,
    );
    const request = [`GET ${url.pathname}${url.search} HTTP/1.0`, ...lines, '', ''].join('\r\n');
    const writer = socket.writable.getWriter();
    await writer.write(new TextEncoder().encode(request));
    const reader = socket.readable.getReader();
    const decoder = new TextDecoder();
    let [text, size] = ['', 0];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return text + decoder.decode();
      }
      size += value.byteLength;
      if (size > maxBytes) {
        throw new Error('The answer is too large');
      }
      text += decoder.decode(value, { stream: true });
    }
  }
}

function parseAnswer(text: string): Answer {
  const end = text.indexOf('\r\n\r\n');
  const [first, ...lines] = text.slice(0, Math.max(end, 0)).split('\r\n');
  const status = /^HTTP\/1\.[01] (\d{3})\b/.exec(first)?.[1];
  if (!status) {
    throw new Error('The answer is not HTTP');
  }
  const location = lines
    .map((line) => /^location:\s*(.+)$/i.exec(line)?.[1].trim())
    .find((value) => value !== undefined);
  return { status: Number(status), location: location ?? null, body: text.slice(end + 4) };
}
