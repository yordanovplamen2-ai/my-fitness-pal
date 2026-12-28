import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { provideI18n } from './core/i18n';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let http: HttpTestingController;

  const find = (testId: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        provideRouter([]),
      ],
    });
    await TestBed.compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    http.expectOne('/api/session').flush({ email: 'ana@example.com', consented: true });
    await vi.waitFor(() => expect(find('sign-out')).not.toBeNull());
    find('sign-out')?.querySelector('button')?.click();
  });

  it('should sign out', async () => {
    http.expectOne({ method: 'DELETE', url: '/api/session' }).flush(null);

    await vi.waitFor(() => expect(find('sign-out')).toBeNull());
    expect(find('sign-out-error')).toBeNull();
  });

  it('should stay signed in and say so when signing out fails', async () => {
    http
      .expectOne({ method: 'DELETE', url: '/api/session' })
      .flush(null, { status: 500, statusText: 'Server Error' });

    await vi.waitFor(() => expect(find('sign-out-error')).not.toBeNull());
    expect(find('sign-out')).not.toBeNull();
  });
});
