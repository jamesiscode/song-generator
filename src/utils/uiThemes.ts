export type ClassroomUiTheme = 'storybook' | 'ocean' | 'sunset' | 'studio';

export interface UiThemeConfig {
  id: ClassroomUiTheme;
  name: string;
  subtitle: string;
  swatches: [string, string, string];
  swatchClasses: [string, string, string];
  // Root canvases (V1 & V2)
  pageBgV1: string;
  pageBgV2: string;
  loungeBgV1: string;
  loungeBgV2: string;
  // V1 top nav & workspace bar
  headerNavActive: string;
  batonText: string;
  v1TurnStrip: string;
  v1TurnStripTitle: string;
  v1TurnButton: string;
  // Card wrappers
  introCardV2: string;
  studioCardV2: string;
  companionStripV2: string;
  // Typography & primary buttons
  eyebrowText: string;
  iconAccent: string;
  primaryBtn: string;
  primaryBtnV2: string;
  readyBtn: string;
  // Selected cards & chips
  selectedCard: string;
  selectedSolidBtn: string;
  selectedTagChip: string;
  inputFocus: string;
  // Journey Bar (V2)
  journeyShell: string;
  journeyHeaderBg: string;
  journeyTitleAccent: string;
  journeyStopActive: string;
  journeyStopDone: string;
  journeyProgressFill: string;
  journeyBatonText: string;
  // Music Lounge & Song Ready Panel
  loungeCardV2: string;
  loungeTransportV2: string;
  songReadyPanelV2: string;
  activeTrackCard: string;
  activeTrackBadge: string;
  sliderAccent: string;
}

export const UI_THEME_ORDER: ClassroomUiTheme[] = ['storybook', 'ocean', 'sunset', 'studio'];

