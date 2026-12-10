import React, { useState } from 'react';
import studioHeroBremen from '../assets/images/studio_hero_bremen_1796377435148.webp';
import charDonkey from '../assets/images/char_donkey_1796377436352.webp';
import charDog from '../assets/images/char_dog_1796377434376.webp';
import charCat from '../assets/images/char_cat_1796377434967.webp';
import charRooster from '../assets/images/char_rooster_1796377435670.webp';
import charRobber from '../assets/images/char_robber_1796711486412.webp';
import charFarmer from '../assets/images/char_farmer_1796711488909.webp';
import charMaster from '../assets/images/char_master_1796711490566.webp';
import charMistress from '../assets/images/char_mistress_1796711489863.webp';
import loungeBremenStage from '../assets/images/lounge_bremen_stage_1796711489869.webp';
import bremenStoryRoad from '../assets/images/bremen_story_road_1796711490657.webp';

export const STUDIO_HERO_IMAGE = studioHeroBremen;
export const LOUNGE_STAGE_IMAGE = loungeBremenStage;
export const STORY_ROAD_IMAGE = bremenStoryRoad;

const CHARACTER_IMAGES: Record<string, string> = {
  Donkey: charDonkey,
  Dog: charDog,
  Cat: charCat,
  Rooster: charRooster,
  'Bremen Band': studioHeroBremen,
  Robber: charRobber,
  Farmer: charFarmer,
  Master: charMaster,
  Mistress: charMistress,
};

// Warm critical first-screen hero assets immediately on module evaluation, then
// warm remaining character portraits & lounge artwork right after first paint.
let assetsWarmed = false;
function warmArtworkCache(): void {
  if (assetsWarmed || typeof window === 'undefined') return;
  assetsWarmed = true;

  const head = document.head;
  if (head) {
    [bremenStoryRoad, studioHeroBremen].forEach((href) => {
      if (!head.querySelector(`link[rel="preload"][href="${href}"]`)) {
        const link = document.createElement('link');
        link.rel = 'preload';
        link.as = 'image';
        link.href = href;
        link.setAttribute('fetchpriority', 'high');
        head.appendChild(link);
      }
    });
  }

  const warmSrc = (src: string) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
  };

  warmSrc(bremenStoryRoad);
  warmSrc(studioHeroBremen);

  const warmRest = () => {
    Object.values(CHARACTER_IMAGES).forEach(warmSrc);
    warmSrc(loungeBremenStage);
  };
  const win = window as Window & { requestIdleCallback?: (cb: () => void) => number };
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(warmRest);
  } else {
    globalThis.setTimeout(warmRest, 250);
  }
}
warmArtworkCache();

interface CharacterVisualProps {
  character: string;
  className?: string;
}

export const CharacterAvatar: React.FC<CharacterVisualProps> = ({ character, className = 'w-14 h-14' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src = CHARACTER_IMAGES[character];

  if (src && !imgFailed) {
    return (
      <div className={`${className} rounded-xl overflow-hidden bg-amber-50/70 border border-slate-200/80 shrink-0`}>
        <img
          src={src}
          alt={character}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  // Bespoke inline SVG fallback if any portrait fails to load
  const accent =
    character === 'Robber'
      ? { bg: 'bg-slate-900', fg: '#F8FAFC', sub: '#F59E0B' }
      : character === 'Farmer'
      ? { bg: 'bg-amber-100', fg: '#78350F', sub: '#059669' }
      : character === 'Master'
      ? { bg: 'bg-sky-100', fg: '#0C4A6E', sub: '#0284C7' }
      : { bg: 'bg-rose-100', fg: '#881337', sub: '#E11D48' };

  return (
    <div
      aria-hidden="true"
      className={`${className} rounded-xl ${accent.bg} border border-slate-200/80 flex items-center justify-center shrink-0`}
    >
      <svg viewBox="0 0 48 48" className="w-8 h-8" fill="none">
        <circle cx="24" cy="18" r="8" fill={accent.fg} opacity="0.9" />
        <path d="M10 40c0-7.732 6.268-14 14-14s14 6.268 14 14" fill={accent.sub} opacity="0.85" />
        {character === 'Robber' && (
          <rect x="15" y="14" width="18" height="5" rx="2.5" fill={accent.sub} />
        )}
        {character === 'Farmer' && (
          <path d="M12 13h24l-4-6H16l-4 6z" fill={accent.sub} />
        )}
      </svg>
    </div>
  );
};
