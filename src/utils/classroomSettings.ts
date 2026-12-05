export interface ClassroomSettings {
  allowNewStoryDraft: boolean;
  ttsVoiceURI: string;
  ttsRate: number;
}

const SETTINGS_STORAGE_KEY = 'ymtcps_teacher_settings_v1';

export const DEFAULT_CLASSROOM_SETTINGS: ClassroomSettings = {
  allowNewStoryDraft: false,
  ttsVoiceURI: '',
  ttsRate: 0.92,
};

export function loadClassroomSettings(): ClassroomSettings {
  if (typeof window === 'undefined') return DEFAULT_CLASSROOM_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_CLASSROOM_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ClassroomSettings>;
    return {
      allowNewStoryDraft:
        typeof parsed.allowNewStoryDraft === 'boolean' ? parsed.allowNewStoryDraft : false,
      ttsVoiceURI: typeof parsed.ttsVoiceURI === 'string' ? parsed.ttsVoiceURI : '',
      ttsRate:
        typeof parsed.ttsRate === 'number' && parsed.ttsRate >= 0.6 && parsed.ttsRate <= 1.4
          ? parsed.ttsRate
          : 0.92,
    };
  } catch {
    return DEFAULT_CLASSROOM_SETTINGS;
  }
}

export function saveClassroomSettings(next: ClassroomSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage issues
  }
}
