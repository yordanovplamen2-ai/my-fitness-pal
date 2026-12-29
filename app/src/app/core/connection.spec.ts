import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Connection, watchConnection } from './connection';

describe('Connection', () => {
  const fetch = vi.fn<() => Promise<Response>>();
  let connection: Connection;
  let http: HttpTestingController;

  const lose = () => fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  const answer = (status = 200) => fetch.mockResolvedValue(new Response(null, { status }));
  const send = () => {
    TestBed.inject(HttpClient)
      .get('/api/anything')
      .subscribe({ error: () => undefined });
    return http.expectOne('/api/anything');
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetch);
    fetch.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([watchConnection])),
        provideHttpClientTesting(),
      ],
    });
    connection = TestBed.inject(Connection);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('should ask the server when the browser says that it is offline, and not believe it', async () => {
    connection.start();
    answer();
    window.dispatchEvent(new Event('offline'));
    await vi.advanceTimersByTimeAsync(0);
    expect(connection.offline()).toBe(false);

    lose();
    window.dispatchEvent(new Event('offline'));
    await vi.advanceTimersByTimeAsync(0);
    expect(connection.offline()).toBe(true);
  });

  it('should notice a lost connection from a request, and its return by itself', async () => {
    lose();
    send().error(new ProgressEvent('error'));
    await vi.advanceTimersByTimeAsync(0);
    expect(connection.offline()).toBe(true);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(connection.offline()).toBe(true);

    answer();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(connection.offline()).toBe(false);
    fetch.mockClear();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('should not take a single failed request or an error of the server for being offline', async () => {
    answer(500);
    send().error(new ProgressEvent('error'));
    await vi.advanceTimersByTimeAsync(0);
    expect(connection.offline()).toBe(false);

    send().flush(null, { status: 503, statusText: 'Failed' });
    expect(connection.offline()).toBe(false);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('should be back as soon as any request is answered', async () => {
    lose();
    expect(await connection.check()).toBe(false);

    send().flush({});

    expect(connection.offline()).toBe(false);
  });

  it('should not let a late failure hide a newer answer', async () => {
    let fail = (): void => undefined;
    fetch.mockReturnValue(
      new Promise((_, reject) => (fail = () => reject(new TypeError('Failed to fetch')))),
    );
    const checked = connection.check();
    send().flush({});
    fail();

    expect(await checked).toBe(true);
    expect(connection.offline()).toBe(false);
  });

  it('should keep requests to the API away from the service worker', () => {
    expect(send().request.headers.has('ngsw-bypass')).toBe(true);
  });
});
