import type { CompanionId } from '../data/seedData.ts';

export type CyberpunkThemeId =
  | 'outback-chrome'
  | 'night-city'
  | 'edgerunner-acid'
  | 'corpo-violet'
  | 'ghost-chrome';

export type CyberpunkLayoutId = 'canopy' | 'left-rail' | 'tactical-hud';

export interface CyberpunkThemeSpec {
  id: CyberpunkThemeId;
  name: string;
  subtitle: string;
  defaultLayout: CyberpunkLayoutId;
  swatches: {
    bg: string;
    surface: string;
    accent: string;
    secondary: string;
  };
  cssVars: {
    bg: string;
    surface: string;
    surfaceAlt: string;
    border: string;
    accent: string;
    accentHover: string;
    secondary: string;
    text: string;
    muted: string;
    glowA: string;
    glowB: string;
    gridColor: string;
  };
}

export interface CyberpunkLayoutSpec {
  id: CyberpunkLayoutId;
  name: string;
  description: string;
}

export type GotchiSkinToneId =
  | 'natural'
  | 'chrome-cyan'
  | 'crimson-oni'
  | 'bio-phosphor'
  | 'synth-violet'
  | 'solar-gold';

export type GotchiSkinFinishId = 'matte' | 'chrome' | 'stealth' | 'holo-scan';

export type GotchiHairStyleId =
  | 'natural'
  | 'neon-mohawk'
  | 'data-locs'
  | 'holo-undercut'
  | 'plasma-spikes'
  | 'circuit-etch';

export type GotchiHeadwearId =
  | 'none'
  | 'cyber-akubra'
  | 'ar-visor'
  | 'holo-cat-ears'
  | 'oni-horns'
  | 'neural-crown';

export interface GotchiAppearance {
  skinTone: GotchiSkinToneId;
  skinFinish: GotchiSkinFinishId;
  hairStyle: GotchiHairStyleId;
  headwear: GotchiHeadwearId;
}

export interface SkinTonePreset {
  id: GotchiSkinToneId;
  label: string;
  swatchHex: string;
  rimHex: string;
  cssFilter: string;
}

export interface SkinFinishPreset {
  id: GotchiSkinFinishId;
  label: string;
  description: string;
  cssFilterBoost: string;
}

export interface HairStylePreset {
  id: GotchiHairStyleId;
  label: string;
  description: string;
}

export interface HeadwearPreset {
  id: GotchiHeadwearId;
  label: string;
  description: string;
}

export const PLATYPI_THEME_STORAGE_KEY = 'platypi_cyber_theme_v1';
export const PLATYPI_APPEARANCE_STORAGE_KEY = 'platypi_gotchi_appearance_v1';

