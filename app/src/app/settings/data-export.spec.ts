import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideI18n } from '../core/i18n';
import { SessionService } from '../session/session.service';
import { DataExport } from './data-export';

const USER = { userId: 'ana-id', email: 'ana@example.com', consented: true };
const urlOf = (part: number) => `/api/export?userId=ana-id&part=${part}`;

describe('DataExport', () => {
  let fixture: ComponentFixture<DataExport>;
  let http: HttpTestingController;
  let downloaded: { name: string; file: Blob }[];
  const share = vi.fn<(data: { files: File[] }) => Promise<void>>();

  const find = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  const press = (testId: string) => find(testId)?.querySelector('button')?.click();
  const status = () => find('export-status')?.textContent.trim();
  const expectRequest = (url: string) => vi.waitFor(() => http.expectOne({ method: 'GET', url }));
  const answer = async (part: number, body: object) =>
    (await expectRequest(urlOf(part))).flush({ state: 'a', hasMore: false, ...body });
  const fail = (code: number) => [null, { status: code, statusText: 'Refused' }] as const;

  /** Gives the browser what an iPhone has. */
  function useIphone(): void {
    vi.stubGlobal(
      'navigator',
      Object.create(navigator, {
        standalone: { value: true },
        maxTouchPoints: { value: 5 },
        canShare: { value: () => true },
        share: { value: share },
      }),
    );
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter([{ path: '', children: [] }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    share.mockReset();
    downloaded = [];
    let file: Blob;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      file = blob as Blob;
      return 'blob:export';
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloaded.push({ name: this.download, file });
    });
    fixture = TestBed.createComponent(DataExport);
    (await expectRequest('/api/session')).flush(USER);
    await vi.waitFor(() => expect(TestBed.inject(SessionService).userId()).toBe('ana-id'));
    await vi.waitFor(() => expect(find('export')).not.toBeNull());
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('should download all parts as one file, once for a double tap', async () => {
    press('export');
    press('export');
    await vi.waitFor(() => expect(status()).toBe('Preparing the file…'));
    await answer(0, { hasMore: true, file: { formatVersion: 1, weights: [1], diary: [1, 2] } });
    await answer(1, { file: { formatVersion: 1, weights: [], diary: [3] } });

    await vi.waitFor(() => expect(downloaded).toHaveLength(1));
    expect(downloaded[0].name).toBe('calorie-tracker-export.json');
    expect(JSON.parse(await downloaded[0].file.text())).toEqual({
      ...{ formatVersion: 1, weights: [1], diary: [1, 2, 3] },
    });
    await vi.waitFor(() => expect(status()).toBe(''));
    expect(find('export-save')).toBeNull();
  });

  it('should start again when the data changed between two parts', async () => {
    press('export');
    await answer(0, { hasMore: true, file: { diary: [1] } });
    await answer(1, { state: 'b', file: { diary: [9] } });
    await answer(0, { state: 'b', hasMore: true, file: { diary: [1, 2] } });
    await answer(1, { state: 'b', file: { diary: [3] } });

    await vi.waitFor(() => expect(downloaded).toHaveLength(1));
    expect(JSON.parse(await downloaded[0].file.text())).toEqual({ diary: [1, 2, 3] });
  });

  it('should give up when the data changes each time', async () => {
    press('export');
    for (let i = 0; i < 3; i++) {
      await answer(0, { hasMore: true, file: {} });
      await answer(1, { state: 'b', file: {} });
    }

    await vi.waitFor(() => expect(find('export-error')).not.toBeNull());
  });

  it('should say when a part fails, save nothing, and work the next time', async () => {
    press('export');
    await answer(0, { hasMore: true, file: {} });
    (await expectRequest(urlOf(1))).flush(...fail(500));

    await vi.waitFor(() => expect(find('export-error')?.textContent).toContain('Try again'));
    expect(downloaded).toEqual([]);

    press('export');
    await answer(0, { file: {} });
    await vi.waitFor(() => expect(downloaded).toHaveLength(1));
    await vi.waitFor(() => expect(find('export-error')).toBeNull());
  });

  it('should lead to the sign-in and say so when the session has ended', async () => {
    press('export');
    (await expectRequest(urlOf(0))).flush(...fail(401));
    (await expectRequest('/api/session')).flush(...fail(401));

    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/?signInProblem=ended'));
  });

  it('should save nothing after the user signed out meanwhile', async () => {
    press('export');
    const request = await expectRequest(urlOf(0));
    TestBed.inject(SessionService).user.set(null);
    request.flush({ state: 'a', hasMore: false, file: {} });
    await fixture.whenStable();

    expect(downloaded).toEqual([]);
  });

  describe('on an iPhone', () => {
    const load = async () => {
      press('export');
      await answer(0, { file: { diary: [1] } });
      await vi.waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    };

    beforeEach(useIphone);

    it('should open the share sheet instead of a download', async () => {
      share.mockResolvedValue();
      await load();

      const [file] = share.mock.calls[0][0].files;
      expect(file.name).toBe('calorie-tracker-export.json');
      expect(file.type).toBe('application/json');
      expect(JSON.parse(await file.text())).toEqual({ diary: [1] });
      await vi.waitFor(() => expect(find('export-save')).toBeNull());
      expect(downloaded).toEqual([]);
    });

    it.each(['NotAllowedError', 'AbortError'])(
      'should offer the file again without loading it after %s',
      async (name) => {
        share.mockRejectedValueOnce(new DOMException('', name)).mockResolvedValueOnce();
        await load();
        await vi.waitFor(() => expect(status()).toBe('The file is ready.'));
        expect(find('export-error')).toBeNull();

        press('export-save');
        await vi.waitFor(() => expect(find('export-save')).toBeNull());
        expect(share).toHaveBeenCalledTimes(2);
      },
    );

    it('should not open the share sheet on another page, but keep the file for Settings', async () => {
      press('export');
      const request = await expectRequest(urlOf(0));
      fixture.destroy();
      request.flush({ state: 'a', hasMore: false, file: {} });
      fixture = TestBed.createComponent(DataExport);

      await vi.waitFor(() => expect(find('export-save')).not.toBeNull());
      expect(share).not.toHaveBeenCalled();
    });

    it('should say when sharing fails', async () => {
      share.mockRejectedValue(new DOMException('', 'DataError'));
      await load();

      await vi.waitFor(() => expect(find('export-error')).not.toBeNull());
      expect(find('export-save')).toBeNull();
    });
  });
});
