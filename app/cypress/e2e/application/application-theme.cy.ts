import { ApplicationSteps } from '../../steps/application.steps';
import { WelcomeSteps } from '../../steps/welcome/welcome.steps';

describe('Application', () => {
  it('should follow the light and dark setting of the device', () => {
    // Given a device set to light
    ApplicationSteps.setDeviceColorScheme('light');
    // When I open the app
    WelcomeSteps.visit();
    // Then it is light with a blue header
    ApplicationSteps.getBody().should('have.css', 'background-color', 'rgb(248, 250, 252)');
    ApplicationSteps.getHeader().should('have.css', 'background-color', 'rgb(37, 99, 235)');
    // When the device switches to dark
    ApplicationSteps.setDeviceColorScheme('dark');
    // Then it is dark with a lighter blue header
    ApplicationSteps.getBody().should('have.css', 'background-color', 'rgb(9, 9, 11)');
    ApplicationSteps.getHeader().should('have.css', 'background-color', 'rgb(96, 165, 250)');
  });
});
