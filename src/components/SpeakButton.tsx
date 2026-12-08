import React, { useEffect, useId, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';
import type { ClassroomSettings } from '../utils/classroomSettings';
import {
  isReadAloudSupported,
  speakText,
  subscribeSpeechState,
} from '../utils/speechReader';

interface SpeakButtonProps {
  text: string;
  settings: ClassroomSettings;
  label?: string;
  compact?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const SpeakButton: React.FC<SpeakButtonProps> = ({
  text,
  settings,
  label = 'Listen',
  compact = false,
  ariaLabel,
  className = '',
}) => {
  const uniqueId = useId();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const supported = isReadAloudSupported();

  useEffect(() => {
    if (!supported) return;
    return subscribeSpeechState(setActiveKey);
  }, [supported]);

  if (!supported || !text.trim()) return null;

  const isPlaying = activeKey === uniqueId;

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (e.detail > 0) {
      e.currentTarget.blur();
    }
    speakText(uniqueId, text, settings);
  };

  if (compact) {
    return (
      <button
        type="button"
        data-speak-button="true"
        onClick={handleClick}
        aria-label={ariaLabel || (isPlaying ? 'Stop reading' : `Read aloud: ${label}`)}
        title={isPlaying ? 'Stop reading' : 'Read aloud'}
        className={`inline-flex items-center justify-center rounded-lg border transition-colors shrink-0 ${
          isPlaying
            ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100'
            : 'bg-white border-stone-200 text-stone-600 hover:text-emerald-800 hover:bg-emerald-50 hover:border-emerald-300'
        } ${className || 'p-1.5'}`}
      >
        {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      data-speak-button="true"
      onClick={handleClick}
      aria-label={ariaLabel || (isPlaying ? 'Stop reading' : label)}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
        isPlaying
          ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100'
          : 'bg-sky-50/80 border-sky-200 text-sky-900 hover:bg-sky-100'
      } ${className}`}
    >
      {isPlaying ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
      <span>{isPlaying ? 'Stop' : label}</span>
    </button>
  );
};
