import { describe, expect, it } from 'vitest';
import { unmixLetters } from './bulgarian-words';
import { isSameName, listPossibleNames, parseDescription, readName } from './index';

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

const KNOWN_IN_BULGARIAN = [
  'Баница със сирене',
  'Баница със спанак и сирене',
  'Макарони със сирене',
  'Пица с месо и зеленчуци',
  'Яйце, варено',
  'със семена',
];

const isNameOf = (text: string, name: string) => isSameName(readName(text), readName(name));
const isKnown = (name: string) =>
  [...KNOWN, ...KNOWN_IN_BULGARIAN].some((known) => isNameOf(name, known));

/** Writes parts as `amount unit | name`. Servings have no unit, and "?" is an unclear amount. */
function read(text: string): string[] {
  return parseDescription(text, isKnown).map(({ name, amount }) => {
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

  it.each([
    // Separators
    ['200 грама пилешки гърди и две яйца', ['200 g | пилешки гърди', '2 | яйца']],
    ['хляб, лютеница\nбанан плюс ябълка', ['| хляб', '| лютеница', '| банан', '| ябълка']],
    ['хляб с масло и мед', ['| хляб', '| масло', '| мед']],
    ['кафе с мляко', ['| кафе', '| мляко']],
    ['филия с масло', ['| филия', '| масло']],
    ['една филия с масло', ['1 | филия', '| масло']],
    ['пиле без кожа, айран', ['| пиле без кожа', '| айран']],
    ['сирене & маслини', ['| сирене', '| маслини']],
    ['и', []],
    // Known names
    ['баница със сирене', ['| баница със сирене']],
    ['баница с сирене и айран', ['| баница с сирене', '| айран']],
    ['200 г баница със спанак и сирене и айран', ['200 g | баница със спанак и сирене', '| айран']],
    ['баница със спанак & сирене', ['| баница със спанак и сирене']],
    ['две баници със сирене', ['2 | баници със сирене']],
    ['парче баница със сирене', ['1 парче | баница със сирене']],
    ['макарони със сирене 300 г', ['300 g | макарони със сирене']],
    ['баница\nсъс сирене', ['| баница', '| сирене']],
    ['една филия със семена', ['1 | филия', '| семена']],
    // Digits and the decimal comma
    ['1,5 кг картофи, 2 яйца', ['1500 g | картофи', '2 | яйца']],
    ['0,5 л мляко', ['500 ml | мляко']],
    ['1,5 кг картофи,0,5 л мляко', ['1500 g | картофи', '500 ml | мляко']],
    ['хляб,2 яйца', ['| хляб', '2 | яйца']],
    ['1,500 г ориз', ['? g | ориз']],
    ['1.5 кг картофи', ['1500 g | картофи']],
    ['2-3 яйца', ['? | яйца']],
    ['2 х 100 г кисело мляко', ['200 g | кисело мляко']],
    ['яйца х2', ['2 | яйца']],
    // Number words
    ['един банан, една ябълка, едно яйце', ['1 | банан', '1 | ябълка', '1 | яйце']],
    ['два банана и две яйца', ['2 | банана', '2 | яйца']],
    ['двама кебапчета', ['2 | кебапчета']],
    ['десетина маслини', ['10 | маслини']],
    ['сто грама ориз', ['100 g | ориз']],
    ['стотин грама ориз', ['100 g | ориз']],
    ['стотина грама ориз', ['100 g | ориз']],
    ['двеста грама ориз', ['200 g | ориз']],
    ['сто и петдесет грама ориз', ['150 g | ориз']],
    ['сто двадесет и пет грама ориз', ['125 g | ориз']],
    ['двеста и петдесет грама сирене и яйце', ['250 g | сирене', '| яйце']],
    ['триста петдесет и пет грама месо', ['355 g | месо']],
    ['хиляда и двеста грама картофи', ['1200 g | картофи']],
    ['две хиляди и петстотин грама картофи', ['2500 g | картофи']],
    ['двайсет и пет грама масло', ['25 g | масло']],
    ['ориз сто и петдесет грама и айран', ['150 g | ориз', '| айран']],
    ['чифт кебапчета', ['2 | кебапчета']],
    ['половин дузина яйца', ['6 | яйца']],
    ['две-три филии хляб', ['? slice | хляб']],
    ['две или три яйца', ['? | яйца']],
    ['от 100 до 150 г ориз', ['? g | ориз']],
    ['двеста-триста грама месо', ['? g | месо']],
    ['няколко маслини и малко ориз', ['| маслини', '| ориз']],
    // Fractions
    ['половин авокадо', ['0.5 | авокадо']],
    ['половинка авокадо', ['0.5 | авокадо']],
    ['две половинки праскова', ['1 | праскова']],
    ['половината от пицата', ['0.5 | пицата']],
    ['половин чаша мляко', ['0.5 чаша | мляко']],
    ['половин кило домати', ['500 g | домати']],
    ['четвърт килограм сирене', ['250 g | сирене']],
    ['три четвърти чаша ориз', ['0.75 чаша | ориз']],
    ['една трета чаша ориз', ['0.333 чаша | ориз']],
    ['килограм и половина картофи', ['1500 g | картофи']],
    ['1 кг и половина картофи и яйце', ['1500 g | картофи', '| яйце']],
    ['картофи, килограм и половина', ['1500 g | картофи']],
    ['мляко литър и половина', ['1500 ml | мляко']],
    ['две и половина филии хляб', ['2.5 slice | хляб']],
    ['две филии и половина хляб', ['2.5 slice | хляб']],
    ['2 и 1/2 чаши мляко', ['2.5 чаша | мляко']],
    ['чаша и половина мляко', ['1.5 чаша | мляко']],
    ['кило и четвърт, яйце', ['1250 g | ', '| яйце']],
    ['един банан и половина', ['1.5 | банан']],
    ['банан и половина, яйце', ['1.5 | банан', '| яйце']],
    ['две филии и половина', ['2.5 | филии']],
    ['чаша и половина', ['1.5 | чаша']],
    ['хляб 2 филии и половина домат', ['2 slice | хляб', '0.5 | домат']],
    ['яйца 2 и половин краставица', ['2 | яйца', '0.5 | краставица']],
    ['хляб 2 филии и половина, домат', ['2.5 slice | хляб', '| домат']],
    ['ориз две и половина чаши', ['2.5 чаша | ориз']],
    ['яйце и половин авокадо', ['| яйце', '0.5 | авокадо']],
    ['две филии и половин авокадо', ['2 | филии', '0.5 | авокадо']],
    ['един банан и половина ябълка', ['1 | банан', '0.5 | ябълка']],
    ['килограм и двеста грама домати', ['1200 g | домати']],
    ['1 кг и 200 г домати', ['1200 g | домати']],
    ['домати 1 кг и 200 г', ['1200 g | домати']],
    ['домати 1 кг и 200 г сирене', ['1000 g | домати', '200 g | сирене']],
    // Units
    ['200г ориз', ['200 g | ориз']],
    ['200 гр. ориз', ['200 g | ориз']],
    ['200гр ориз', ['200 g | ориз']],
    ['250мл айран', ['250 ml | айран']],
    ['250 милилитра айран', ['250 ml | айран']],
    ['2 литра вода', ['2000 ml | вода']],
    ['2 с.л. зехтин, 1 ч.л. мед', ['2 tbsp | зехтин', '1 tsp | мед']],
    ['2с.л зехтин и 1ч.л мед', ['2 tbsp | зехтин', '1 tsp | мед']],
    ['2 с. л. зехтин', ['2 tbsp | зехтин']],
    ['2 сл зехтин и чл мед', ['2 tbsp | зехтин', '| чл мед']],
    ['2 с л зехтин и 2 ч л мед', ['2 tbsp | зехтин', '2 tsp | мед']],
    ['1 суп. л. олио, 1 ч. лъжица захар', ['1 tbsp | олио', '1 tsp | захар']],
    ['1 ч.ч. мляко', ['1 чаша | мляко']],
    ['с.л. зехтин', ['1 tbsp | зехтин']],
    ['зехтин 2 с.л.', ['2 tbsp | зехтин']],
    ['зехтин, 2 с.л., хляб', ['2 tbsp | зехтин', '| хляб']],
    ['кафе с 1 ч.л. захар', ['| кафе', '1 tsp | захар']],
    ['две супени лъжици зехтин', ['2 tbsp | зехтин']],
    ['чаена лъжичка мед', ['1 tsp | мед']],
    ['2 лъжици ориз и лъжичка захар', ['2 tbsp | ориз', '1 tsp | захар']],
    ['чаша мляко', ['1 чаша | мляко']],
    ['чаша с мляко и две бисквити', ['1 чаша | мляко', '2 | бисквити']],
    ['чаша с 200 мл мляко', ['200 ml | мляко']],
    ['чиния с две яйца и банан', ['2 | яйца', '| банан']],
    ['купа с 3 с.л. мюсли', ['3 tbsp | мюсли']],
    ['две купи с 200 г ориз', ['400 g | ориз']],
    ['една купа със супа', ['1 bowl | супа']],
    ['филия хляб', ['1 slice | хляб']],
    ['филия от хляба', ['1 slice | хляба']],
    ['две филии хляб', ['2 slice | хляб']],
    ['голяма филия хляб', ['1 large slice | хляб']],
    ['една средно голяма ябълка', ['1 medium | ябълка']],
    ['една голяма порция боб', ['1 | боб']],
    ['2 големи яйца', ['2 large | яйца']],
    ['малко парче торта', ['1 small парче | торта']],
    ['3 парчета пица', ['3 парче | пица']],
    ['порция боб', ['1 | боб']],
    ['две порции боб', ['2 | боб']],
    ['шепа орехи', ['1 handful | орехи']],
    ['2 бр. яйца', ['2 | яйца']],
    ['яйца 3 броя', ['3 | яйца']],
    ['330 мл кен кола', ['330 ml | кола']],
    ['200 мл чаша мляко', ['200 ml | мляко']],
    ['2 филии по 30 г хляб', ['60 g | хляб']],
    ['2 филии по 30 г всяка', ['60 g | ']],
    ['две филии хляб по 30 г всяка', ['60 g | хляб']],
    ['2 пъти по две яйца', ['4 | яйца']],
    ['два пъти по една филия хляб', ['2 slice | хляб']],
    ['2 по 100 г кисело мляко', ['200 g | кисело мляко']],
    ['2 бири по 500 мл', ['1000 ml | бири']],
    ['2 яйца по панагюрски', ['2 | яйца по панагюрски']],
    // Names with numbers
    ['прясно мляко с 2% масленост и хляб', ['| прясно мляко с 2% масленост', '| хляб']],
    ['кисело мляко с 2%, хляб', ['| кисело мляко с 2', '| хляб']],
    ['200 мл мляко с 2% и мюсли', ['200 ml | мляко с 2', '| мюсли']],
    ['кисело мляко с 2% 400 г', ['400 g | кисело мляко с 2']],
    ['шоколад с 85% какао 20 г', ['20 g | шоколад с 85% какао']],
    ['кафе с 2% мляко', ['| кафе', '| 2% мляко']],
    ['кафе 3 в 1', ['| кафе 3 в 1']],
    ['2 кафета 3 в 1', ['2 | кафета 3 в 1']],
    ['7 дни кроасан', ['| 7 дни кроасан']],
    ['пица четири сирена', ['| пица четири сирена']],
    // More ways to say it
    ['ориз, 200 г, яйце', ['200 g | ориз', '| яйце']],
    ['ориз, варен, 200 г', ['200 g | ориз, варен']],
    ['пилешко, на скара', ['| пилешко, на скара']],
    ['Изядох две филии. Един банан.', ['2 | филии', '1 | банан']],
    ['1. яйце\n2. банан', ['| яйце', '| банан']],
    // Dictated
    [
      'Двеста грама пилешки гърди и сто и петдесет грама ориз и чаша айран',
      ['200 g | пилешки гърди', '150 g | ориз', '1 чаша | айран'],
    ],
    ['Ядох около двеста грама от ориза', ['200 g | ориза']],
    // Both languages
    ['200g пилешки гърди and 2 eggs', ['200 g | пилешки гърди', '2 | eggs']],
    ['200 г chicken и two eggs', ['200 g | chicken', '2 | eggs']],
    ['cup of айран, 2 филии toast', ['1 cup | айран', '2 slice | toast']],
    // Letters that look the same: these have a Latin "p", "c" and "e", and a Cyrillic "м".
    ['200 гp ориз', ['200 g | ориз']],
    ['хляб c масло', ['| хляб', '| масло']],
    ['2 c.л. зехтин', ['2 tbsp | зехтин']],
    ['двe яйца', ['2 | яйца']],
    ['200 мl milk', ['200 ml | milk']],
    ['1 c milk', ['1 cup | milk']],
  ])('should read %j in Bulgarian', (text, parts) => {
    expect(read(text)).toEqual(parts);
  });

  it('should keep the text of each part as it was typed', () => {
    const texts = parseDescription('200g  Chicken breast and TWO eggs.').map(({ text }) => text);

    expect(texts).toEqual(['200g  Chicken breast', 'TWO eggs.']);
  });

  it('should keep all words of a name with an amount after it', () => {
    expect(parseDescription('mac and cheese, 200 g', isKnown)[0].text).toBe(
      'mac and cheese, 200 g',
    );
  });

  it('should lose no word, whatever is typed', () => {
    const words =
      'the i had a an and with or to . , ( ) - & x 2 100 .5 1/2 ½ g ml can slice of half';
    const bulgarian = 'и с със от по до един две сто половина кг г л филия чаша малко парче яйце';
    const all = [
      ...[...words.split(' '), ...bulgarian.split(' ')],
      ...['dozen', 'couple', 'large', 'egg', 'pack', 'two', '\n', '%'],
    ];
    let seed = 1;
    const pick = () => all[(seed = (seed * 48271) % 2147483647) % all.length];
    for (let round = 0; round < 3000; round++) {
      const text = Array.from({ length: 8 }, pick).join(round % 2 ? ' ' : '');
      const parts = parseDescription(text, (name) => name.length % 3 === 0);
      const typed = parts.map((part) => part.text).join(' ');
      expect(parts.every(({ amount }) => !Number.isNaN(amount?.amount ?? 0))).toBe(true);
      for (const word of ['egg', 'slice', 'half', 'can', 'яйце', 'филия', 'половина']) {
        const count = (inText: string) => inText.split(word).length;
        expect(count(typed), JSON.stringify(text)).toBe(count(unmixLetters(text)));
      }
      listPossibleNames(text);
    }
  });

  it('should read very long texts quickly', () => {
    const start = Date.now();

    for (const text of [
      'a,',
      'a ',
      '1 ',
      '1/',
      'half ',
      'and ',
      'x2',
      '1.',
      '&',
      'one-',
      'и ',
      'кг и ',
      'малко ',
    ]) {
      const long = text.repeat(Math.ceil(500 / text.length));
      listPossibleNames(long);
      parseDescription(long);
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
    ['баница със сирене', ['баница със сирене']],
    ['филия хляб', ['филия хляб', 'хляб']],
  ])('should be right for %j', (text, names) => {
    expect(listPossibleNames(text).sort()).toEqual([...names].sort());
  });

  it('should be limited', () => {
    expect(listPossibleNames('ab,cd,ef,gh,'.repeat(41)).length).toBeLessThanOrEqual(200);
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
    ['баница с сирене', 'Баница със сирене', true],
    ['боб & наденица', 'Боб и наденица', true],
    ['боб с наденица', 'Боб и наденица', false],
  ])('should tell for "%s" and "%s": %s', (text, name, expected) => {
    expect(isNameOf(text, name)).toBe(expected);
  });
});
