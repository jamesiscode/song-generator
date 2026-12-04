export type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type StudentClass = '3A' | '3B' | '3C' | '3D' | '3E';

export type SongTempo = 'slow' | 'medium' | 'fast';

export interface SongFormData {
  studentClass: StudentClass;
  groupName: string;
  groupSize: number;
  studentNames: string[];
  groupMembers: string;
  character: string;
  setting: string;
  feeling: string;
  instruments: string[];
  genre: string;
  tempo: SongTempo;
  action: string;
  adjective: string;
  vocalStyle: string;
  detail: string;
  storyHook: string;
  songTitle: string;
}

export interface GeneratedAudioResult {
  audioUrl: string;
  mimeType: string;
  fileExtension: 'wav' | 'mp3';
  source: 'browser-test' | 'lyria-ai';
  summary: string;
}

export const CLASS_OPTIONS: StudentClass[] = ['3A', '3B', '3C', '3D', '3E'];

export const GROUP_SIZE_OPTIONS = [1, 2, 3, 4, 5, 6] as const;

export const STUDENT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export const GROUP_OPTIONS_3A = [
  'Group A',
  'Group B',
  'Group C',
  'Group D',
  'Group E',
  'Group F',
  'Group G',
  'Group H',
] as const;

export const GROUP_OPTIONS_3B_TO_3E = [
  'Group 1',
  'Group 2',
  'Group 3',
  'Group 4',
  'Group 5',
  'Group 6',
  'Group 7',
  'Group 8',
  'Group 9',
] as const;

export function getGroupOptionsForClass(studentClass: StudentClass): readonly string[] {
  return studentClass === '3A' ? GROUP_OPTIONS_3A : GROUP_OPTIONS_3B_TO_3E;
}

export interface TurnTaskDefinition {
  turnIndex: number;
  wizardStep: WizardStep;
  subTask:
    | 'group_setup'
    | 'character_setting'
    | 'mood_gate'
    | 'instruments'
    | 'genre_speed_gate'
    | 'action_word'
    | 'vocal_gate'
    | 'detail_hook'
    | 'title_gate'
    | 'lyric_verse'
    | 'lyric_chorus'
    | 'lyric_outro_create'
    | 'final_share';
  title: string;
  instruction: string;
}

export const TURN_TASKS: readonly TurnTaskDefinition[] = [
  {
    turnIndex: 0,
    wizardStep: 1,
    subTask: 'group_setup',
    title: 'Pick Class, Group & Teammate Names',
    instruction: 'Choose your class, select your group, type everyone’s names, and enter Teacher Password 1.',
  },
  {
    turnIndex: 1,
    wizardStep: 2,
    subTask: 'character_setting',
    title: 'Choose Character & Story Place',
    instruction: 'Pick which Bremen character your song is about and where the scene happens.',
  },
  {
    turnIndex: 2,
    wizardStep: 2,
    subTask: 'mood_gate',
    title: 'Choose Song Mood & Unlock Part 3',
    instruction: 'Choose how listeners should feel, then enter Teacher Password 2.',
  },
  {
    turnIndex: 3,
    wizardStep: 3,
    subTask: 'instruments',
    title: 'Pick Up to 3 Instruments',
    instruction: 'Tap the speaker icons to preview sounds and pick up to 3 instruments for your band.',
  },
  {
    turnIndex: 4,
    wizardStep: 3,
    subTask: 'genre_speed_gate',
    title: 'Pick Genre, Speed & Unlock Part 4',
    instruction: 'Preview the music style, pick the speed, and enter Teacher Password 3.',
  },
  {
    turnIndex: 5,
    wizardStep: 4,
    subTask: 'action_word',
    title: 'Choose Action & Describing Word',
    instruction: 'Pick a strong action verb and a colourful adjective for your character.',
  },
  {
    turnIndex: 6,
    wizardStep: 4,
    subTask: 'vocal_gate',
    title: 'Pick Singing Voice & Unlock Part 5',
    instruction: 'Choose who sings your song, then enter Teacher Password 4.',
  },
  {
    turnIndex: 7,
    wizardStep: 5,
    subTask: 'detail_hook',
    title: 'Add Favourite Activity & Chorus Hook',
    instruction: 'Tell what your character loves doing and pick a special chorus message.',
  },
  {
    turnIndex: 8,
    wizardStep: 5,
    subTask: 'title_gate',
    title: 'Name Your Song & Open Lyric Studio',
    instruction: 'Pick or type a Song Title, then enter Teacher Password 5.',
  },
  {
    turnIndex: 9,
    wizardStep: 6,
    subTask: 'lyric_verse',
    title: 'Develop the [Verse] Lyrics',
    instruction: 'Shape the 4 opening verse lines using the Rhyme Helper or Story Draft.',
  },
  {
    turnIndex: 10,
    wizardStep: 6,
    subTask: 'lyric_chorus',
    title: 'Develop the [Chorus] Lyrics',
    instruction: 'Make the main chorus super catchy so the whole class can sing along!',
  },
  {
    turnIndex: 11,
    wizardStep: 6,
    subTask: 'lyric_outro_create',
    title: 'Finish [Outro] & Create 30s Song',
    instruction: 'Check the ending lines, read the song aloud, and create your final 30s audio track.',
  },
  {
    turnIndex: 12,
    wizardStep: 7,
    subTask: 'final_share',
    title: 'Listen, Save & Share on Padlet',
    instruction: 'Play your final 30-second song together, save it to Cloud, and post on Padlet!',
  },
] as const;

