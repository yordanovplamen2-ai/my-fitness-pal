import { definePreset, palette } from '@primeuix/themes';
import base from '@primeuix/themes/aura/base';
import button from '@primeuix/themes/aura/button';
import card from '@primeuix/themes/aura/card';
import checkbox from '@primeuix/themes/aura/checkbox';
import dialog from '@primeuix/themes/aura/dialog';
import drawer from '@primeuix/themes/aura/drawer';
import inputnumber from '@primeuix/themes/aura/inputnumber';
import inputtext from '@primeuix/themes/aura/inputtext';
import menu from '@primeuix/themes/aura/menu';
import message from '@primeuix/themes/aura/message';
import progressbar from '@primeuix/themes/aura/progressbar';
import radiobutton from '@primeuix/themes/aura/radiobutton';
import ripple from '@primeuix/themes/aura/ripple';
import skeleton from '@primeuix/themes/aura/skeleton';
import toggleswitch from '@primeuix/themes/aura/toggleswitch';
import type { ThemeType } from 'primeng/config';

/**
 * Aura with only the components that the app uses, because all of them add 75 kB to the first load.
 */
const Aura = {
  ...base,
  components: {
    button,
    card,
    checkbox,
    dialog,
    drawer,
    inputnumber,
    inputtext,
    menu,
    message,
    progressbar,
    radiobutton,
    ripple,
    skeleton,
    toggleswitch,
  },
};

const BluePreset = definePreset(Aura, {
  components: {
    message: {
      // Aura uses shade 600, whose contrast with its background is below WCAG AA.
      colorScheme: { light: { warn: { color: '{yellow.800}' } } },
    },
  },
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
