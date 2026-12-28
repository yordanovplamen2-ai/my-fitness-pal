import { definePreset, palette } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import type { ThemeType } from 'primeng/config';

const BluePreset = definePreset(Aura, {
  semantic: {
    primary: palette('{blue}'),
    colorScheme: {
      light: {
        // Aura uses shade 500, whose contrast with white is below WCAG AA.
        primary: {
          color: '{primary.600}',
          hoverColor: '{primary.700}',
          activeColor: '{primary.800}',
        },
      },
    },
  },
});

/** Blue as the main colour, light or dark by the device setting. */
export const theme: ThemeType = {
  preset: BluePreset,
  options: { darkModeSelector: 'system' },
};