export const UI_THEMES: Record<ClassroomUiTheme, UiThemeConfig> = {
  storybook: {
    id: 'storybook',
    name: 'Warm Storybook',
    subtitle: 'Golden amber & warm parchment (Default)',
    swatches: ['#d97706', '#fef3c7', '#78350f'],
    swatchClasses: ['bg-amber-600', 'bg-amber-100', 'bg-amber-950'],
    pageBgV1: 'bg-[#f8f5ee]',
    pageBgV2: 'bg-gradient-to-b from-amber-50/85 via-[#fcf9f2] to-stone-100',
    loungeBgV1: 'bg-[#f8f5ee]',
    loungeBgV2: 'bg-gradient-to-b from-amber-50/85 via-[#fcf9f2] to-stone-100',
    headerNavActive: 'text-amber-700 font-bold border-b-2 border-amber-600',
    batonText: 'font-semibold text-amber-800',
    v1TurnStrip: 'border-amber-200 bg-amber-50/75',
    v1TurnStripTitle: 'text-amber-900',
    v1TurnButton: 'border-amber-300 bg-white hover:bg-amber-100 text-amber-900',
    introCardV2: 'border-2 border-amber-200/90 shadow-lg shadow-amber-900/5',
    studioCardV2: 'bg-white border-2 border-amber-200/90 shadow-md shadow-amber-900/5',
    companionStripV2: 'border-amber-200 bg-amber-50/50',
    eyebrowText: 'text-amber-700',
    iconAccent: 'text-amber-700',
    primaryBtn: 'bg-amber-600 hover:bg-amber-700',
    primaryBtnV2: 'bg-gradient-to-r from-amber-600 to-orange-500 hover:from-amber-700 hover:to-orange-600',
    readyBtn: 'bg-emerald-600 hover:bg-emerald-700',
    selectedCard: 'bg-amber-50 border-amber-500 text-amber-950 ring-2 ring-amber-500/20',
    selectedSolidBtn: 'bg-amber-600 border-amber-700 text-white shadow-xs',
    selectedTagChip: 'bg-amber-100 border-amber-500 text-amber-950',
    inputFocus: 'focus:border-amber-600 focus:ring-2 focus:ring-amber-600/20',
    journeyShell: 'border-2 border-amber-200 shadow-md shadow-amber-900/5',
    journeyHeaderBg: 'bg-gradient-to-r from-amber-50/90 via-orange-50/45 to-amber-50/80 border-b border-amber-200/80',
    journeyTitleAccent: 'text-amber-700',
    journeyStopActive: 'bg-amber-600 text-white border-amber-700 ring-2 ring-amber-400/40 shadow-sm',
    journeyStopDone: 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100',
    journeyProgressFill: 'bg-gradient-to-r from-amber-500 to-orange-500',
    journeyBatonText: 'text-amber-800',
    loungeCardV2: 'border-2 border-amber-200 shadow-lg shadow-amber-900/5',
    loungeTransportV2: 'border-amber-200 bg-gradient-to-b from-amber-50/55 to-stone-50',
    songReadyPanelV2: 'border-amber-400 bg-gradient-to-br from-amber-50 via-white to-orange-50/60 shadow-md',
    activeTrackCard: 'bg-amber-50 border-amber-500 text-amber-950',
    activeTrackBadge: 'bg-amber-600 text-white',
    sliderAccent: 'accent-amber-600',
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean Breeze',
    subtitle: 'Crisp sky blue, seafoam & navy',
    swatches: ['#0284c7', '#e0f2fe', '#0c4a6e'],
    swatchClasses: ['bg-sky-600', 'bg-sky-100', 'bg-sky-950'],
    pageBgV1: 'bg-[#f2f7fb]',
    pageBgV2: 'bg-gradient-to-b from-sky-50/85 via-[#f6fbff] to-slate-100',
    loungeBgV1: 'bg-[#f2f7fb]',
    loungeBgV2: 'bg-gradient-to-b from-sky-50/85 via-[#f6fbff] to-slate-100',
    headerNavActive: 'text-sky-700 font-bold border-b-2 border-sky-600',
    batonText: 'font-semibold text-sky-800',
    v1TurnStrip: 'border-sky-200 bg-sky-50/75',
    v1TurnStripTitle: 'text-sky-900',
    v1TurnButton: 'border-sky-300 bg-white hover:bg-sky-100 text-sky-900',
    introCardV2: 'border-2 border-sky-200/90 shadow-lg shadow-sky-900/5',
    studioCardV2: 'bg-white border-2 border-sky-200/90 shadow-md shadow-sky-900/5',
    companionStripV2: 'border-sky-200 bg-sky-50/55',
    eyebrowText: 'text-sky-700',
    iconAccent: 'text-sky-700',
    primaryBtn: 'bg-sky-600 hover:bg-sky-700',
    primaryBtnV2: 'bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-700 hover:to-cyan-700',
    readyBtn: 'bg-emerald-600 hover:bg-emerald-700',
    selectedCard: 'bg-sky-50 border-sky-500 text-sky-950 ring-2 ring-sky-500/20',
    selectedSolidBtn: 'bg-sky-600 border-sky-700 text-white shadow-xs',
    selectedTagChip: 'bg-sky-100 border-sky-500 text-sky-950',
    inputFocus: 'focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20',
    journeyShell: 'border-2 border-sky-200 shadow-md shadow-sky-900/5',
    journeyHeaderBg: 'bg-gradient-to-r from-sky-50/90 via-cyan-50/50 to-sky-50/80 border-b border-sky-200/80',
    journeyTitleAccent: 'text-sky-700',
    journeyStopActive: 'bg-sky-600 text-white border-sky-700 ring-2 ring-sky-400/40 shadow-sm',
    journeyStopDone: 'bg-sky-50 text-sky-900 border-sky-300 hover:bg-sky-100',
    journeyProgressFill: 'bg-gradient-to-r from-sky-500 to-cyan-500',
    journeyBatonText: 'text-sky-800',
    loungeCardV2: 'border-2 border-sky-200 shadow-lg shadow-sky-900/5',
    loungeTransportV2: 'border-sky-200 bg-gradient-to-b from-sky-50/55 to-slate-50',
    songReadyPanelV2: 'border-sky-400 bg-gradient-to-br from-sky-50 via-white to-cyan-50/60 shadow-md',
    activeTrackCard: 'bg-sky-50 border-sky-500 text-sky-950',
    activeTrackBadge: 'bg-sky-600 text-white',
    sliderAccent: 'accent-sky-600',
  },
  sunset: {
    id: 'sunset',
    name: 'Sunset Concert',
    subtitle: 'Stage coral, warm peach & slate',
    swatches: ['#e11d48', '#ffe4e6', '#881337'],
    swatchClasses: ['bg-rose-600', 'bg-rose-100', 'bg-rose-950'],
    pageBgV1: 'bg-[#fcf5f4]',
    pageBgV2: 'bg-gradient-to-b from-rose-50/80 via-[#fff9f7] to-stone-100',
    loungeBgV1: 'bg-[#fcf5f4]',
    loungeBgV2: 'bg-gradient-to-b from-rose-50/80 via-[#fff9f7] to-stone-100',
    headerNavActive: 'text-rose-700 font-bold border-b-2 border-rose-600',
    batonText: 'font-semibold text-rose-800',
    v1TurnStrip: 'border-rose-200 bg-rose-50/75',
    v1TurnStripTitle: 'text-rose-900',
    v1TurnButton: 'border-rose-300 bg-white hover:bg-rose-100 text-rose-900',
    introCardV2: 'border-2 border-rose-200/90 shadow-lg shadow-rose-900/5',
    studioCardV2: 'bg-white border-2 border-rose-200/90 shadow-md shadow-rose-900/5',
    companionStripV2: 'border-rose-200 bg-rose-50/50',
    eyebrowText: 'text-rose-700',
    iconAccent: 'text-rose-700',
    primaryBtn: 'bg-rose-600 hover:bg-rose-700',
    primaryBtnV2: 'bg-gradient-to-r from-rose-600 to-orange-500 hover:from-rose-700 hover:to-orange-600',
    readyBtn: 'bg-emerald-600 hover:bg-emerald-700',
    selectedCard: 'bg-rose-50 border-rose-500 text-rose-950 ring-2 ring-rose-500/20',
    selectedSolidBtn: 'bg-rose-600 border-rose-700 text-white shadow-xs',
    selectedTagChip: 'bg-rose-100 border-rose-500 text-rose-950',
    inputFocus: 'focus:border-rose-600 focus:ring-2 focus:ring-rose-600/20',
    journeyShell: 'border-2 border-rose-200 shadow-md shadow-rose-900/5',
    journeyHeaderBg: 'bg-gradient-to-r from-rose-50/90 via-orange-50/45 to-rose-50/80 border-b border-rose-200/80',
    journeyTitleAccent: 'text-rose-700',
    journeyStopActive: 'bg-rose-600 text-white border-rose-700 ring-2 ring-rose-400/40 shadow-sm',
    journeyStopDone: 'bg-rose-50 text-rose-900 border-rose-300 hover:bg-rose-100',
    journeyProgressFill: 'bg-gradient-to-r from-rose-500 to-orange-500',
    journeyBatonText: 'text-rose-800',
    loungeCardV2: 'border-2 border-rose-200 shadow-lg shadow-rose-900/5',
    loungeTransportV2: 'border-rose-200 bg-gradient-to-b from-rose-50/55 to-stone-50',
    songReadyPanelV2: 'border-rose-400 bg-gradient-to-br from-rose-50 via-white to-orange-50/60 shadow-md',
    activeTrackCard: 'bg-rose-50 border-rose-500 text-rose-950',
    activeTrackBadge: 'bg-rose-600 text-white',
    sliderAccent: 'accent-rose-600',
  },
  studio: {
    id: 'studio',
    name: 'Creative Studio',
    subtitle: 'Royal indigo, cool mist & violet',
    swatches: ['#4f46e5', '#e0e7ff', '#312e81'],
    swatchClasses: ['bg-indigo-600', 'bg-indigo-100', 'bg-indigo-950'],
    pageBgV1: 'bg-[#f4f5fb]',
    pageBgV2: 'bg-gradient-to-b from-indigo-50/80 via-[#f8f9fe] to-slate-100',
    loungeBgV1: 'bg-[#f4f5fb]',
    loungeBgV2: 'bg-gradient-to-b from-indigo-50/80 via-[#f8f9fe] to-slate-100',
    headerNavActive: 'text-indigo-700 font-bold border-b-2 border-indigo-600',
    batonText: 'font-semibold text-indigo-800',
    v1TurnStrip: 'border-indigo-200 bg-indigo-50/75',
    v1TurnStripTitle: 'text-indigo-900',
    v1TurnButton: 'border-indigo-300 bg-white hover:bg-indigo-100 text-indigo-900',
    introCardV2: 'border-2 border-indigo-200/90 shadow-lg shadow-indigo-900/5',
    studioCardV2: 'bg-white border-2 border-indigo-200/90 shadow-md shadow-indigo-900/5',
    companionStripV2: 'border-indigo-200 bg-indigo-50/50',
    eyebrowText: 'text-indigo-700',
    iconAccent: 'text-indigo-700',
    primaryBtn: 'bg-indigo-600 hover:bg-indigo-700',
    primaryBtnV2: 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700',
    readyBtn: 'bg-emerald-600 hover:bg-emerald-700',
    selectedCard: 'bg-indigo-50 border-indigo-500 text-indigo-950 ring-2 ring-indigo-500/20',
    selectedSolidBtn: 'bg-indigo-600 border-indigo-700 text-white shadow-xs',
    selectedTagChip: 'bg-indigo-100 border-indigo-500 text-indigo-950',
    inputFocus: 'focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20',
    journeyShell: 'border-2 border-indigo-200 shadow-md shadow-indigo-900/5',
    journeyHeaderBg: 'bg-gradient-to-r from-indigo-50/90 via-violet-50/50 to-indigo-50/80 border-b border-indigo-200/80',
    journeyTitleAccent: 'text-indigo-700',
    journeyStopActive: 'bg-indigo-600 text-white border-indigo-700 ring-2 ring-indigo-400/40 shadow-sm',
    journeyStopDone: 'bg-indigo-50 text-indigo-900 border-indigo-300 hover:bg-indigo-100',
    journeyProgressFill: 'bg-gradient-to-r from-indigo-500 to-violet-500',
    journeyBatonText: 'text-indigo-800',
    loungeCardV2: 'border-2 border-indigo-200 shadow-lg shadow-indigo-900/5',
    loungeTransportV2: 'border-indigo-200 bg-gradient-to-b from-indigo-50/55 to-slate-50',
    songReadyPanelV2: 'border-indigo-400 bg-gradient-to-br from-indigo-50 via-white to-violet-50/60 shadow-md',
    activeTrackCard: 'bg-indigo-50 border-indigo-500 text-indigo-950',
    activeTrackBadge: 'bg-indigo-600 text-white',
    sliderAccent: 'accent-indigo-600',
  },
};

export function resolveUiTheme(theme?: string | null): UiThemeConfig {
  if (theme === 'ocean' || theme === 'sunset' || theme === 'studio' || theme === 'storybook') {
    return UI_THEMES[theme];
  }
  return UI_THEMES.storybook;
}
