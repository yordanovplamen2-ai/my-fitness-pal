import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideI18n } from '../core/i18n';
import { Welcome } from './welcome';

describe('Welcome', () => {
  let fixture: ComponentFixture<Welcome>;
  let http: HttpTestingController;

  const find = (testId: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideI18n()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Welcome);
    fixture.detectChanges();
    http.expectOne('/api/session');
  });

  afterEach(() => http.verify());

  it('should show the text from the API', async () => {
    http.expectOne('/api/welcome').flush({ text: 'Good morning' });

    await vi.waitFor(() => expect(find('welcome-text')?.textContent).toBe('Good morning'));
    expect(find('welcome-error')).toBeNull();
  });

  it('should say so when the API fails', async () => {
    http.expectOne('/api/welcome').flush(null, { status: 500, statusText: 'Server Error' });

    await vi.waitFor(() =>
      expect(find('welcome-error')?.textContent).toContain('Could not load this page.'),
    );
    expect(find('welcome-text')).toBeNull();
  });
});
