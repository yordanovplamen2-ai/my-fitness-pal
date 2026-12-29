import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { provideI18n } from './i18n';

describe('provideI18n', () => {
  let texts: TranslocoService;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideI18n()] });
    texts = TestBed.inject(TranslocoService);
    await firstValueFrom(texts.load('en'));
  });

  it('should fill in each value', () => {
    expect(texts.translate('scan.known', { barcode: '123', name: 'Boza' })).toBe(
      'Barcode 123: Boza',
    );
    expect(texts.translate('scan.known', { barcode: '123' })).toBe('Barcode 123: ');
  });

  it.each(['{{ name }}', '{{barcode}}', '{{ app.name }}', '$& $1'])(
    'should show a food named %s as it is',
    (name) => {
      expect(texts.translate('scan.known', { barcode: '123', name })).toBe(`Barcode 123: ${name}`);
    },
  );

  it('should never call a saved meal a recipe', () => {
    expect(JSON.stringify(texts.getTranslation('en'))).not.toMatch(/recipe/i);
  });

  it('should still return lists', () => {
    expect(texts.translateObject('settings.deleteAccount.removed')).toContain(
      'Your goals, with all earlier ones, and which offer of new goals you dismissed',
    );
  });
});
