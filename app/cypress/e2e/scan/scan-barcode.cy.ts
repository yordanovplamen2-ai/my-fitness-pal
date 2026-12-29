import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { MyFoodsSteps } from '../../steps/foods/my-foods.steps';
import { ScanSteps } from '../../steps/scan/scan.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

/** Barcodes of the other types, with what is stored for them. */
const OTHER_TYPES = [
  {
    type: 'EAN-8',
    stored: '96385074',
    bars: '1010001011010111101111010110111010101001110111001010001001011100101',
  },
  {
    type: 'EAN-8 of a shop',
    stored: '0000001234572',
    bars: '1010001101001100100100110111101010101011100100111010001001101100101',
  },
  { type: 'UPC-A', stored: '0036000291452', bars: ScanSteps.drawEan13('0036000291452') },
  {
    type: 'UPC-E',
    stored: '0042100005264',
    bars: '101001110100100110111001001101101011110011001010101',
  },
];

describe('Scan a barcode', () => {
  it('should add an unknown product, which others then find', { viewportWidth: 360 }, () => {
    const barcode = ScanSteps.createBarcode();
    const email = SessionSteps.createEmail();
    // Given the camera sees a product that nobody has added
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(email);
    ConsentSteps.agree();
    TodaySteps.getTitle().should('be.visible');
    ScanSteps.showToCamera(ScanSteps.drawEan13(barcode));
    // When I scan it
    ScanSteps.open();
    // Then I can add it with its barcode, for everyone
    ScanSteps.getStatus().should('contain.text', `Barcode ${barcode} is not known yet`);
    ScanSteps.getFormBarcode().should('have.text', `Barcode: ${barcode}`);
    MyFoodsSteps.getShared().should('be.checked');
    ApplicationSteps.expectNoSidewaysScrolling();
    MyFoodsSteps.enter('name', `Scanned ${barcode}`);
    MyFoodsSteps.enterNutrients('80', '2', '12', '2.5');
    MyFoodsSteps.save();
    // And log it
    EntryDialogSteps.chooseMeal('lunch');
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', `Added to Lunch: Scanned ${barcode}`);
    cy.get('@camera').should('have.been.calledOnce');
    // When another user may not use the camera
    SessionSteps.signOut();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(`other-${email}`);
    ConsentSteps.agree();
    TodaySteps.getTitle().should('be.visible');
    ScanSteps.refuseCamera();
    ScanSteps.open();
    // Then they are told why, and can type the barcode
    ScanSteps.getCameraProblem().should('contain.text', 'may not use the camera');
    ApplicationSteps.expectNoSidewaysScrolling();
    ScanSteps.type(barcode.slice(0, -1) + ((Number(barcode.at(-1)) + 1) % 10));
    ScanSteps.getTypedProblem().should('contain.text', 'Check the digits');
    ScanSteps.type(barcode);
    ScanSteps.getStatus().should('have.text', `Barcode ${barcode}: Scanned ${barcode}`);
    EntryDialogSteps.getCalories().should('contain.text', '80 kcal');
    EntryDialogSteps.chooseMeal('dinner');
    EntryDialogSteps.submit();
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('dinner').should('contain.text', '80 kcal');
  });

  it('should find a product at Open Food Facts', { viewportWidth: 360 }, () => {
    const [known, halfKnown] = [ScanSteps.createBarcode('381'), ScanSteps.createBarcode('382')];
    // Given a product that only Open Food Facts has
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    TodaySteps.getTitle().should('be.visible');
    ScanSteps.showToCamera(ScanSteps.drawEan13(known));
    // When I scan it
    ScanSteps.open();
    // Then I can log it right away, and see where it comes from
    ScanSteps.getStatus().should('have.text', `Barcode ${known}: Looked up ${known}`);
    EntryDialogSteps.getCalories().should('contain.text', '80 kcal');
    ScanSteps.getProductCredit().should('contain.text', 'Open Food Facts');
    ApplicationSteps.expectNoSidewaysScrolling();
    EntryDialogSteps.chooseMeal('lunch');
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', `Added to Lunch: Looked up ${known}`);
    // When it has a product without calories and fat
    ScanSteps.type(halfKnown);
    // Then the form starts with what it knows
    ScanSteps.getStatus().should('contain.text', `Open Food Facts knows barcode ${halfKnown}`);
    ScanSteps.getProductCredit().should('be.visible');
    MyFoodsSteps.getField('name').should('have.value', `Half known ${halfKnown}`);
    MyFoodsSteps.getField('protein').should('have.value', '2');
    MyFoodsSteps.getField('calories').should('have.value', '');
    ApplicationSteps.expectNoSidewaysScrolling();
    MyFoodsSteps.enterNutrients('80', '2', '12', '2.5');
    MyFoodsSteps.save();
    EntryDialogSteps.getCalories().should('contain.text', '80 kcal');
  });

  it('should read all types of barcodes', () => {
    WelcomeSteps.visit();
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    TodaySteps.getTitle().should('be.visible');
    for (const { type, stored, bars } of OTHER_TYPES) {
      cy.log(type);
      // Brings back the browser's own camera.
      cy.reload();
      TodaySteps.getTitle().should('be.visible');
      ScanSteps.showToCamera(bars);
      ScanSteps.open();
      ScanSteps.getFormBarcode().should('have.text', `Barcode: ${stored}`);
      ApplicationSteps.followInBottomBar('today');
    }
  });

  it('should be allowed to use the camera', () => {
    cy.request('/').its('headers').should('include', { 'permissions-policy': 'camera=(self)' });
  });
});
