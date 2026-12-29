import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { EntryDialogSteps } from '../../steps/diary/entry-dialog.steps';
import { UndoNoticeSteps } from '../../steps/diary/undo-notice.steps';
import { MyFoodsSteps } from '../../steps/foods/my-foods.steps';
import { ScanSteps } from '../../steps/scan/scan.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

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
    ScanSteps.showToCamera(barcode);
    // When I scan it
    ScanSteps.open();
    // Then I can add it with its barcode, for everyone
    ScanSteps.getStatus().should('contain.text', `Barcode ${barcode} is not known yet`);
    ScanSteps.getFormBarcode().should('have.text', `Barcode: ${barcode}`);
    MyFoodsSteps.getShared().should('be.checked');
    ApplicationSteps.expectNoSidewaysScrolling();
    MyFoodsSteps.enter('name', `Lyutenitsa ${barcode}`);
    MyFoodsSteps.enterNutrients('80', '2', '12', '2.5');
    MyFoodsSteps.save();
    // And log it
    EntryDialogSteps.chooseMeal('lunch');
    EntryDialogSteps.submit();
    UndoNoticeSteps.getNotice().should('contain.text', `Added to Lunch: Lyutenitsa ${barcode}`);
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
    ScanSteps.getStatus().should('have.text', `Barcode ${barcode}: Lyutenitsa ${barcode}`);
    EntryDialogSteps.getCalories().should('contain.text', '80 kcal');
    EntryDialogSteps.chooseMeal('dinner');
    EntryDialogSteps.submit();
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getCard('dinner').should('contain.text', '80 kcal');
  });

  it('should be allowed to use the camera', () => {
    cy.request('/').its('headers').should('include', { 'permissions-policy': 'camera=(self)' });
  });
});