export const CHARACTER_OPTIONS = [
  { value: 'Donkey', label: 'Donkey', hint: 'Hardworking & wants to play music' },
  { value: 'Dog', label: 'Dog', hint: 'Loyal friend with a big loud bark' },
  { value: 'Cat', label: 'Cat', hint: 'Clever hunter who loves night tunes' },
  { value: 'Rooster', label: 'Rooster', hint: 'Proud singer who wakes the farm' },
  { value: 'Bremen Band', label: 'The Bremen Band', hint: 'All 4 animal friends together' },
  { value: 'Robber', label: 'Robber', hint: 'Sneaky thief in the forest cottage' },
  { value: 'Farmer', label: 'Farmer', hint: 'Busy owner working on the farm' },
  { value: 'Master', label: 'Master', hint: 'Strict owner back at home' },
  { value: 'Mistress', label: 'Mistress', hint: 'House owner who gets a big fright' },
] as const;

export const SETTING_OPTIONS = [
  { value: 'On the Sunny Farm', label: 'On the Sunny Farm', hint: 'Morning light at the start of the story' },
  { value: 'On the Road to Bremen', label: 'On the Road to Bremen', hint: 'Marching along together with big dreams' },
  { value: 'In the Dark Forest', label: 'In the Dark Forest', hint: 'Tiptoeing under tall trees at night' },
  { value: 'At the Robbers Cottage', label: "At the Robbers' Cottage", hint: 'Peeking through the glowing window' },
  { value: 'On Stage in Bremen', label: 'On Stage in Bremen', hint: 'Performing as famous town musicians' },
] as const;

export const FEELING_OPTIONS = [
  { value: 'Happy', label: 'Happy', hint: 'Bright, sunny & bouncy' },
  { value: 'Joyful', label: 'Joyful', hint: 'Party sparkle & celebration' },
  { value: 'Brave', label: 'Brave', hint: 'Strong, bold & fearless' },
  { value: 'Funny', label: 'Funny', hint: 'Silly, cheeky & playful' },
  { value: 'Magical', label: 'Magical', hint: 'Dreamy & full of wonder' },
  { value: 'Scared', label: 'Scared', hint: 'Spooky & tiptoeing' },
  { value: 'Angry', label: 'Angry', hint: 'Loud & dramatic' },
  { value: 'Sad', label: 'Sad', hint: 'Soft, slow & gentle' },
] as const;

export const INSTRUMENT_OPTIONS = [
  { value: 'piano', label: 'Piano', role: 'Melody & Chords', desc: 'Warm classic keys' },
  { value: 'acoustic guitar', label: 'Acoustic Guitar', role: 'Chords', desc: 'Gentle wooden strums' },
  { value: 'electric guitar', label: 'Electric Guitar', role: 'Riffs', desc: 'Bold rock power' },
  { value: 'drums', label: 'Drum Kit', role: 'Beat', desc: 'Punchy kick & snare' },
  { value: 'ukulele', label: 'Ukulele', role: 'Chords', desc: 'Sunny happy strums' },
  { value: 'xylophone', label: 'Xylophone', role: 'Melody', desc: 'Bright bell-like notes' },
  { value: 'violin', label: 'Violin', role: 'Melody', desc: 'Sweet singing strings' },
  { value: 'flute', label: 'Flute', role: 'Melody', desc: 'Airy woodland notes' },
  { value: 'trumpet', label: 'Trumpet', role: 'Brass', desc: 'Big parade fanfare' },
  { value: 'bass guitar', label: 'Bass Guitar', role: 'Groove', desc: 'Deep bouncy rhythm' },
  { value: 'synthesizer', label: 'Synthesizer', role: 'Synth', desc: 'Modern sparkly sound' },
  { value: 'tambourine', label: 'Tambourine', role: 'Rhythm', desc: 'Festive shakes & claps' },
] as const;

