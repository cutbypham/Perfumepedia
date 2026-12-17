export interface NoteVisual {
  imageUrl: string;
  familyLabel: string;
}

const REAL_NOTE_PHOTOS = {
  bergamot: '/images/notes/bergamot.jpg',
  lemon: '/images/notes/lemon.jpg',
  mandarin: '/images/notes/mandarin.jpg',
  grapefruit: '/images/notes/grapefruit.jpg',
  apple: '/images/notes/apple.jpg',
  rose: '/images/notes/rose.jpg',
  jasmine: '/images/notes/jasmine.jpg',
  lavender: '/images/notes/lavender.jpg',
  iris: '/images/notes/iris.jpg',
  neroli: '/images/notes/neroli.jpg',
  ylang: '/images/notes/ylang.jpg',
  violet: '/images/notes/violet.jpg',
  sandalwood: '/images/notes/sandalwood.jpg',
  cedar: '/images/notes/cedar.jpg',
  vetiver: '/images/notes/vetiver.jpg',
  patchouli: '/images/notes/patchouli.jpg',
  oud: '/images/notes/oud.jpg',
  cardamom: '/images/notes/cardamom.jpg',
  cinnamon: '/images/notes/cinnamon.jpg',
  pepper: '/images/notes/pepper.jpg',
  saffron: '/images/notes/saffron.jpg',
  vanilla: '/images/notes/vanilla.jpg',
  tonka: '/images/notes/tonka.jpg',
  amber: '/images/notes/amber.jpg',
  incense: '/images/notes/incense.jpg',
  oakmoss: '/images/notes/oakmoss.jpg',
  mint: '/images/notes/mint.jpg',
  leather: '/images/notes/leather.jpg',
  tobacco: '/images/notes/tobacco.jpg',
  coffee: '/images/notes/coffee.jpg',
  cacao: '/images/notes/cacao.jpg',
  marine: '/images/notes/marine.jpg',
} as const;

/**
 * Specific real-life botanical photo rules ordered from most specific ingredient
 * match down to broader botanical families. All photos are real-life Wikimedia
 * Commons / Wikipedia botanical photographs bundled locally in public/images/notes/.
 */
