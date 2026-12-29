import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { AppUpdates } from '../core/app-updates';
import { Connection } from '../core/connection';
import { provideI18n } from '../core/i18n';
import { Notices } from './notices';

describe('Notices', () => {
  const offline = signal(false);
  const broken = signal(false);
  const offered = signal(false);
  const updates = { broken, offered, refresh: vi.fn(), decline: vi.fn() };
  let fixture: ComponentFixture<Notices>;

  const shown = () =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('.notice')].map((notice) =>
      notice.getAttribute('data-testid'),
    );
  const click = (testId: string) =>
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>(`[data-testid="${testId}"]`)
      ?.click();

  beforeEach(async () => {
    [offline, broken, offered].forEach((state) => state.set(false));
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideI18n(),
        { provide: AppUpdates, useValue: updates },
        { provide: Connection, useValue: { offline } },
      ],
    });
    fixture = TestBed.createComponent(Notices);
    await vi.waitFor(() =>
      expect((fixture.nativeElement as HTMLElement).querySelector('[role="status"]')).toBeTruthy(),
    );
  });

  it('should show nothing when all is well, and only the most important notice', async () => {
    expect(shown()).toEqual([]);

    offered.set(true);
    await fixture.whenStable();
    expect(shown()).toEqual(['new-version']);

    broken.set(true);
    await fixture.whenStable();
    expect(shown()).toEqual(['part-missing']);

    offline.set(true);
    await fixture.whenStable();
    expect(shown()).toEqual(['offline']);
  });

  it('should refresh or not, as the user chooses, and warn about unsaved input', async () => {
    offered.set(true);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('not saved');
    expect(updates.refresh).not.toHaveBeenCalled();

    click('later');
    expect(updates.decline).toHaveBeenCalledOnce();
    expect(updates.refresh).not.toHaveBeenCalled();

    click('refresh');
    expect(updates.refresh).toHaveBeenCalledOnce();
  });
});
