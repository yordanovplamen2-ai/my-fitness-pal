import { ApplicationSteps } from '../../steps/application.steps';
import { ConsentSteps } from '../../steps/consent/consent.steps';
import { PrivacySteps } from '../../steps/privacy/privacy.steps';
import { SessionSteps } from '../../steps/session/session.steps';
import { SettingsSteps } from '../../steps/settings/settings.steps';
import { TodaySteps } from '../../steps/today/today.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';
import { isDictionaryDownload } from '../../support/foreign-requests';

/** The addresses in the built files that the app does not send requests to. */
const KNOWN_HOSTS = [
  // In the text of an error of Angular.
  'angular.dev',
  // Where zxing-wasm would load its file from. `barcode-decoder.ts` gives it ours.
  'fastly.jsdelivr.net',
  // A link that the user can follow, like those below.
  'fdc.nal.usda.gov',
  // In a comment of Angular's service worker.
  'github.com',
  'neon.com',
  'opendatacommons.org',
  'policies.google.com',
  'world.openfoodfacts.org',
  'www.cloudflare.com',
  // The names of SVG and XHTML.
  'www.w3.org',
];

// `support/e2e.ts` watches the requests of every test. This one opens the main pages.
describe('No trackers', () => {
  it('should send no request to another host from the main pages', () => {
    // When I open the pages that need no account
    PrivacySteps.visit();
    PrivacySteps.getTitle().should('be.visible');
    WelcomeSteps.visit();
    // And I sign in and agree
    SessionSteps.startSignIn();
    SessionSteps.signInAtGoogle(SessionSteps.createEmail());
    ConsentSteps.agree();
    // And I open the main pages
    for (const page of ['/progress', '/goals', '/my-foods', '/log', '/describe', '/scan']) {
      ApplicationSteps.visitPage(page);
    }
    SettingsSteps.open();
    SettingsSteps.getTitle().should('be.visible');
    ApplicationSteps.followInBottomBar('today');
    TodaySteps.getTitle().should('be.visible');
    // Then no request went to another host, which is checked after every test
  });

  it('should have no address of another host in the built files, apart from the known ones', () => {
    ApplicationSteps.findHostsInBuiltFiles().should('deep.eq', KNOWN_HOSTS);
  });

  it('should overlook only the spelling dictionary of the browser', () => {
    const dictionary = '/edgedl/chrome/dict/en-us-10-1.bdic';
    const overlooked = [
      `GET https://redirector.gvt1.com${dictionary}`,
      `GET https://rr2---sn-oxufvgmcb-nv4z.gvt1.com${dictionary}?cms_redirect=yes`,
    ];
    const noted = [
      `POST https://redirector.gvt1.com${dictionary}`,
      `GET https://redirector.gvt1.com${dictionary}/pixel`,
      'GET https://redirector.gvt1.com/edgedl/chrome/dict/pixel.gif',
      `GET https://redirector.gvt1.com/pixel.gif?from=${dictionary}`,
      `GET https://gvt1.com.tracker.test${dictionary}`,
      `GET https://tracker.test/redirector.gvt1.com${dictionary}`,
    ];

    expect([...overlooked, ...noted].filter(isDictionaryDownload)).to.deep.eq(overlooked);
  });
});