const SPECIFIC_NOTE_RULES: Array<{
  familyLabel: string;
  imageUrl: string;
  keywords: string[];
}> = [
  {
    familyLabel: 'Bergamot',
    imageUrl: REAL_NOTE_PHOTOS.bergamot,
    keywords: ['bergamot', 'citron', 'yuzu', 'petitgrain', 'lime'],
  },
  {
    familyLabel: 'Lemon',
    imageUrl: REAL_NOTE_PHOTOS.lemon,
    keywords: ['lemon', 'verbena', 'citrus'],
  },
  {
    familyLabel: 'Orange & Mandarin',
    imageUrl: REAL_NOTE_PHOTOS.mandarin,
    keywords: ['mandarin', 'tangerine', 'orange', 'kumquat', 'clementine', 'blood orange'],
  },
  {
    familyLabel: 'Grapefruit',
    imageUrl: REAL_NOTE_PHOTOS.grapefruit,
    keywords: ['grapefruit', 'pomelo'],
  },
  {
    familyLabel: 'Orange Blossom & Neroli',
    imageUrl: REAL_NOTE_PHOTOS.neroli,
    keywords: ['neroli', 'orange blossom', 'blossom', 'honeysuckle', 'lily', 'tuberose', 'gardenia', 'magnolia', 'freesia', 'frangipani'],
  },
  {
    familyLabel: 'Rose',
    imageUrl: REAL_NOTE_PHOTOS.rose,
    keywords: ['rose', 'peony', 'geranium', 'pelargonium', 'carnation', 'hibiscus'],
  },
  {
    familyLabel: 'Jasmine',
    imageUrl: REAL_NOTE_PHOTOS.jasmine,
    keywords: ['jasmine', 'sambac', 'osmanthus', 'champaca', 'narcissus', 'lotus', 'flower', 'floral'],
  },
  {
    familyLabel: 'Iris & Orris',
    imageUrl: REAL_NOTE_PHOTOS.iris,
    keywords: ['iris', 'orris', 'heliotrope', 'lilac', 'hyacinth', 'wisteria', 'orchid'],
  },
  {
    familyLabel: 'Ylang-Ylang',
    imageUrl: REAL_NOTE_PHOTOS.ylang,
    keywords: ['ylang', 'mimosa', 'immortelle', 'tagetes', 'marigold'],
  },
  {
    familyLabel: 'Violet',
    imageUrl: REAL_NOTE_PHOTOS.violet,
    keywords: ['violet', 'cyclamen'],
  },
  {
    familyLabel: 'Lavender',
    imageUrl: REAL_NOTE_PHOTOS.lavender,
    keywords: ['lavender', 'lavandin', 'rosemary', 'sage', 'thyme', 'clary'],
  },
  {
    familyLabel: 'Saffron',
    imageUrl: REAL_NOTE_PHOTOS.saffron,
    keywords: ['saffron'],
  },
  {
    familyLabel: 'Cardamom',
    imageUrl: REAL_NOTE_PHOTOS.cardamom,
    keywords: ['cardamom', 'coriander', 'caraway', 'cumin', 'anise', 'fennel', 'juniper'],
  },
  {
    familyLabel: 'Cinnamon & Warm Spices',
    imageUrl: REAL_NOTE_PHOTOS.cinnamon,
    keywords: ['cinnamon', 'clove', 'nutmeg', 'ginger', 'mace', 'allspice', 'spice', 'spicy', 'turmeric'],
  },
  {
    familyLabel: 'Pepper',
    imageUrl: REAL_NOTE_PHOTOS.pepper,
    keywords: ['pepper', 'pimento', 'chili'],
  },
  {
    familyLabel: 'Oud & Agarwood',
    imageUrl: REAL_NOTE_PHOTOS.oud,
    keywords: ['oud', 'agarwood', 'akigalawood', 'smoke', 'smoky', 'birch', 'tar', 'guaiac', 'ebony'],
  },
  {
    familyLabel: 'Sandalwood',
    imageUrl: REAL_NOTE_PHOTOS.sandalwood,
    keywords: ['sandalwood', 'cashmeran', 'rosewood', 'palisander', 'mahogany', 'teak', 'hinoki', 'wood', 'woody', 'iso e'],
  },
  {
    familyLabel: 'Cedarwood',
    imageUrl: REAL_NOTE_PHOTOS.cedar,
    keywords: ['cedar', 'cypress', 'pine', 'fir', 'hemlock', 'bark', 'oak'],
  },
  {
    familyLabel: 'Vetiver',
    imageUrl: REAL_NOTE_PHOTOS.vetiver,
    keywords: ['vetiver', 'papyrus', 'cypriol', 'nagarmotha', 'grass', 'hay', 'root', 'carrot', 'angelica'],
  },
  {
    familyLabel: 'Patchouli',
    imageUrl: REAL_NOTE_PHOTOS.patchouli,
    keywords: ['patchouli'],
  },
  {
    familyLabel: 'Vanilla',
    imageUrl: REAL_NOTE_PHOTOS.vanilla,
    keywords: ['vanilla', 'praline', 'caramel', 'sugar', 'toffee', 'milk', 'almond', 'coconut', 'honey', 'beeswax', 'licorice'],
  },
  {
    familyLabel: 'Tonka Bean',
    imageUrl: REAL_NOTE_PHOTOS.tonka,
    keywords: ['tonka', 'chestnut', 'hazelnut', 'coumarin', 'ambrette', 'musk'],
  },
  {
    familyLabel: 'Coffee',
    imageUrl: REAL_NOTE_PHOTOS.coffee,
    keywords: ['coffee', 'espresso', 'mocha'],
  },
  {
    familyLabel: 'Cacao',
    imageUrl: REAL_NOTE_PHOTOS.cacao,
    keywords: ['cacao', 'cocoa', 'chocolate'],
  },
  {
    familyLabel: 'Incense & Resins',
    imageUrl: REAL_NOTE_PHOTOS.incense,
    keywords: ['incense', 'olibanum', 'frankincense', 'myrrh', 'elemi', 'opoponax', 'styrax', 'benzoin'],
  },
  {
    familyLabel: 'Amber & Balsams',
    imageUrl: REAL_NOTE_PHOTOS.amber,
    keywords: ['amber', 'ambergris', 'ambroxan', 'labdanum', 'balsam', 'resin', 'civet', 'castoreum', 'rum', 'cognac', 'whiskey', 'boozy'],
  },
  {
    familyLabel: 'Leather & Suede',
    imageUrl: REAL_NOTE_PHOTOS.leather,
    keywords: ['leather', 'suede'],
  },
  {
    familyLabel: 'Tobacco',
    imageUrl: REAL_NOTE_PHOTOS.tobacco,
    keywords: ['tobacco'],
  },
  {
    familyLabel: 'Oakmoss & Moss',
    imageUrl: REAL_NOTE_PHOTOS.oakmoss,
    keywords: ['oakmoss', 'moss', 'lichen', 'fern', 'galbanum'],
  },
  {
    familyLabel: 'Herbs & Greens',
    imageUrl: REAL_NOTE_PHOTOS.mint,
    keywords: [
      'mint',
      'basil',
      'oregano',
      'artemisia',
      'tarragon',
      'tea',
      'matcha',
      'mate',
      'fig',
      'leaf',
      'leaves',
      'green',
      'ivy',
      'eucalyptus',
      'myrtle',
      'bamboo',
      'tomato',
    ],
  },
  {
    familyLabel: 'Orchard & Stone Fruit',
    imageUrl: REAL_NOTE_PHOTOS.apple,
    keywords: [
      'apple',
      'pear',
      'peach',
      'pineapple',
      'mango',
      'cherry',
      'plum',
      'currant',
      'raspberry',
      'berry',
      'berries',
      'melon',
      'fruit',
      'pomegranate',
      'quince',
      'lychee',
      'rhubarb',
      'apricot',
      'banana',
      'passionfruit',
    ],
  },
  {
    familyLabel: 'Marine & Mineral',
    imageUrl: REAL_NOTE_PHOTOS.marine,
    keywords: ['sea', 'marine', 'calone', 'salt', 'aquatic', 'water', 'ozone', 'mineral', 'flint', 'aldehyde'],
  },
];

/**
 * Maps any scent note name (e.g. "Calabrian Bergamot", "Damask Rose", "Virginia Cedar")
 * to its corresponding real-life botanical photograph for the Olfactory Pyramid.
 */
export function getNoteVisual(noteName: string): NoteVisual {
  const normalized = noteName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  for (const rule of SPECIFIC_NOTE_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
      return {
        imageUrl: rule.imageUrl,
        familyLabel: rule.familyLabel,
      };
    }
  }

  return {
    imageUrl: REAL_NOTE_PHOTOS.sandalwood,
    familyLabel: 'Botanical Essence',
  };
}
