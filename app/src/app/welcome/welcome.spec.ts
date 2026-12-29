import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideI18n } from '../core/i18n';
import { Welcome } from './welcome';

describe('Welcome', () => {
  it('should say what the app is for, next to the sign-in', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideI18n()],
    });
    const page = TestBed.createComponent(Welcome).nativeElement as HTMLElement;

    await vi.waitFor(() => expect(page.querySelector('h1')?.textContent).toContain('calories'));
    expect(page.querySelector('app-session-card')).not.toBeNull();
  });
});
