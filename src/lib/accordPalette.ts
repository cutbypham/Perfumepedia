export interface AccordStyle {
  /** Refined low-saturation editorial tint for flacon card accent & accord bar */
  swatch: string;
  /** Subtle tint wash for light-mode card specimen */
  tintLight: string;
  /** Subtle tint wash for dark-mode card specimen */
  tintDark: string;
  /** Border hairline accent */
  borderTint: string;
}

const ACCORD_PALETTE: Record<string, AccordStyle> = {
  woody: {
    swatch: '#7C5E44',
    tintLight: '#F3ECE4',
    tintDark: '#261F1A',
    borderTint: 'rgba(124, 94, 68, 0.25)',
  },
  citrus: {
    swatch: '#8F6E19',
    tintLight: '#F7F2E2',
    tintDark: '#252116',
    borderTint: 'rgba(143, 110, 25, 0.28)',
  },
  spicy: {
    swatch: '#A14D3A',
    tintLight: '#F5EAE6',
    tintDark: '#271A17',
    borderTint: 'rgba(161, 77, 58, 0.25)',
  },
  amber: {
    swatch: '#B46A34',
    tintLight: '#F6EDE4',
    tintDark: '#271D15',
    borderTint: 'rgba(180, 106, 52, 0.26)',
  },
  floral: {
    swatch: '#A96E7E',
    tintLight: '#F5ECEF',
    tintDark: '#261B1E',
    borderTint: 'rgba(169, 110, 126, 0.25)',
  },
  fresh: {
    swatch: '#5F848C',
    tintLight: '#EBF1F2',
    tintDark: '#192224',
    borderTint: 'rgba(95, 132, 140, 0.25)',
  },
  aromatic: {
    swatch: '#57735E',
    tintLight: '#ECF1ED',
    tintDark: '#1A221C',
    borderTint: 'rgba(87, 115, 94, 0.25)',
  },
  green: {
    swatch: '#4E724F',
    tintLight: '#EBF1EB',
    tintDark: '#192219',
    borderTint: 'rgba(78, 114, 79, 0.25)',
  },
  vanilla: {
    swatch: '#8B6937',
    tintLight: '#F6F0E6',
    tintDark: '#262018',
    borderTint: 'rgba(139, 105, 55, 0.28)',
  },
  sweet: {
    swatch: '#975850',
    tintLight: '#F5ECEB',
    tintDark: '#261C1B',
    borderTint: 'rgba(151, 88, 80, 0.25)',
  },
  leather: {
    swatch: '#5D463A',
    tintLight: '#EFEAE6',
    tintDark: '#221C19',
    borderTint: 'rgba(93, 70, 58, 0.25)',
  },
  smoky: {
    swatch: '#5C5B59',
    tintLight: '#ECEBE9',
    tintDark: '#21201F',
    borderTint: 'rgba(92, 91, 89, 0.25)',
  },
  powdery: {
    swatch: '#7B6A61',
    tintLight: '#F3EFEA',
    tintDark: '#23201E',
    borderTint: 'rgba(123, 106, 97, 0.25)',
  },
  musky: {
    swatch: '#6F6662',
    tintLight: '#F1EFED',
    tintDark: '#211F1E',
    borderTint: 'rgba(111, 102, 98, 0.24)',
  },
  oud: {
    swatch: '#5A3E36',
    tintLight: '#EFE9E7',
    tintDark: '#231A18',
    borderTint: 'rgba(90, 62, 54, 0.26)',
  },
  fruity: {
    swatch: '#B26257',
    tintLight: '#F5EAE8',
    tintDark: '#261B1A',
    borderTint: 'rgba(178, 98, 87, 0.25)',
  },
  earthy: {
    swatch: '#6B624B',
    tintLight: '#EFECE5',
    tintDark: '#211F19',
    borderTint: 'rgba(107, 98, 75, 0.25)',
  },
  aquatic: {
    swatch: '#4D788E',
    tintLight: '#E9F0F3',
    tintDark: '#172126',
    borderTint: 'rgba(77, 120, 142, 0.25)',
  },
  balsamic: {
    swatch: '#865238',
    tintLight: '#F3EAE4',
    tintDark: '#241B16',
    borderTint: 'rgba(134, 82, 56, 0.25)',
  },
  chypre: {
    swatch: '#626F53',
    tintLight: '#ECEEE8',
    tintDark: '#1D211A',
    borderTint: 'rgba(98, 111, 83, 0.25)',
  },
  aldehydic: {
    swatch: '#666F76',
    tintLight: '#EEF0F1',
    tintDark: '#1D2022',
    borderTint: 'rgba(102, 111, 118, 0.25)',
  },
  gourmand: {
    swatch: '#9B6547',
    tintLight: '#F4EBE5',
    tintDark: '#241C17',
    borderTint: 'rgba(155, 101, 71, 0.25)',
  },
  herbal: {
    swatch: '#5D7759',
    tintLight: '#ECF0EB',
    tintDark: '#1B211A',
    borderTint: 'rgba(93, 119, 89, 0.25)',
  },
  nutty: {
    swatch: '#8E6D4F',
    tintLight: '#F3ECE5',
    tintDark: '#231E19',
    borderTint: 'rgba(142, 109, 79, 0.25)',
  },
};

const DEFAULT_STYLE: AccordStyle = {
  swatch: '#78716C',
  tintLight: '#F2EFEA',
  tintDark: '#211F1D',
  borderTint: 'rgba(120, 113, 108, 0.22)',
};

export function getAccordStyle(accord: string): AccordStyle {
  const key = accord.trim().toLowerCase();
  if (ACCORD_PALETTE[key]) {
    return ACCORD_PALETTE[key];
  }
  for (const [paletteKey, style] of Object.entries(ACCORD_PALETTE)) {
    if (key.includes(paletteKey)) {
      return style;
    }
  }
  return DEFAULT_STYLE;
}

export function getConcentrationShortCode(concentration: string): string {
  const c = concentration.toLowerCase();
  if (c.includes('extrait')) return 'Extrait';
  if (c.includes('eau de parfum') || c === 'edp') return 'EdP';
  if (c.includes('eau de toilette') || c === 'edt') return 'EdT';
  if (c.includes('eau de cologne') || c === 'edc') return 'EdC';
  if (c.includes('eau fraîche') || c.includes('eau fraiche')) return 'EdF';
  if (c.includes('parfum')) return 'Parfum';
  return concentration.slice(0, 10);
}
