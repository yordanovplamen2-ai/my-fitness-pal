import { TestBed } from '@angular/core/testing';
import { BarcodeCamera, createRepeatCheck } from './barcode-camera';

const EAN = '3800123456787';

describe('createRepeatCheck', () => {
  it('should accept a barcode that is read twice in a row', () => {
    const accept = createRepeatCheck();

    expect([EAN, EAN].map(accept)).toEqual([null, EAN]);
  });

  it('should ignore barcodes with a wrong check digit', () => {
    const accept = createRepeatCheck();

    expect(['3800123456788', '3800123456788', EAN, 'nonsense', EAN].map(accept)).toEqual([
      null,
      null,
      null,
      null,
      EAN,
    ]);
  });

  it('should start again when another barcode is read in between', () => {
    const accept = createRepeatCheck();

    expect([EAN, '96385074', EAN, EAN].map(accept)).toEqual([null, null, null, EAN]);
  });

  it('should take UPC-A and EAN-13 of a product for the same', () => {
    const accept = createRepeatCheck();

    expect(['036000291452', '0036000291452'].map(accept)).toEqual([null, '0036000291452']);
  });
});

describe('BarcodeCamera', () => {
  const stop = vi.fn();
  const stream = { active: true, getTracks: () => [{ stop }] };

  function setCamera(getUserMedia?: () => Promise<unknown>): void {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: getUserMedia && { getUserMedia },
    });
  }

  function scan(signal = new AbortController().signal): Promise<string> {
    const video = document.createElement('video');
    return TestBed.inject(BarcodeCamera).scan(video, signal, () => undefined);
  }

  beforeEach(() => {
    stop.mockClear();
    // The decoder can't be loaded here.
    vi.stubGlobal('fetch', () => Promise.reject(new Error('No network')));
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'mediaDevices');
  });

  it.each([
    ['NotAllowedError', 'denied'],
    ['NotFoundError', 'missing'],
    ['NotReadableError', 'busy'],
    ['UnknownError', 'failed'],
  ])('should say for %s that the camera is %s', async (name, problem) => {
    setCamera(() => Promise.reject(new DOMException('No', name)));

    await expect(scan()).rejects.toMatchObject({ problem });
  });

  it('should say that the camera is missing in a browser without one', async () => {
    setCamera();

    await expect(scan()).rejects.toMatchObject({ problem: 'missing' });
  });

  it('should turn the camera off when the decoder does not load', async () => {
    setCamera(() => Promise.resolve(stream));

    await expect(scan()).rejects.toMatchObject({ problem: 'decoder' });
    expect(stop).toHaveBeenCalled();
  });

  it('should turn the camera off when the user allows it after closing', async () => {
    let allow: (value: unknown) => void = () => undefined;
    setCamera(() => new Promise((resolve) => (allow = resolve)));
    const abort = new AbortController();
    const scanned = scan(abort.signal);
    abort.abort();
    expect(stop).not.toHaveBeenCalled();

    allow(stream);

    await expect(scanned).rejects.toMatchObject({ name: 'AbortError' });
    expect(stop).toHaveBeenCalled();
  });
});
