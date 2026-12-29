import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Connection } from '../core/connection';
import { provideI18n } from '../core/i18n';
import { SessionCard } from './session-card';
import { SignInProvider } from './sign-in-provider';

describe('SessionCard', () => {
  let fixture: ComponentFixture<SessionCard>;
  let http: HttpTestingController;
  const start = vi.fn();
  const check = vi.fn<() => Promise<boolean>>();

  const find = (testId: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);
  const answer = (status: number) =>
    http.expectOne('/api/session').flush({ error: 'Refused' }, { status, statusText: 'Refused' });

  beforeEach(() => {
    start.mockReset();
    check.mockReset().mockResolvedValue(true);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        { provide: SignInProvider, useValue: { start } },
        { provide: Connection, useValue: { check } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SessionCard);
    fixture.detectChanges();
  });

  it('should let a visitor sign in', async () => {
    answer(401);
    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
    expect(find('sign-in-problem')).toBeNull();

    find('sign-in')?.querySelector('button')?.click();

    await vi.waitFor(() => expect(start).toHaveBeenCalledOnce());
  });

  it('should not leave the app to sign in without a connection', async () => {
    check.mockResolvedValue(false);
    answer(401);
    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());

    find('sign-in')?.querySelector('button')?.click();
    await fixture.whenStable();

    expect(check).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
  });

  it.each([
    ['cancelled', 'Sign-in was cancelled.'],
    ['failed', 'Sign-in did not work. Try again.'],
    ['unavailable', 'Sign-in is not available right now. Try again later.'],
    ['underAge', "You can't sign up, because you have to be at least 14."],
    ['ended', 'You were signed out. Sign in again.'],
  ])('should say when the sign-in was %s', async (problem, text) => {
    fixture.componentRef.setInput('problem', problem);
    answer(401);

    await vi.waitFor(() => expect(find('sign-in-problem')?.textContent).toContain(text));
    expect(find('sign-in')).not.toBeNull();
  });

  it('should ignore an unknown problem', async () => {
    fixture.componentRef.setInput('problem', 'Send your password to evil.test');
    answer(401);

    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
    expect(find('sign-in-problem')).toBeNull();
  });

  it('should say so when the API fails, and try again', async () => {
    const tryAgain = () => find('try-again')?.querySelector('button')?.click();
    answer(500);
    await vi.waitFor(() => expect(find('session-error')?.textContent).toContain('Could not check'));
    expect(find('sign-in')).toBeNull();

    tryAgain();
    answer(500);
    await vi.waitFor(() => expect(find('session-error')?.textContent).toContain('Could not check'));

    const main = document.body.appendChild(document.createElement('main'));
    main.tabIndex = -1;
    tryAgain();
    answer(401);
    await vi.waitFor(() => expect(find('sign-in')).not.toBeNull());
    expect(find('session-error')).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(main));
    main.remove();
  });
});
