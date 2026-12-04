import { GENRE_OPTIONS, TEMPO_OPTIONS, type SongFormData } from '../types/song';

export function withArticle(phrase: string, capitalize = false): string {
  const trimmed = phrase.trim();
  const firstLetter = trimmed.charAt(0).toLowerCase();
  const isVowel = ['a', 'e', 'i', 'o', 'u'].includes(firstLetter);
  const article = isVowel ? (capitalize ? 'An' : 'an') : capitalize ? 'A' : 'a';
  return `${article} ${trimmed}`;
}

export function formatList(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function capitalizeFirst(text: string): string {
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function toGerund(verb: string): string {
  if (verb.endsWith('ing')) return verb;
  if (verb === 'run') return 'running';
  if (verb === 'swim') return 'swimming';
  if (verb === 'sit') return 'sitting';
  if (verb === 'nap') return 'napping';
  if (verb === 'chat') return 'chatting';
  if (verb === 'hop') return 'hopping';
  if (verb.endsWith('ie')) return `${verb.slice(0, -2)}ying`;
  if (verb.endsWith('e') && !verb.endsWith('ee')) return `${verb.slice(0, -1)}ing`;
  return `${verb}ing`;
}

/**
 * Normalizes student input from "favourite thing to do" so gerunds, base verbs,
 * "to ..." phrases, and plain nouns all read grammatically in every lyric template.
 */
function normalizeActivityPhrase(rawDetail: string): {
  gerundPhrase: string;
  infinitivePhrase: string;
} {
  let clean = (rawDetail || 'making music with friends').trim().toLowerCase();
  if (clean.startsWith('to ')) {
    clean = clean.slice(3).trim();
  }
  const words = clean.split(/\s+/).filter(Boolean);
  const firstWord = words[0] || 'having';
  const rest = words.slice(1).join(' ');

  if (firstWord.endsWith('ing')) {
    return {
      gerundPhrase: clean,
      infinitivePhrase: clean,
    };
  }

  const commonVerbs = new Set([
    'eat', 'sleep', 'play', 'run', 'jump', 'sing', 'dance', 'read', 'swim',
    'chase', 'nap', 'climb', 'hide', 'cook', 'bake', 'draw', 'fly', 'watch',
    'share', 'march', 'roam', 'find', 'make', 'scare', 'help', 'learn', 'explore',
    'shout', 'clap', 'laugh', 'smile', 'dream', 'travel', 'listen', 'strum',
  ]);

  if (commonVerbs.has(firstWord)) {
    const gerund = toGerund(firstWord);
    const gerundPhrase = rest ? `${gerund} ${rest}` : gerund;
    return {
      gerundPhrase,
      infinitivePhrase: `to ${clean}`,
    };
  }

  return {
    gerundPhrase: `enjoying ${clean}`,
    infinitivePhrase: `to enjoy ${clean}`,
  };
}

const SETTING_LINES: Record<string, string[]> = {
  'On the Sunny Farm': [
    'Out on the sunny farm at break of day,',
    'Across the grassy fields and golden hay,',
  ],
  'On the Road to Bremen': [
    'Down the winding road to Bremen town,',
    'Walking side by side without a frown,',
  ],
  'In the Dark Forest': [
    'Deep inside the quiet forest trees,',
    'Beneath the silver moon and evening breeze,',
  ],
  'At the Robbers Cottage': [
    'Outside the glowing cottage in the night,',
    'Peeking through the window warm and bright,',
  ],
  'On Stage in Bremen': [
    'Standing on the stage in Bremen square,',
    'Spotlights shining brightly everywhere,',
  ],
};

const GENRE_LINES: Record<string, string[]> = {
  pop: [
    'Clap your hands and sing along for',
    'Turn the music up right now for',
    'Everybody jump and cheer for',
  ],
  'Canto Pop': [
    'Under glowing city lights with',
    'Shining bright across the bay with',
    'Singing from the heart tonight with',
  ],
  'K-Pop': [
    "One, two, three, let's dance with",
    'Strike a pose and groove right now with',
    'Feel the superstar rhythm with',
  ],
  'Disney style': [
    'A magical adventure starts for',
    'Wish upon a shining star for',
    'Hear the joyful orchestra for',
  ],
  rock: [
    'Turn the loud guitars way up for',
    'Stomp your feet and rock the stage for',
    'Make some mighty music now for',
  ],
  'hip-hop': [
    'Drop the beat and bounce along with',
    'Check the rhythm, clap the beat for',
    'Hands up high and nod your head for',
  ],
  country: [
    'Strumming down the country road with',
    'Tap your boots and sing along with',
    'Rolling through the sunny hills with',
  ],
  'electronic dance': [
    'Feel the glowing dance-floor beat with',
    'Lights are flashing left and right for',
    'Jump up when the music drops for',
  ],
  reggae: [
    'Feel the sunny island groove with',
    'Swaying to the happy beat with',
    'Smiling in the warm sunshine with',
  ],
  'marching band': [
    'Left, right, left, the parade begins for',
    'Hear the trumpets loud and proud for',
    'Marching through the town today with',
  ],
  jazz: [
    'Snap your fingers to the swing of',
    'Dancing on a jazzy beat with',
    'Hear the cool and bouncy sound of',
  ],
  'nursery rhyme': [
    'Gather round and sing a tune for',
    'Twinkle, sparkle, clap along for',
    'Once upon a happy day came',
  ],
};

type MoodGroup = 'bright' | 'brave' | 'spooky' | 'gentle';

function getMoodGroup(feeling: string): MoodGroup {
  const f = feeling.toLowerCase();
  if (f === 'scared' || f === 'angry') return 'spooky';
  if (f === 'sad') return 'gentle';
  if (f === 'brave') return 'brave';
  return 'bright';
}

function pickRandomIndex(length: number, excludeIndex: number): number {
  if (length <= 1) return 0;
  let idx = Math.floor(Math.random() * length);
  while (idx === excludeIndex) {
    idx = Math.floor(Math.random() * length);
  }
  return idx;
}

export function buildVariedSongText(
  data: SongFormData,
  lastIndices: { verse: number; chorus: number }
): { text: string; verseIndex: number; chorusIndex: number } {
  const groupName = data.groupName.trim() || 'Our Group';
  const groupMembers = data.groupMembers.trim() || 'Awesome Students';
  const songTitle = data.songTitle.trim() || 'Untitled Song';

  const isBand = data.character === 'Bremen Band';
  const characterSubject = isBand ? 'the Bremen Band' : `the ${data.character.toLowerCase()}`;
  const characterName = isBand ? 'Bremen Band' : data.character.toLowerCase();
  const pronounThey = isBand ? 'they' : 'they';

  const feeling = data.feeling.toLowerCase();
  const action = data.action.toLowerCase();
  const adjective = data.adjective.toLowerCase();
  const { gerundPhrase, infinitivePhrase } = normalizeActivityPhrase(data.detail);
  const storyHook = data.storyHook.trim() || 'Together we are stronger!';

  const settingPair = SETTING_LINES[data.setting] ?? SETTING_LINES['On the Road to Bremen'];
  const settingLine = settingPair[Math.floor(Math.random() * settingPair.length)];

  const hooks = GENRE_LINES[data.genre] ?? ['Singing a joyful song for'];
  const specialLine = hooks[Math.floor(Math.random() * hooks.length)];
  const moodGroup = getMoodGroup(data.feeling);

  const instrumentShout =
    data.instruments.length > 0
      ? `Hear the ${formatList(data.instruments.map((i) => i.toLowerCase()))} play,`
      : 'Hear our band begin to play,';

  const verseTemplatesByMood: Record<MoodGroup, string[]> = {
    bright: [
      `${settingLine}\nHere comes ${withArticle(`${adjective} ${characterName}`, false)} ready to play!\nFeeling so ${feeling}, loving ${gerundPhrase},\n${capitalizeFirst(action)} loudly all along the way!`,
      `${settingLine}\nLook at ${characterSubject}, ${adjective} and bright!\n${capitalizeFirst(gerundPhrase)} fills their heart with delight,\nFeeling ${feeling}, ${action} in the sun,\nMaking sweet music for everyone!`,
      `${settingLine}\nMeet ${characterSubject}, so ${adjective} and free,\nFeeling as ${feeling} as anyone can be!\nAll day ${pronounThey} dream of ${gerundPhrase},\n${capitalizeFirst(action)} happily near and far!`,
    ],
    brave: [
      `${settingLine}\n${capitalizeFirst(characterSubject)} stands tall, ${adjective} and bold,\nWith a story waiting to be told!\nFeeling ${feeling}, ${pronounThey} love ${gerundPhrase},\n${capitalizeFirst(action)} forward with head held high!`,
      `${settingLine}\nNothing can stop ${characterSubject} today,\n${capitalizeFirst(adjective)} and ${feeling}, leading the way!\nReady ${infinitivePhrase} without any fear,\n${capitalizeFirst(action)} proudly so all can hear!`,
      `${settingLine}\nHear ${characterSubject}, ${adjective} and strong,\nFeeling so ${feeling} and marching along!\nAlways dreaming of ${gerundPhrase},\n${capitalizeFirst(action)} together beneath the sky!`,
    ],
    spooky: [
      `${settingLine}\nShadows are creeping, look who is there,\n${withArticle(`${adjective} ${characterName}`, true)} with a ${feeling} stare!\nEven when ${gerundPhrase} is on their mind,\n${capitalizeFirst(action)} slowly, what will they find?`,
      `${settingLine}\nListen closely in the quiet night,\n${capitalizeFirst(characterSubject)} feels ${feeling} in the dim moonlight!\nNo time ${infinitivePhrase} right here right now,\n${capitalizeFirst(action)} past the trees somehow!`,
      `${settingLine}\nWho is that ${adjective} ${characterName} creeping near?\nFeeling a little bit ${feeling} out here!\nRemembering ${gerundPhrase} keeps spirits high,\nWhile ${action} softly under the sky!`,
    ],
    gentle: [
      `${settingLine}\n${capitalizeFirst(characterSubject)} walks slowly, ${adjective} and kind,\nWith a ${feeling} feeling deep in their mind.\nMissing the joy of ${gerundPhrase},\n${capitalizeFirst(action)} gently as clouds drift by.`,
      `${settingLine}\nSoftly the music begins to grow,\nFor ${withArticle(`${adjective} ${characterName}`, false)} moving slow.\nFeeling ${feeling}, dreaming of ${gerundPhrase},\n${capitalizeFirst(action)} quietly under the sky.`,
    ],
  };

  const chorusTemplates = [
    `Hey, ${characterName}, go!\n${specialLine} ${characterSubject}!\n${capitalizeFirst(action)} now, ${adjective} and true,\n${storyHook}`,
    `Sing it out loud for ${characterSubject}!\n${specialLine} ${characterSubject}!\nKeep on ${action} all through the day,\n${storyHook}`,
    `Oh, look at ${characterSubject} shine!\n${specialLine} ${characterSubject}!\nSo ${adjective}, ${feeling}, and ready to go,\n${storyHook}`,
    `One, two, three, everybody sing!\n${specialLine} ${characterSubject}!\n${capitalizeFirst(action)} together, side by side,\n${storyHook}`,
  ];

  const outroTemplates = [
    `${instrumentShout}\n${capitalizeFirst(storyHook)}`,
    `${instrumentShout}\n${capitalizeFirst(characterSubject)} steals the show today!`,
  ];

  const verseTemplates = verseTemplatesByMood[moodGroup];
  const verseIndex = pickRandomIndex(verseTemplates.length, lastIndices.verse);
  const chorusIndex = pickRandomIndex(chorusTemplates.length, lastIndices.chorus);
  const outroText = outroTemplates[Math.floor(Math.random() * outroTemplates.length)];

  const lines = [
    `Song Title: ${songTitle}`,
    `Class: ${data.studentClass}`,
    `Group: ${groupName}`,
    `Members: ${groupMembers}`,
    '',
    '[Verse]',
    verseTemplates[verseIndex],
    '',
    '[Chorus]',
    chorusTemplates[chorusIndex],
    '',
    '[Outro]',
    outroText,
  ];

  return {
    text: lines.join('\n'),
    verseIndex,
    chorusIndex,
  };
}

export interface ParsedLyricsSections {
  header: string;
  verse: string;
  chorus: string;
  outro: string;
}

export function parseLyricsSections(fullText: string): ParsedLyricsSections {
  const normalized = fullText.replace(/\r\n/g, '\n');
  const verseIdx = normalized.search(/^\[Verse(?:\s*\d*)?\]/im);
  const chorusIdx = normalized.search(/^\[Chorus(?:\s*\d*)?\]/im);
  const outroIdx = normalized.search(/^\[(?:Outro|Bridge)(?:\s*\d*)?\]/im);

  if (verseIdx === -1 && chorusIdx === -1) {
    return { header: '', verse: normalized.trim(), chorus: '', outro: '' };
  }

  const firstTagIdx = Math.min(
    verseIdx === -1 ? normalized.length : verseIdx,
    chorusIdx === -1 ? normalized.length : chorusIdx,
    outroIdx === -1 ? normalized.length : outroIdx
  );
  const header = normalized.slice(0, firstTagIdx).trim();

  const extractSection = (startIdx: number, nextCandidates: number[]): string => {
    if (startIdx === -1) return '';
    const validNext = nextCandidates.filter((i) => i > startIdx);
    const endIdx = validNext.length > 0 ? Math.min(...validNext) : normalized.length;
    const rawBlock = normalized.slice(startIdx, endIdx);
    return rawBlock.replace(/^\[[^\]]+\]\s*\n?/, '').trim();
  };

  return {
    header,
    verse: extractSection(verseIdx, [chorusIdx, outroIdx]),
    chorus: extractSection(chorusIdx, [verseIdx, outroIdx]),
    outro: extractSection(outroIdx, [verseIdx, chorusIdx]),
  };
}

export function assembleLyricsText(sections: ParsedLyricsSections): string {
  const parts: string[] = [];
  if (sections.header.trim()) {
    parts.push(sections.header.trim());
  }
  if (sections.verse.trim()) {
    parts.push(`[Verse]\n${sections.verse.trim()}`);
  }
  if (sections.chorus.trim()) {
    parts.push(`[Chorus]\n${sections.chorus.trim()}`);
  }
  if (sections.outro.trim()) {
    parts.push(`[Outro]\n${sections.outro.trim()}`);
  }
  return parts.join('\n\n');
}

/**
 * Strips classroom metadata header lines (Song Title:, Class:, Group:, Members:)
 * so Lyria AI only receives actual singable lyrics ([Verse], [Chorus], [Outro]).
 */
export function extractSingableLyrics(fullText: string): string {
  const sections = parseLyricsSections(fullText);
  const parts: string[] = [];
  if (sections.verse) parts.push(`[Verse]\n${sections.verse}`);
  if (sections.chorus) parts.push(`[Chorus]\n${sections.chorus}`);
  if (sections.outro) parts.push(`[Outro]\n${sections.outro}`);
  if (parts.length > 0) return parts.join('\n\n');

  return fullText
    .split('\n')
    .filter((line) => !/^(Song Title|Class|Group|Members):/i.test(line.trim()))
    .join('\n')
    .trim();
}

export function countLineWords(line: string): number {
  return line.trim().split(/\s+/).filter(Boolean).length;
}

export function suggestSongTitles(data: SongFormData): string[] {
  const char = data.character === 'Bremen Band' ? 'Bremen Band' : data.character;
  const adj = capitalizeFirst(data.adjective);
  const act = capitalizeFirst(data.action);
  const feel = data.feeling;
  return [
    `The ${adj} ${char}`,
    `${feel} ${char} on the Road`,
    `${act} to Bremen Town`,
    `${char}'s ${data.genre} Adventure`,
  ];
}

export function buildAiPrompt(data: SongFormData): string {
  const genreInfo = GENRE_OPTIONS.find((g) => g.value === data.genre);
  const tempoInfo = TEMPO_OPTIONS.find((t) => t.value === data.tempo) ?? TEMPO_OPTIONS[1];
  const baseBpm = genreInfo?.bpm ?? 114;
  const effectiveBpm = Math.round(Math.min(156, Math.max(68, baseBpm * tempoInfo.multiplier)));

  const character = data.character === 'Bremen Band' ? 'four animal friends (donkey, dog, cat, rooster)' : data.character.toLowerCase();
  const feeling = data.feeling.toLowerCase();
  const action = data.action.toLowerCase();
  const adjective = data.adjective.toLowerCase();
  const detail = data.detail.trim().toLowerCase() || 'making music with friends';
  const setting = data.setting.toLowerCase();
  const instruments = data.instruments.map((i) => i.toLowerCase());

  const styleDesc = genreInfo?.lyriaStyle ?? `${data.genre} style`;
  const vocalDesc =
    data.vocalStyle === 'Instrumental'
      ? 'Purely instrumental arrangement with zero singing vocals.'
      : data.vocalStyle === 'Kids Choir'
      ? 'Performed by a cheerful, clear children’s choir singing in unison with joyful energy.'
      : data.vocalStyle === 'Group Chant'
      ? 'Performed with energetic kid-friendly group chants, claps, and catchy call-and-response vocals.'
      : data.vocalStyle === 'Storyteller'
      ? 'Performed with expressive theatrical storytelling vocals that bring the fairytale scene alive.'
      : 'Performed by a bright, clear young solo pop singer with catchy chorus harmonies.';

  const instrumentPart =
    instruments.length > 0
      ? `Prominent instruments: ${formatList(instruments)} carrying clear melody, warm chords, and steady groove.`
      : 'Prominent instruments: bright piano and steady drums.';

  return [
    `${withArticle(`${feeling} ${styleDesc}`, true)} at ${effectiveBpm} BPM (${tempoInfo.label.toLowerCase()} pace).`,
    `Story scene: ${withArticle(`${adjective} ${character}`, false)} ${setting}, ${action} and ${detail}.`,
    instrumentPart,
    vocalDesc,
    `Clean, radio-ready primary school production with a distinct verse building into an unforgettable sing-along chorus.`,
  ].join(' ');
}

function copyViaExecCommand(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const tempTextArea = document.createElement('textarea');
  tempTextArea.value = text;
  tempTextArea.setAttribute('readonly', '');
  tempTextArea.style.position = 'fixed';
  tempTextArea.style.left = '-9999px';
  tempTextArea.style.opacity = '0';
  document.body.appendChild(tempTextArea);

  const previousSelection = document.activeElement as HTMLElement | null;
  tempTextArea.focus();
  tempTextArea.select();
  tempTextArea.setSelectionRange(0, tempTextArea.value.length);

  let successful = false;
  try {
    successful = document.execCommand('copy');
  } catch {
    successful = false;
  }

  document.body.removeChild(tempTextArea);
  if (previousSelection && typeof previousSelection.focus === 'function') {
    previousSelection.focus();
  }
  return successful;
}

export function copySyncWithFallback(text: string): boolean {
  const syncOk = copyViaExecCommand(text);
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(text).catch(() => {});
  }
  return syncOk;
}

export async function copyToClipboardWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  return copyViaExecCommand(text);
}
