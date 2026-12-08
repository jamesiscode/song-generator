import React from 'react';

interface SceneIllustrationProps {
  setting: string;
  className?: string;
}

export const SceneIllustration: React.FC<SceneIllustrationProps> = ({
  setting,
  className = 'w-14 h-12',
}) => {
  if (setting === 'On the Sunny Farm' || setting === 'At the Farm') {
    return (
      <div
        aria-hidden="true"
        className={`${className} rounded-xl overflow-hidden bg-gradient-to-b from-amber-100 to-lime-100 border border-amber-200 flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 64 48" className="w-full h-full">
          <circle cx="50" cy="11" r="6" fill="#FBBF24" />
          <path d="M0 36 Q32 28 64 36 L64 48 L0 48 Z" fill="#84CC16" />
          <path d="M12 24 L26 14 L40 24 L40 40 L12 40 Z" fill="#DC2626" />
          <rect x="21" y="29" width="10" height="11" rx="1" fill="#78350F" />
          <path d="M10 25 L26 12 L42 25" stroke="#FEF3C7" strokeWidth="2.5" fill="none" />
          <circle cx="49" cy="36" r="4" fill="#F59E0B" />
        </svg>
      </div>
    );
  }

  if (setting === 'In the Dark Forest' || setting === 'In the Woods') {
    return (
      <div
        aria-hidden="true"
        className={`${className} rounded-xl overflow-hidden bg-gradient-to-b from-emerald-900 to-teal-800 border border-emerald-700 flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 64 48" className="w-full h-full">
          <circle cx="48" cy="12" r="5" fill="#FEF08A" />
          <polygon points="16,38 25,14 34,38" fill="#065F46" />
          <polygon points="30,38 41,10 52,38" fill="#047857" />
          <polygon points="4,40 13,20 22,40" fill="#064E3B" />
          <path d="M0 38 H64 V48 H0 Z" fill="#022C22" />
          <circle cx="14" cy="15" r="1.4" fill="#FDE047" />
          <circle cx="30" cy="12" r="1.2" fill="#FDE047" />
          <circle cx="56" cy="24" r="1.4" fill="#FDE047" />
        </svg>
      </div>
    );
  }

  if (setting === 'At the Robbers Cottage' || setting === 'At the Robbers House') {
    return (
      <div
        aria-hidden="true"
        className={`${className} rounded-xl overflow-hidden bg-gradient-to-b from-slate-900 to-indigo-950 border border-indigo-800 flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 64 48" className="w-full h-full">
          <circle cx="12" cy="10" r="1.3" fill="#FDE047" />
          <circle cx="52" cy="9" r="1.5" fill="#FDE047" />
          <path d="M16 24 L32 12 L48 24 L48 42 L16 42 Z" fill="#475569" />
          <path d="M13 25 L32 10 L51 25" stroke="#94A3B8" strokeWidth="2.5" fill="none" />
          <rect x="22" y="27" width="8" height="8" rx="1" fill="#FBBF24" />
          <rect x="35" y="29" width="7" height="13" rx="1" fill="#78350F" />
          <path d="M0 40 H64 V48 H0 Z" fill="#1E293B" />
        </svg>
      </div>
    );
  }

  if (setting === 'On Stage in Bremen' || setting === 'In Bremen Town') {
    return (
      <div
        aria-hidden="true"
        className={`${className} rounded-xl overflow-hidden bg-gradient-to-b from-indigo-900 via-purple-800 to-amber-200 border border-indigo-400 flex items-center justify-center shrink-0`}
      >
        <svg viewBox="0 0 64 48" className="w-full h-full">
          <polygon points="14,38 20,16 26,38" fill="#312E81" />
          <polygon points="27,38 34,10 41,38" fill="#4338CA" />
          <polygon points="42,38 48,18 54,38" fill="#3730A3" />
          <rect x="15" y="28" width="38" height="12" fill="#4F46E5" />
          <circle cx="14" cy="10" r="1.4" fill="#FDE047" />
          <circle cx="50" cy="8" r="1.4" fill="#FDE047" />
          <rect x="31" y="29" width="6" height="8" rx="1" fill="#FDE047" />
          <path d="M0 39 H64 V48 H0 Z" fill="#1E1B4B" />
        </svg>
      </div>
    );
  }

  // Default: On the Road to Bremen
  return (
    <div
      aria-hidden="true"
      className={`${className} rounded-xl overflow-hidden bg-gradient-to-b from-sky-200 via-sky-100 to-emerald-200 border border-sky-200 flex items-center justify-center shrink-0`}
    >
      <svg viewBox="0 0 64 48" className="w-full h-full">
        <circle cx="50" cy="11" r="5" fill="#FDE047" />
        <path d="M0 31 Q20 24 38 30 T64 28 L64 48 L0 48 Z" fill="#34D399" />
        <path d="M24 48 Q30 35 37 29 L43 29 Q39 38 44 48 Z" fill="#FDE68A" />
        <circle cx="13" cy="25" r="5" fill="#059669" />
        <rect x="12" y="29" width="2" height="5" fill="#78350F" />
      </svg>
    </div>
  );
};

export function getStoryAtmosphereTheme(setting: string): {
  badgeBg: string;
  accentGradient: string;
  vibeLabel: string;
} {
  switch (setting) {
    case 'On the Sunny Farm':
    case 'At the Farm':
      return {
        badgeBg: 'bg-amber-100 text-amber-900 border-amber-300',
        accentGradient: 'from-amber-50 via-yellow-50/60 to-white',
        vibeLabel: 'Sunny Morning Farm',
      };
    case 'In the Dark Forest':
    case 'In the Woods':
      return {
        badgeBg: 'bg-emerald-100 text-emerald-900 border-emerald-300',
        accentGradient: 'from-emerald-50 via-teal-50/50 to-white',
        vibeLabel: 'Moonlit Whispering Forest',
      };
    case 'At the Robbers Cottage':
    case 'At the Robbers House':
      return {
        badgeBg: 'bg-indigo-100 text-indigo-900 border-indigo-300',
        accentGradient: 'from-indigo-50 via-amber-50/40 to-white',
        vibeLabel: 'Lantern-Lit Robbers Cottage',
      };
    case 'On Stage in Bremen':
    case 'In Bremen Town':
      return {
        badgeBg: 'bg-rose-100 text-rose-900 border-rose-300',
        accentGradient: 'from-rose-50 via-amber-50/60 to-white',
        vibeLabel: 'Bremen Town Festival Stage',
      };
    default:
      return {
        badgeBg: 'bg-sky-100 text-sky-900 border-sky-300',
        accentGradient: 'from-sky-50 via-emerald-50/40 to-white',
        vibeLabel: 'Adventure Road to Bremen',
      };
  }
}