export const GENRE_OPTIONS = [
  {
    value: 'pop',
    label: 'Pop',
    desc: 'Catchy sing-along chorus with bright claps',
    bpm: 116,
    lyriaStyle: 'upbeat modern children-friendly pop with crisp claps, bright major chords, and a super catchy hook',
  },
  {
    value: 'K-Pop',
    label: 'K-Pop',
    desc: 'High-energy dance beat, synth hooks & group chant',
    bpm: 124,
    lyriaStyle: 'polished K-pop dance-pop with punchy four-on-the-floor beat, sparkling synth riffs, and energetic group chorus',
  },
  {
    value: 'Canto Pop',
    label: 'Canto Pop',
    desc: 'Heartfelt Hong Kong melody with soaring piano & strings',
    bpm: 94,
    lyriaStyle: 'warm classic Hong Kong Cantopop melody with expressive piano arpeggios, lush strings, and emotional chorus lift',
  },
  {
    value: 'Disney style',
    label: 'Musical Theatre (Disney)',
    desc: 'Big storytelling orchestra & magical showstopper chorus',
    bpm: 108,
    lyriaStyle: 'Broadway and animated musical theatre style with theatrical brass swells, sweeping strings, and joyful storybook chorus',
  },
  {
    value: 'rock',
    label: 'Rock',
    desc: 'Crunchy guitars, crashing drums & stadium energy',
    bpm: 128,
    lyriaStyle: 'energetic kid-friendly pop-rock with driving guitar riffs, punchy live drums, and anthemic gang-vocal chorus',
  },
  {
    value: 'hip-hop',
    label: 'Hip-Hop / Rap',
    desc: 'Bouncy boom-bap groove & rhythmic spoken flow',
    bpm: 96,
    lyriaStyle: 'clean playful old-school hip-hop beat with bouncy bassline, crisp snare groove, and rhythmic kid-friendly rap-sing flow',
  },
  {
    value: 'country',
    label: 'Country / Folk',
    desc: 'Cheerful campfire strumming down the dusty road',
    bpm: 112,
    lyriaStyle: 'warm upbeat country-folk with bright acoustic strumming, boom-chick rhythm, and friendly sing-along feel',
  },
  {
    value: 'electronic dance',
    label: 'Electronic Dance (EDM)',
    desc: 'Pulsing dance-floor kick & sparkling synth drop',
    bpm: 126,
    lyriaStyle: 'bright festival-style kid-friendly EDM with uplifting synth chords, steady kick drum, and joyful dance drop',
  },
  {
    value: 'reggae',
    label: 'Reggae / Island',
    desc: 'Sunny off-beat chords & relaxed happy bounce',
    bpm: 92,
    lyriaStyle: 'sunny cheerful island reggae with crisp off-beat chord skanks, warm round bassline, and laid-back tropical groove',
  },
  {
    value: 'marching band',
    label: 'Marching Band',
    desc: 'Proud parade snare cadence & bold brass fanfare',
    bpm: 118,
    lyriaStyle: 'proud celebratory town parade marching band with crisp snare cadence, triumphant brass fanfare, and steady march beat',
  },
  {
    value: 'jazz',
    label: 'Jazz / Swing',
    desc: 'Playful bouncy swing rhythm & walking bass',
    bpm: 114,
    lyriaStyle: 'playful upbeat swing jazz with bouncy walking bass, snappy ride rhythm, and cheerful brass or piano licks',
  },
  {
    value: 'nursery rhyme',
    label: 'Sing-Along Rhyme',
    desc: 'Sweet, clear melody easy for the whole class to sing',
    bpm: 98,
    lyriaStyle: 'bright playful classroom sing-along song with clear bells/xylophone melody and easy-to-follow joyful rhythm',
  },
] as const;

export const TEMPO_OPTIONS: ReadonlyArray<{ value: SongTempo; label: string; hint: string; multiplier: number }> = [
  { value: 'slow', label: 'Slow & Gentle', hint: 'Calm storytelling pace', multiplier: 0.84 },
  { value: 'medium', label: 'Medium Groove', hint: 'Steady clap-along speed', multiplier: 1.0 },
  { value: 'fast', label: 'Fast & Bouncy', hint: 'Exciting dance & chase speed', multiplier: 1.16 },
];

