import { Injectable } from '@angular/core';
import { parseBarcode } from '@calorie-tracker/shared';
import type { Decode } from './barcode-decoder';

/** How long to wait between two pictures, so that the phone stays cool. */
const PAUSE_MS = 100;

/** What the names of the browser's errors mean. */
const PROBLEMS: Readonly<Record<string, CameraProblem>> = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'missing',
  OverconstrainedError: 'missing',
  NotReadableError: 'busy',
  AbortError: 'busy',
};

/** Why no barcode can be scanned. */
export type CameraProblem =
  /** The user or the browser does not allow it. */
  | 'denied'
  | 'missing'
  /** Another app has it, or it stopped. */
  | 'busy'
  | 'failed'
  /** The part that reads barcodes could not be loaded. */
  | 'decoder';

/** The camera can't be used. */
export class CameraError extends Error {
  /**
   * @param problem - What is wrong.
   * @param cause - The error behind it.
   */
  constructor(
    readonly problem: CameraProblem,
    cause?: unknown,
  ) {
    super(problem, { cause });
  }
}

/**
 * Reads a barcode with the camera. A native wrapper can replace it, and so do tests.
 */
@Injectable({ providedIn: 'root', useFactory: () => new WebBarcodeCamera() })
export abstract class BarcodeCamera {
  /**
   * Turns on the camera until it has read a barcode. The camera is off when this ends in any way. No
   * picture is stored or sent.
   *
   * @param video - Shows what the camera sees.
   * @param signal - Turns the camera off, also while the user is still asked for permission.
   * @param started - Called when barcodes can be read.
   * @returns The barcode, as `parseBarcode` returns it, once it was read the same twice.
   * @throws CameraError when it does not work, or the reason of the signal.
   */
  abstract scan(video: HTMLVideoElement, signal: AbortSignal, started: () => void): Promise<string>;
}

/**
 * Reads barcodes with the camera of the browser. It has its own decoder, because Safari has none.
 */
class WebBarcodeCamera extends BarcodeCamera {
  /** The decoder, once it was loaded. */
  private decoder?: Promise<Decode>;

  async scan(video: HTMLVideoElement, signal: AbortSignal, started: () => void): Promise<string> {
    // Meanwhile, because the user can take long to answer the browser's question.
    const loading = this.load();
    // The camera can fail first, and nothing waits for the decoder then.
    loading.catch(() => undefined);
    const stream = await openCamera();
    const release = () => {
      stream.getTracks().forEach((track) => track.stop());
      // The next scan can use the video already.
      if (video.srcObject === stream) {
        video.srcObject = null;
      }
    };
    signal.addEventListener('abort', release);
    try {
      signal.throwIfAborted();
      video.srcObject = stream;
      await video.play();
      const decode = await loading;
      signal.throwIfAborted();
      started();
      return await readTwice(video, stream, decode, signal);
    } catch (error) {
      signal.throwIfAborted();
      throw error instanceof CameraError ? error : new CameraError('failed', error);
    } finally {
      signal.removeEventListener('abort', release);
      release();
    }
  }

  private load(): Promise<Decode> {
    this.decoder ??= import('./barcode-decoder')
      .then(({ loadDecoder }) => loadDecoder())
      .catch((error: unknown) => {
        this.decoder = undefined;
        throw new CameraError('decoder', error);
      });
    return this.decoder;
  }
}

/**
 * Accepts a barcode when it is read twice in a row, because a single picture can be misread. Pictures
 * without a barcode in between don't count.
 *
 * @returns Takes the text of each barcode that was read, and returns the accepted one or `null`.
 */
export function createRepeatCheck(): (text: string) => string | null {
  let previous: string | null = null;
  return (text) => {
    const { barcode } = parseBarcode(text);
    const isRepeated = barcode !== null && barcode === previous;
    previous = barcode ?? previous;
    return isRepeated ? barcode : null;
  };
}

async function openCamera(): Promise<MediaStream> {
  // It is missing without HTTPS, whatever its type says.
  const devices = navigator.mediaDevices as MediaDevices | undefined;
  if (!devices) {
    throw new CameraError('missing');
  }
  try {
    return await devices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'environment' },
        // Sharp enough to read a barcode from where the camera can focus.
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    });
  } catch (error) {
    const { name } = error as DOMException;
    throw new CameraError(PROBLEMS[name] ?? 'failed', error);
  }
}

/** Reads pictures until one has a barcode that {@link createRepeatCheck} accepts. */
async function readTwice(
  video: HTMLVideoElement,
  stream: MediaStream,
  decode: Decode,
  signal: AbortSignal,
): Promise<string> {
  const canvas = document.createElement('canvas');
  const accept = createRepeatCheck();
  let time: number | null = null;
  while (stream.active) {
    if (video.currentTime !== time) {
      time = video.currentTime;
      const picture = takePicture(video, canvas);
      const text = picture && (await decode(picture));
      signal.throwIfAborted();
      const barcode = text ? accept(text) : null;
      if (barcode !== null) {
        return barcode;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    signal.throwIfAborted();
  }
  throw new CameraError('busy');
}

/** Takes the part of the picture that the user sees, or `null` when there is none yet. */
function takePicture(video: HTMLVideoElement, canvas: HTMLCanvasElement): ImageData | null {
  const { videoWidth, videoHeight, clientWidth, clientHeight } = video;
  // As `object-fit: cover` does.
  const scale = Math.max(clientWidth / videoWidth, clientHeight / videoHeight);
  const width = Math.floor(Math.min(videoWidth, clientWidth / scale));
  const height = Math.floor(Math.min(videoHeight, clientHeight / scale));
  if (!(width > 0 && height > 0)) {
    return null;
  }
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return null;
  }
  const [left, top] = [(videoWidth - width) / 2, (videoHeight - height) / 2];
  context.drawImage(video, left, top, width, height, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}
