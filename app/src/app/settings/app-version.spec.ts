import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AppUpdates } from '../core/app-updates';
import { provideI18n } from '../core/i18n';
import { type Build, RUNNING_BUILD } from '../core/running-build';
import { AppVersion } from './app-version';

describe('AppVersion', () => {
  async function show(build: Build, ready: boolean): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideI18n(),
        { provide: RUNNING_BUILD, useValue: build },
        { provide: AppUpdates, useValue: { ready: signal(ready) } },
      ],
    });
    const fixture = TestBed.createComponent(AppVersion);
    const element = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => expect(element.querySelector('h2')).not.toBeNull());
    return element;
  }

  it('should show the version, date and commit of the running app', async () => {
    const element = await show(
      { version: 'v1.2.0', commit: '28197a2ada0204668ba0', builtAt: '2026-12-24T12:00:00Z' },
      false,
    );

    expect(element.querySelector('[data-testid="version"]')?.textContent).toBe(
      'v1.2.0 · 24 December 2026 · 28197a2',
    );
    expect(element.querySelector('[data-testid="version-refresh"]')).toBeNull();
  });

  it('should offer another version, and leave out what a local build does not have', async () => {
    const element = await show({ version: 'local', commit: null, builtAt: null }, true);

    expect(element.querySelector('[data-testid="version"]')?.textContent).toBe('local');
    expect(element.querySelector('[data-testid="version-refresh"]')).not.toBeNull();
  });
});