export const CYBERPUNK_THEMES: CyberpunkThemeSpec[] = [
  {
    id: 'outback-chrome',
    name: 'Outback Chrome',
    subtitle: 'Burnt ochre and electric teal over dark desert slate.',
    defaultLayout: 'canopy',
    swatches: {
      bg: '#090C10',
      surface: '#11161D',
      accent: '#E65C2E',
      secondary: '#14B8A6',
    },
    cssVars: {
      bg: '#090c10',
      surface: '#11161d',
      surfaceAlt: '#0b0f14',
      border: '#24303d',
      accent: '#e65c2e',
      accentHover: '#d14d20',
      secondary: '#14b8a6',
      text: '#edf2f7',
      muted: '#9fb0c3',
      glowA: 'rgba(230, 92, 46, 0.13)',
      glowB: 'rgba(20, 184, 166, 0.10)',
      gridColor: 'rgba(148, 163, 184, 0.04)',
    },
  },
  {
    id: 'night-city',
    name: 'Night City Crimson',
    subtitle: 'Crimson neon and ice cyan on rain-slicked midnight asphalt.',
    defaultLayout: 'left-rail',
    swatches: {
      bg: '#06070D',
      surface: '#0E111B',
      accent: '#FF2A6D',
      secondary: '#05D9E8',
    },
    cssVars: {
      bg: '#06070d',
      surface: '#0e111b',
      surfaceAlt: '#090b13',
      border: '#28253f',
      accent: '#ff2a6d',
      accentHover: '#e11d5b',
      secondary: '#05d9e8',
      text: '#f1f5f9',
      muted: '#94a3c4',
      glowA: 'rgba(255, 42, 109, 0.16)',
      glowB: 'rgba(5, 217, 232, 0.12)',
      gridColor: 'rgba(5, 217, 232, 0.045)',
    },
  },
  {
    id: 'edgerunner-acid',
    name: 'Edgerunner Acid',
    subtitle: 'High-voltage volt lime and cyber cyan on bio-hack carbon.',
    defaultLayout: 'tactical-hud',
    swatches: {
      bg: '#050A07',
      surface: '#0C1510',
      accent: '#D9FF00',
      secondary: '#22D3EE',
    },
    cssVars: {
      bg: '#050a07',
      surface: '#0c1510',
      surfaceAlt: '#08100b',
      border: '#1f3626',
      accent: '#b8e600',
      accentHover: '#9cc400',
      secondary: '#22d3ee',
      text: '#ecfdf5',
      muted: '#93bba1',
      glowA: 'rgba(184, 230, 0, 0.12)',
      glowB: 'rgba(34, 211, 238, 0.10)',
      gridColor: 'rgba(184, 230, 0, 0.045)',
    },
  },
  {
    id: 'corpo-violet',
    name: 'Synthwave Corpo',
    subtitle: 'Hot magenta and sky ultraviolet across deep obsidian glass.',
    defaultLayout: 'canopy',
    swatches: {
      bg: '#0A0612',
      surface: '#140E24',
      accent: '#EC4899',
      secondary: '#38BDF8',
    },
    cssVars: {
      bg: '#0a0612',
      surface: '#140e24',
      surfaceAlt: '#0e0919',
      border: '#312352',
      accent: '#ec4899',
      accentHover: '#db2777',
      secondary: '#38bdf8',
      text: '#f5f3ff',
      muted: '#b3a3d4',
      glowA: 'rgba(236, 72, 153, 0.15)',
      glowB: 'rgba(56, 189, 248, 0.11)',
      gridColor: 'rgba(168, 85, 247, 0.05)',
    },
  },
  {
    id: 'ghost-chrome',
    name: 'Ghost Shell Cryo',
    subtitle: 'Glacier blue and amber telemetry accents on naval titanium.',
    defaultLayout: 'left-rail',
    swatches: {
      bg: '#070B12',
      surface: '#0F1724',
      accent: '#0EA5E9',
      secondary: '#F59E0B',
    },
    cssVars: {
      bg: '#070b12',
      surface: '#0f1724',
      surfaceAlt: '#0a101a',
      border: '#22334a',
      accent: '#0ea5e9',
      accentHover: '#0284c7',
      secondary: '#f59e0b',
      text: '#f0f9ff',
      muted: '#95adc9',
      glowA: 'rgba(14, 165, 233, 0.15)',
      glowB: 'rgba(245, 158, 11, 0.10)',
      gridColor: 'rgba(56, 189, 248, 0.045)',
    },
  },
];

export const CYBERPUNK_LAYOUTS: CyberpunkLayoutSpec[] = [
  {
    id: 'canopy',
    name: 'Top Canopy',
    description: 'Single-row upper command header with balanced desktop workspace.',
  },
  {
    id: 'left-rail',
    name: 'Netrunner Rail',
    description: 'Persistent left vertical sidebar dock for rapid terminal & lab switching.',
  },
  {
    id: 'tactical-hud',
    name: 'Tactical Wide HUD',
    description: 'Expanded 1500px widescreen matrix with crisp angular frame geometry.',
  },
];

export const GOTCHI_SKIN_TONES: SkinTonePreset[] = [
  {
    id: 'natural',
    label: 'Outback Natural',
    swatchHex: '#B45309',
    rimHex: '#14B8A6',
    cssFilter: 'none',
  },
  {
    id: 'chrome-cyan',
    label: 'Cryo Chrome',
    swatchHex: '#06B6D4',
    rimHex: '#22D3EE',
    cssFilter: 'hue-rotate(155deg) saturate(1.22) contrast(1.06)',
  },
  {
    id: 'crimson-oni',
    label: 'Oni Ember',
    swatchHex: '#F43F5E',
    rimHex: '#FF2A6D',
    cssFilter: 'hue-rotate(-38deg) saturate(1.28) contrast(1.08)',
  },
  {
    id: 'bio-phosphor',
    label: 'Bio-Phosphor',
    swatchHex: '#84CC16',
    rimHex: '#D9FF00',
    cssFilter: 'hue-rotate(68deg) saturate(1.25) contrast(1.05)',
  },
  {
    id: 'synth-violet',
    label: 'Synth Violet',
    swatchHex: '#A855F7',
    rimHex: '#EC4899',
    cssFilter: 'hue-rotate(245deg) saturate(1.22) contrast(1.07)',
  },
  {
    id: 'solar-gold',
    label: 'Solar Alloy',
    swatchHex: '#F59E0B',
    rimHex: '#FACC15',
    cssFilter: 'sepia(0.32) saturate(1.38) brightness(1.05) contrast(1.06)',
  },
];

