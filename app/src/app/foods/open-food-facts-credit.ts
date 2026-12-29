import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { ProductListDownload } from './product-list-download';

const SITE = 'https://world.openfoodfacts.org';

/** Stand for the links in the text. */
const LINKS = { source: '<source>', licence: '<licence>' } as const;

/**
 * Credits Open Food Facts, as its licence asks wherever its products are shown.
 */
@Component({
  selector: 'app-open-food-facts-credit',
  imports: [ProductListDownload, TranslocoDirective],
  templateUrl: './open-food-facts-credit.html',
  styleUrl: './open-food-facts-credit.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpenFoodFactsCredit {
  /** The barcode of the product that is shown, or `null` when it is about several. */
  readonly barcode = input<string | null>(null);
  /** Whether to offer the list of all products that we have from there. The licence asks for it. */
  readonly withList = input(false, { transform: booleanAttribute });

  protected readonly links = LINKS;
  /** Not translated. */
  protected readonly source = 'Open Food Facts';

  protected readonly address = computed(() => {
    const barcode = this.barcode();
    return barcode === null ? SITE : `${SITE}/product/${barcode}`;
  });

  /** Splits the text at its links, whose places differ by language. */
  protected split(text: string): string[] {
    return text.split(new RegExp(`(${LINKS.source}|${LINKS.licence})`));
  }
}