export const VOCAL_STYLE_OPTIONS = [
  { value: 'Kids Choir', label: 'Cheerful Kids Choir', hint: 'A happy group of P3 friends singing together' },
  { value: 'Pop Singer', label: 'Clear Solo Singer', hint: 'One bright, expressive lead voice' },
  { value: 'Storyteller', label: 'Musical Storyteller', hint: 'Expressive theatre voice telling the tale' },
  { value: 'Group Chant', label: 'Fun Chant & Rap', hint: 'Rhythmic group shouts and call-and-response' },
  { value: 'Instrumental', label: 'Instrumental Only', hint: 'Pure music with zero singing voices' },
] as const;

export const ACTION_OPTIONS = [
  { value: 'braying', label: 'Braying (like a donkey)', group: 'Animal Sounds' },
  { value: 'barking', label: 'Barking (like a dog)', group: 'Animal Sounds' },
  { value: 'meowing', label: 'Meowing (like a cat)', group: 'Animal Sounds' },
  { value: 'crowing', label: 'Crowing (like a rooster)', group: 'Animal Sounds' },
  { value: 'singing', label: 'Singing loudly', group: 'Music & Fun' },
  { value: 'dancing', label: 'Dancing to the beat', group: 'Music & Fun' },
  { value: 'playing', label: 'Playing music together', group: 'Music & Fun' },
  { value: 'clapping', label: 'Clapping hands', group: 'Music & Fun' },
  { value: 'laughing', label: 'Laughing out loud', group: 'Music & Fun' },
  { value: 'marching', label: 'Marching down the road', group: 'Movement' },
  { value: 'walking', label: 'Walking far away', group: 'Movement' },
  { value: 'running', label: 'Running super fast', group: 'Movement' },
  { value: 'jumping', label: 'Jumping high in the air', group: 'Movement' },
  { value: 'creeping', label: 'Creeping quietly', group: 'Story Actions' },
  { value: 'peeping', label: 'Peeping in the window', group: 'Story Actions' },
  { value: 'feasting', label: 'Feasting at the table', group: 'Story Actions' },
  { value: 'scratching', label: 'Scratching with sharp claws', group: 'Story Actions' },
  { value: 'biting', label: 'Biting like a guard dog', group: 'Story Actions' },
  { value: 'kicking', label: 'Kicking with strong hooves', group: 'Story Actions' },
  { value: 'pecking', label: 'Pecking from above', group: 'Story Actions' },
  { value: 'scaring', label: 'Scaring the robbers away', group: 'Story Actions' },
  { value: 'cheering', label: 'Cheering with friends', group: 'Music & Fun' },
] as const;

export const ADJECTIVE_OPTIONS = [
  'Brave',
  'Musical',
  'Clever',
  'Friendly',
  'Cheerful',
  'Energetic',
  'Loud',
  'Noisy',
  'Silly',
  'Cheeky',
  'Colourful',
  'Sparkly',
  'Fearless',
  'Helpful',
  'Kind',
  'Old',
  'Weary',
  'Hungry',
  'Sneaky',
  'Greedy',
  'Frightened',
  'Fierce',
  'Mighty',
  'Lucky',
] as const;

export const DETAIL_SUGGESTIONS = [
  'playing music with friends',
  'eating crunchy apples',
  'chasing the robbers away',
  'singing under the stars',
  'dancing on the stage',
  'sharing a warm feast',
] as const;

export const HOOK_SUGGESTIONS = [
  'Together we are stronger!',
  'Music makes us brave!',
  'All the way to Bremen Town!',
  'Listen to our band play!',
  'Nobody can stop us now!',
  'Friends forever, shout hooray!',
] as const;

export const RHYME_FAMILIES = [
  { ending: '-ay', words: ['day', 'play', 'way', 'stay', 'hooray', 'away'] },
  { ending: '-ight', words: ['bright', 'night', 'light', 'fright', 'might', 'tonight'] },
  { ending: '-un', words: ['fun', 'sun', 'run', 'everyone', 'begun'] },
  { ending: '-own', words: ['town', 'down', 'sound', 'around', 'found'] },
  { ending: '-ong', words: ['song', 'strong', 'along', 'belong'] },
  { ending: '-ow', words: ['go', 'show', 'glow', 'know', 'slow'] },
  { ending: '-ee', words: ['free', 'see', 'tree', 'be', 'me'] },
  { ending: '-at', words: ['cat', 'hat', 'chat', 'mat', 'that'] },
] as const;

export const PADLET_URL = 'https://padlet.com/ymtcps/bremen';
