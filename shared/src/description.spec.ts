import { describe, expect, it } from 'vitest';
import {
  isDescriptionLanguage,
  isSameName,
  listPossibleNames,
  parseDescription,
  readName,
} from './index';

const KNOWN = [
  'Macaroni and cheese',
  'mac and cheese',
  'Half and half',
  'Burrito with beans and beef',
  'Pizza, meat and vegetables',
  '7 Up',
  'Egg',
  'Croissant',
];

const isNameOf = (text: string, name: string) => isSameName(readName(text), readName(name));
const isKnown = (name: string) => KNOWN.some((known) => isNameOf(name, known));

/** Writes parts as `amount unit | name`. Servings have no unit, and "?" is an unclear amount. */
function read(text: string): string[] {
  return parseDescription(text, 'en', isKnown).map(({ name, amount }) => {
    const count = amount?.amount === null ? '?' : Number(amount?.amount.toFixed(3));
    return amount ? `${count}${amount.unit ? ` ${amount.unit}` : ''} | ${name}` : `| ${name}`;
  });
}

describe('parseDescription', () => {
  it.each([
    // Separators
    ['200g chicken breast and two eggs', ['200 g | chicken breast', '2 | eggs']],
    ['rice, beans\ntoast with butter', ['| rice', '| beans', '| toast', '| butter']],
    ['eggs; toast & jam', ['| eggs', '| toast', '| jam']],
    ['  Eggs ,, and  Toast. ', ['| Eggs', '| Toast']],
    ['two eggs,\r\n\r\n- 1 apple', ['2 | eggs', '1 | apple']],
    ['chicken without skin, sandwich', ['| chicken without skin', '| sandwich']],
    ['and', []],
    ['', []],
    [' ,\n, !? ', []],
    // Known names
    ['mac and cheese', ['| mac and cheese']],
    ['200g Mac & Cheese and an egg', ['200 g | Mac and Cheese', '1 | egg']],
    ['macaroni and cheese 200 g', ['200 g | macaroni and cheese']],
    ['half and half', ['| half and half']],
    ['2 tbsp half and half', ['2 tbsp | half and half']],
    ['two burritos with beans and beef and rice', ['2 | burritos with beans and beef', '| rice']],
    ['pizza, meat and vegetables, egg', ['| pizza, meat and vegetables', '| egg']],
    ['mac\nand cheese', ['| mac', '| cheese']],
    ['rice and cheese', ['| rice', '| cheese']],
    ['rice and cheese, mac and cheese', ['| rice', '| cheese', '| mac and cheese']],
    // Numbers in names
    ['7 days croissant and seven up', ['| 7 days croissant', '| seven up']],
    ['7 up', ['| 7 up']],
    ['two 7 up', ['2 | 7 up']],
    ['7up and 2 eggs', ['| 7up', '2 | eggs']],
    ['2% milk', ['| 2% milk']],
    ['200 ml 2 % milk', ['200 ml | 2 % milk']],
    ['milk 2%', ['| milk 2']],
    ['vitamin b12', ['| vitamin b12']],
    ['omega-3', ['| omega-3']],
    ["M&M's", ["| M&M's"]],
    ['2 croissants', ['2 | croissants']],
    // Digits
    ['200 g rice', ['200 g | rice']],
    ['1.5 kg potatoes', ['1500 g | potatoes']],
    ['1,5 kg potatoes, 2 eggs', ['1500 g | potatoes', '2 | eggs']],
    ['0,125 kg rice', ['125 g | rice']],
    ['1,500 g rice', ['? g | rice']],
    ['1.500 g rice', ['? g | rice']],
    ['1,000,000 eggs', ['? | eggs']],
    ['2-3 eggs', ['? | eggs']],
    ['0 eggs', ['0 | eggs']],
    ['99999999999999999999 eggs', ['1000000 | eggs']],
    [`${'9'.repeat(400)} kg rice`, ['1000000 g | rice']],
    ['2x eggs', ['2 | eggs']],
    ['2 x 100 g yoghurt', ['200 g | yoghurt']],
    ['.5 kg rice', ['500 g | rice']],
    ['rice .5 cup', ['0.5 cup | rice']],
    ['2 500 g rice', ['? g | rice']],
    ['1 500 eggs', ['? | eggs']],
    ['2 x 500 g rice', ['1000 g | rice']],
    // Fractions
    ['a cup and a half of rice', ['1.5 cup | rice']],
    ['cup and a half of rice and an egg', ['1.5 cup | rice', '1 | egg']],
    ['two slices and a half of bread', ['2.5 slice | bread']],
    ['one egg and a half', ['1.5 | egg']],
    ['1 kg rice and a half, egg', ['1500 g | rice', '| egg']],
    ['an egg and a half avocado', ['1 | egg', '0.5 | avocado']],
    ['half a cup of rice', ['0.5 cup | rice']],
    ['1/2 cup rice', ['0.5 cup | rice']],
    ['½ cup rice', ['0.5 cup | rice']],
    ['1½ cups rice', ['1.5 cup | rice']],
    ['1 1/2 cups rice', ['1.5 cup | rice']],
    ['1 ½ cups of rice', ['1.5 cup | rice']],
    ['one and a half cups of rice', ['1.5 cup | rice']],
    ['two and a half bananas and an egg', ['2.5 | bananas', '1 | egg']],
    ['three quarters of a cup of rice', ['0.75 cup | rice']],
    ['a third of a cucumber', ['0.333 | cucumber']],
    ['half an avocado', ['0.5 | avocado']],
    ['half of the pizza', ['0.5 | pizza']],
    ['an egg and half a banana', ['1 | egg', '0.5 | banana']],
    ['1/0 eggs', ['? | eggs']],
    // Words
    ['a banana', ['1 | banana']],
    ['an apple', ['1 | apple']],
    ['A Dozen Eggs', ['12 | Eggs']],
    ['half a dozen eggs', ['6 | eggs']],
    ['2 dozen eggs', ['24 | eggs']],
    ['a couple of eggs', ['2 | eggs']],
    ['twenty five grams of butter', ['25 g | butter']],
    ['twenty-five grams of butter', ['25 g | butter']],
    ['two hundred grams of rice', ['200 g | rice']],
    ['a hundred and fifty grams of rice', ['150 g | rice']],
    ['one thousand two hundred g rice', ['1200 g | rice']],
    ['some rice and the eggs', ['| rice', '| eggs']],
    ['about 200 g of the rice', ['200 g | rice']],
    ['a 200g steak', ['200 g | steak']],
    // Units
    ['3 kilos of rice', ['3000 g | rice']],
    ['250ml milk', ['250 ml | milk']],
    ['0.5 l of milk', ['500 ml | milk']],
    ['2 tbsp. olive oil', ['2 tbsp | olive oil']],
    ['three tablespoons of olive oil', ['3 tbsp | olive oil']],
    ['a teaspoon of honey', ['1 tsp | honey']],
    ['2 servings of rice', ['2 | rice']],
    ['two slices of bread', ['2 slice | bread']],
    ['2 large slices of bread', ['2 large slice | bread']],
    ['3 large eggs', ['3 large | eggs']],
    ['a glass of milk', ['1 glass | milk']],
    ['slice of bread', ['1 slice | bread']],
    ['cup of coffee', ['1 cup | coffee']],
    ['2 slices', ['2 | slices']],
    ['330 ml can of cola', ['330 ml | cola']],
    ['2 x 330 ml cans of cola', ['660 ml | cola']],
    ['a 500 ml bottle of beer', ['500 ml | beer']],
    ['can of cola 330 ml', ['330 ml | cola']],
    ['a pack of crisps', ['1 packet | crisps']],
    ['a six pack of beer', ['? | beer']],
    ['6-pack of beer', ['? | beer']],
    ['200 g', ['200 g | ']],
    // After the name
    ['chicken 200g', ['200 g | chicken']],
    ['chicken breast (200 g)', ['200 g | chicken breast']],
    ['chicken breast - 200 grams.', ['200 g | chicken breast']],
    ['milk half a cup', ['0.5 cup | milk']],
    ['bread two slices', ['2 slice | bread']],
    ['eggs x2', ['2 | eggs']],
    ['eggs: 3', ['3 | eggs']],
    ['1 yoghurt 150 g', ['150 g | yoghurt']],
    ['2 yoghurts 150 g', ['? g | yoghurts']],
    ['1 pound cake', ['1 | pound cake']],
    ['four cheese pizza', ['| four cheese pizza']],
    ['12" pizza', ['| 12" pizza']],
    ['coke zero 330ml', ['330 ml | coke zero']],
    ['1 c milk and vitamin c', ['1 cup | milk', '| vitamin c']],
    ['tuna, a can', ['1 can | tuna']],
    ['rice, an egg', ['| rice', '1 | egg']],
    ['one large and one small egg', ['1 large | ', '1 small | egg']],
    ['rice, cooked, 200 g', ['200 g | rice, cooked']],
    ['200 g chicken, grilled, and rice', ['200 g | chicken, grilled', '| rice']],
    // Several numbers
    ['a couple of slices of bread', ['2 slice | bread']],
    ['a couple slices of bread', ['2 slice | bread']],
    ['a dozen and a half eggs', ['18 | eggs']],
    ['one and a half dozen eggs', ['18 | eggs']],
    ['three and three quarter cups of rice', ['3.75 cup | rice']],
    ['1 & 1/2 cups rice', ['1.5 cup | rice']],
    ['beef 2 x 100 g', ['200 g | beef']],
    ['cola 2 x 330 ml', ['660 ml | cola']],
    ['cola 330 ml x2', ['660 ml | cola']],
    ['100 g yoghurt x2', ['200 g | yoghurt']],
    ['two fifty grams of rice', ['? g | rice']],
    ['2 or 3 eggs', ['? | eggs']],
    ['two to three eggs', ['? | eggs']],
    ['100 to 150 g rice', ['? g | rice']],
    ['1 cup (200g) rice', ['200 g | rice']],
    ['12 g (1 tbsp) oil', ['12 g | oil']],
    ['2 slices (80 g) of bread', ['? g | bread']],
    ['200 g rice and a half', ['? g | rice']],
    ['1\u20442 cup rice', ['0.5 cup | rice']],
    // Names that look like amounts
    ['half-fat milk', ['| half-fat milk']],
    ['200 ml half fat milk', ['200 ml | half fat milk']],
    ['3-egg omelette', ['| 3-egg omelette']],
    ['a big mac', ['1 | big mac']],
    // More ways to say it
    ['rice, 200 g', ['200 g | rice']],
    ['chicken, 200 g and rice, 150 g', ['200 g | chicken', '150 g | rice']],
    ['toast, 2 slices, egg', ['2 slice | toast', '| egg']],
    ['rice, 200 g, egg', ['200 g | rice', '| egg']],
    ['mac and cheese, 200 g', ['200 g | mac and cheese']],
    ['200 g rice, 2 slices', ['200 g | rice', '2 | slices']],
    ['330ml can coke', ['330 ml | coke']],
    ['cola 330 ml can', ['330 ml | cola']],
    ['175ml glass red wine', ['175 ml | red wine']],
    ['1. egg\n2. banana', ['| egg', '| banana']],
    ['1) 2 eggs\n2) toast', ['2 | eggs', '| toast']],
    ['I had two eggs. A banana.', ['2 | eggs', '1 | banana']],
    ['2 eggs plus toast', ['2 | eggs', '| toast']],
    ['16 oz steak', ['453.6 g | steak']],
    ['a pint of beer', ['1 pint | beer']],
    ['33 cl beer', ['330 ml | beer']],
    // Words that every object in JavaScript has
    ['constructor and 2 toString', ['| constructor', '2 | toString']],
  ])('should read %j', (text, parts) => {
    expect(read(text)).toEqual(parts);
  });

  it('should keep the text of each part as it was typed', () => {
    const texts = parseDescription('200g  Chicken breast and TWO eggs.', 'en').map(
      ({ text }) => text,
    );

    expect(texts).toEqual(['200g  Chicken breast', 'TWO eggs.']);
  });

  it('should keep all words of a name with an amount after it', () => {
    expect(parseDescription('mac and cheese, 200 g', 'en', isKnown)[0].text).toBe(
      'mac and cheese, 200 g',
    );
  });

  it('should lose no word, whatever is typed', () => {
    const words =
      'the i had a an and with or to . , ( ) - & x 2 100 .5 1/2 ½ g ml can slice of half';
    const all = [...words.split(' '), 'dozen', 'couple', 'large', 'egg', 'pack', 'two', '\n', '%'];
    let seed = 1;
    const pick = () => all[(seed = (seed * 48271) % 2147483647) % all.length];
    for (let round = 0; round < 3000; round++) {
      const text = Array.from({ length: 8 }, pick).join(round % 2 ? ' ' : '');
      const parts = parseDescription(text, 'en', (name) => name.length % 3 === 0);
      const typed = parts.map((part) => part.text).join(' ');
      expect(parts.every(({ amount }) => !Number.isNaN(amount?.amount ?? 0))).toBe(true);
      for (const word of ['egg', 'slice', 'half', 'can']) {
        const count = (inText: string) => inText.split(word).length;
        expect(count(typed), JSON.stringify(text)).toBe(count(text));
      }
      listPossibleNames(text, 'en');
    }
  });

  it('should read very long texts quickly', () => {
    const start = Date.now();

    for (const text of ['a,', 'a ', '1 ', '1/', 'half ', 'and ', 'x2', '1.', '&', 'one-']) {
      const long = text.repeat(Math.ceil(500 / text.length));
      listPossibleNames(long, 'en');
      parseDescription(long, 'en');
    }

    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe('listPossibleNames', () => {
  it.each([
    ['chicken breast', []],
    ['200g mac and cheese', ['200g mac and cheese', 'mac and cheese', '200g mac', 'mac']],
    ['3 bean salad', ['3 bean salad', 'bean salad']],
    ['rice\neggs', []],
  ])('should be right for %j', (text, names) => {
    expect(listPossibleNames(text, 'en').sort()).toEqual([...names].sort());
  });

  it('should be limited', () => {
    expect(listPossibleNames('ab,cd,ef,gh,'.repeat(41), 'en').length).toBeLessThanOrEqual(200);
  });
});

describe('isSameName', () => {
  it.each([
    ['mac and cheese', 'Mac & cheese', true],
    ['Egg', 'eggs', true],
    ['mac', 'Mac and cheese', false],
    ['chicken and rice', 'Chicken and rice soup', false],
    ['cheese and mac', 'Mac and cheese', false],
    ['!', 'Egg', false],
    ['and', 'and', false],
    ['rice and milk', 'Rice milk', false],
    ['rice milk', 'Rice and milk', false],
    ['cream, cheese', 'Cream cheese', false],
    ['ham, cheese', 'Ham and cheese', false],
    ['ham with cheese', 'Ham and cheese', false],
    ['bread white', 'Bread, white', true],
  ])('should tell for "%s" and "%s": %s', (text, name, expected) => {
    expect(isNameOf(text, name)).toBe(expected);
  });
});

describe('isDescriptionLanguage', () => {
  it.each([
    ['en', true],
    ['xx', false],
    ['constructor', false],
    [null, false],
  ])('should tell for %j: %s', (value, expected) => {
    expect(isDescriptionLanguage(value)).toBe(expected);
  });
});