export const GOTCHI_SKIN_FINISHES: SkinFinishPreset[] = [
  {
    id: 'matte',
    label: 'Matte Coat',
    description: 'Balanced studio fur and tactical plates.',
    cssFilterBoost: '',
  },
  {
    id: 'chrome',
    label: 'Liquid Chrome',
    description: 'High-contrast metallic specular sheen.',
    cssFilterBoost: 'contrast(1.16) brightness(1.07)',
  },
  {
    id: 'stealth',
    label: 'Stealth Carbon',
    description: 'Subdued night-ops obsidian finish.',
    cssFilterBoost: 'brightness(0.88) contrast(1.15) saturate(0.82)',
  },
  {
    id: 'holo-scan',
    label: 'Holo Scanline',
    description: 'Cybernetic projection scanline lattice.',
    cssFilterBoost: 'contrast(1.08) saturate(1.15)',
  },
];

export const GOTCHI_HAIR_STYLES: HairStylePreset[] = [
  {
    id: 'natural',
    label: 'Clean Crown',
    description: 'Original sculpted profile without extra crest.',
  },
  {
    id: 'neon-mohawk',
    label: 'Neon Mohawk',
    description: 'Glowing dorsal cyber-finned mohawk ridge.',
  },
  {
    id: 'data-locs',
    label: 'Fiber-Optic Locs',
    description: 'Braided optical patch cables with glowing tips.',
  },
  {
    id: 'holo-undercut',
    label: 'Holo Undercut',
    description: 'Asymmetric neon fringe with shaved circuit side.',
  },
  {
    id: 'plasma-spikes',
    label: 'Plasma Spikes',
    description: 'High-voltage spiky cyber-static crown.',
  },
  {
    id: 'circuit-etch',
    label: 'Neural Traces',
    description: 'Luminescent gold & cyan subdermal circuit lines.',
  },
];

export const GOTCHI_HEADWEAR_OPTIONS: HeadwearPreset[] = [
  {
    id: 'none',
    label: 'Bare Head',
    description: 'No extra headgear overlay.',
  },
  {
    id: 'cyber-akubra',
    label: 'Cyber Akubra',
    description: 'Outback wide-brim bush hat wired with glowing cork antennas.',
  },
  {
    id: 'ar-visor',
    label: 'AR HUD Visor',
    description: 'Wraparound translucent Night-City packet telemetry visor.',
  },
  {
    id: 'holo-cat-ears',
    label: 'Holo-Ear Deck',
    description: 'Twin holographic acoustic receiver ears with whip antennas.',
  },
  {
    id: 'oni-horns',
    label: 'Oni Cyber Horns',
    description: 'Angled obsidian-and-neon street samurai crest horns.',
  },
  {
    id: 'neural-crown',
    label: 'Orbit Neural Halo',
    description: 'Segmented floating cyberpunk satellite halo.',
  },
];

export const DEFAULT_GOTCHI_APPEARANCES: Record<CompanionId, GotchiAppearance> = {
  platygotchi: {
    skinTone: 'natural',
    skinFinish: 'matte',
    hairStyle: 'natural',
    headwear: 'none',
  },
  koalagotchi: {
    skinTone: 'natural',
    skinFinish: 'matte',
    hairStyle: 'natural',
    headwear: 'none',
  },
  gatorgotchi: {
    skinTone: 'natural',
    skinFinish: 'matte',
    hairStyle: 'natural',
    headwear: 'none',
  },
  dingogotchi: {
    skinTone: 'natural',
    skinFinish: 'matte',
    hairStyle: 'natural',
    headwear: 'none',
  },
  echidnagotchi: {
    skinTone: 'natural',
    skinFinish: 'matte',
    hairStyle: 'natural',
    headwear: 'none',
  },
  wombatgotchi: {
    skinTone: 'natural',
    skinFinish: 'matte',
    hairStyle: 'natural',
    headwear: 'none',
  },
  tassiegotchi: {
    skinTone: 'natural',
    skinFinish: 'matte',
    hairStyle: 'natural',
    headwear: 'none',
  },
  cassogotchi: {
    skinTone: 'natural',
    skinFinish: 'matte',
    hairStyle: 'natural',
    headwear: 'none',
  },
  netgotchi: {
    skinTone: 'natural',
    skinFinish: 'matte',
    hairStyle: 'natural',
    headwear: 'none',
  },
};

