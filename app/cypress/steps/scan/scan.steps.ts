import { ApplicationSteps } from '../application.steps';

/** The bars of the digits on the left with odd parity. The others are mirrored or inverted. */
const LEFT = [
  '0001101',
  '0011001',
  '0010011',
  '0111101',
  '0100011',
  '0110001',
  '0101111',
  '0111011',
  '0110111',
  '0001011',
];
/** Which digits on the left have even parity, which says the first digit. */
const EVEN = [
  '000000',
  '001011',
  '001101',
  '001110',
  '010011',
  '011001',
  '011100',
  '010101',
  '010110',
  '011010',
];

export class ScanSteps {
  /**
   * Creates an EAN-13 that no earlier run used, because the database stays between runs.
   *
   * @param prefix - Its first digits, which tell the fake Open Food Facts what to answer. It does
   *   not have the ones with 380.
   */
  static createBarcode(prefix = '380'): string {
    const digits = `${prefix}${Cypress._.random(1e8, 1e9 - 1)}`;
    const sum = [...digits].reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 3 : 1), 0);
    return `${digits}${(10 - (sum % 10)) % 10}`;
  }

  /**
   * Replaces the camera with a picture of a barcode. The app's own decoder reads it.
   *
   * @param bars - Its narrowest parts from left to right: 1 for a bar and 0 for a space.
   */
  static showToCamera(bars: string) {
    cy.window().then((window) => {
      cy.stub(window.navigator.mediaDevices, 'getUserMedia')
        .as('camera')
        .callsFake(() => {
          const canvas = window.document.createElement('canvas');
          canvas.width = 1280;
          canvas.height = 720;
          // The video gets a picture only when something is drawn.
          const timer = window.setInterval(() => drawBarcode(canvas, bars), 50);
          const stream = canvas.captureStream();
          const [track] = stream.getTracks();
          const stop = track.stop.bind(track);
          track.stop = () => {
            window.clearInterval(timer);
            stop();
          };
          return Promise.resolve(stream);
        });
    });
  }

  /**
   * Finds the bars of an EAN-13.
   *
   * @param barcode - Its digits.
   * @returns The bars, for {@link showToCamera}.
   */
  static drawEan13(barcode: string): string {
    const [first, ...digits] = [...barcode].map(Number);
    const left = digits
      .slice(0, 6)
      .map((digit, i) => (EVEN[first][i] === '1' ? reverse(invert(LEFT[digit])) : LEFT[digit]));
    const right = digits.slice(6).map((digit) => invert(LEFT[digit]));
    return `101${left.join('')}01010${right.join('')}101`;
  }

  static refuseCamera() {
    cy.window().then((window) => {
      cy.stub(window.navigator.mediaDevices, 'getUserMedia').rejects(
        new window.DOMException('No', 'NotAllowedError'),
      );
    });
  }

  static open() {
    ApplicationSteps.getBottomBar().find('[data-testid="log-open"]').click();
    cy.get('[data-testid="scan-barcode"]').click();
  }

  static getCameraProblem() {
    return cy.get('[data-testid="camera-problem"]');
  }

  static type(barcode: string) {
    cy.get('[data-testid="typed-barcode"]').clear();
    cy.get('[data-testid="typed-barcode"]').type(barcode);
    cy.get('[data-testid="find-barcode"] button').click();
  }

  static getTypedProblem() {
    return cy.get('[data-testid="typed-problem"]');
  }

  static getStatus() {
    return cy.get('[data-testid="scan-status"]');
  }

  static getProductCredit() {
    return cy.get(
      'app-entry-dialog [data-testid="open-food-facts"], app-food-form [data-testid="open-food-facts"]',
    );
  }

  static getFormBarcode() {
    return cy.get('[data-testid="food-barcode"]');
  }
}

function invert(bars: string): string {
  return [...bars].map((bar) => (bar === '1' ? '0' : '1')).join('');
}

function reverse(bars: string): string {
  return [...bars].reverse().join('');
}

function drawBarcode(canvas: HTMLCanvasElement, bars: string) {
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'black';
  const width = 6;
  const start = (canvas.width - bars.length * width) / 2;
  [...bars].forEach((bar, i) => {
    if (bar === '1') {
      context.fillRect(start + i * width, 200, width, 320);
    }
  });
}