export interface PersistedThemePreferences {
  themeId: CyberpunkThemeId;
  layoutId: CyberpunkLayoutId;
}

export function getCyberpunkTheme(themeId: string | undefined | null): CyberpunkThemeSpec {
  return CYBERPUNK_THEMES.find((t) => t.id === themeId) ?? CYBERPUNK_THEMES[0];
}

export function getCyberpunkLayout(layoutId: string | undefined | null): CyberpunkLayoutSpec {
  return CYBERPUNK_LAYOUTS.find((l) => l.id === layoutId) ?? CYBERPUNK_LAYOUTS[0];
}

export function normalizeThemePreferences(raw: string | null): PersistedThemePreferences {
  if (!raw) {
    return { themeId: 'outback-chrome', layoutId: 'canopy' };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedThemePreferences>;
    const theme = getCyberpunkTheme(parsed?.themeId);
    const layout = getCyberpunkLayout(parsed?.layoutId);
    return { themeId: theme.id, layoutId: layout.id };
  } catch {
    return { themeId: 'outback-chrome', layoutId: 'canopy' };
  }
}

export function normalizeGotchiAppearances(
  raw: string | null
): Record<CompanionId, GotchiAppearance> {
  const validTone = new Set(GOTCHI_SKIN_TONES.map((s) => s.id));
  const validFinish = new Set(GOTCHI_SKIN_FINISHES.map((f) => f.id));
  const validHair = new Set(GOTCHI_HAIR_STYLES.map((h) => h.id));
  const validHead = new Set(GOTCHI_HEADWEAR_OPTIONS.map((w) => w.id));

  const allIds: CompanionId[] = [
    'platygotchi',
    'koalagotchi',
    'gatorgotchi',
    'dingogotchi',
    'echidnagotchi',
    'wombatgotchi',
    'tassiegotchi',
    'cassogotchi',
    'netgotchi',
  ];

  const fallback: Record<CompanionId, GotchiAppearance> = {
    platygotchi: { ...DEFAULT_GOTCHI_APPEARANCES.platygotchi },
    koalagotchi: { ...DEFAULT_GOTCHI_APPEARANCES.koalagotchi },
    gatorgotchi: { ...DEFAULT_GOTCHI_APPEARANCES.gatorgotchi },
    dingogotchi: { ...DEFAULT_GOTCHI_APPEARANCES.dingogotchi },
    echidnagotchi: { ...DEFAULT_GOTCHI_APPEARANCES.echidnagotchi },
    wombatgotchi: { ...DEFAULT_GOTCHI_APPEARANCES.wombatgotchi },
    tassiegotchi: { ...DEFAULT_GOTCHI_APPEARANCES.tassiegotchi },
    cassogotchi: { ...DEFAULT_GOTCHI_APPEARANCES.cassogotchi },
    netgotchi: { ...DEFAULT_GOTCHI_APPEARANCES.netgotchi },
  };

  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<CompanionId, Partial<GotchiAppearance>>>;
    allIds.forEach((id) => {
      const candidate = parsed?.[id];
      if (!candidate || typeof candidate !== 'object') return;
      fallback[id] = {
        skinTone:
          candidate.skinTone && validTone.has(candidate.skinTone)
            ? candidate.skinTone
            : fallback[id].skinTone,
        skinFinish:
          candidate.skinFinish && validFinish.has(candidate.skinFinish)
            ? candidate.skinFinish
            : fallback[id].skinFinish,
        hairStyle:
          candidate.hairStyle && validHair.has(candidate.hairStyle)
            ? candidate.hairStyle
            : fallback[id].hairStyle,
        headwear:
          candidate.headwear && validHead.has(candidate.headwear)
            ? candidate.headwear
            : fallback[id].headwear,
      };
    });
    return fallback;
  } catch {
    return fallback;
  }
}

export function buildGotchiImageFilter(appearance: GotchiAppearance): string {
  const tone =
    GOTCHI_SKIN_TONES.find((t) => t.id === appearance.skinTone) ?? GOTCHI_SKIN_TONES[0];
  const finish =
    GOTCHI_SKIN_FINISHES.find((f) => f.id === appearance.skinFinish) ?? GOTCHI_SKIN_FINISHES[0];

  const parts: string[] = [];
  if (tone.cssFilter !== 'none') parts.push(tone.cssFilter);
  if (finish.cssFilterBoost) parts.push(finish.cssFilterBoost);
  return parts.length > 0 ? parts.join(' ') : 'none';
}
