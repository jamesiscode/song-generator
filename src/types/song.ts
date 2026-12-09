export type WizardStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type StudentClass = '3A' | '3B' | '3C' | '3D' | '3E';

export type SongTempo = 'slow' | 'medium' | 'fast';

export interface SongFormData {
  studentClass: StudentClass | '';
  groupName: string;
  groupSize: number;
  studentNames: string[];
  groupMembers: string;
  character: string;
  setting: string;
  feeling: string;
  instruments: string[];
  genre: string;
  tempo: SongTempo | '';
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

export function getGroupOptionsForClass(studentClass: StudentClass | ''): readonly string[] {
  if (!studentClass) return [];
  return studentClass === '3A' ? GROUP_OPTIONS_3A : GROUP_OPTIONS_3B_TO_3E;
}

export interface TurnTaskDefinition {
  turnIndex: number;
  wizardStep: WizardStep;
  subTask:
    | 'group_setup'
    | 'story_scene_mood'
    | 'band_style_speed'
    | 'words_and_voice'
    | 'details_and_title'
    | 'lyric_studio'
    | 'padlet_share'
    | 'listen_song';
  title: string;
  instruction: string;
}

export const TURN_TASKS: readonly TurnTaskDefinition[] = [
  {
    turnIndex: 0,
    wizardStep: 1,
    subTask: 'group_setup',
    title: 'Pick Class, Group & Teammate Names',
    instruction: 'Choose your class, select your group, type everyone’s names, and ask your teacher to unlock Part 2!',
  },
  {
    turnIndex: 1,
    wizardStep: 2,
    subTask: 'story_scene_mood',
    title: 'Choose Character, Story Place & Mood',
    instruction: 'Pick which Bremen character your song is about, where the scene happens, how listeners should feel, and ask your teacher to unlock Part 3!',
  },
  {
    turnIndex: 2,
    wizardStep: 3,
    subTask: 'band_style_speed',
    title: 'Pick Instruments, Genre & Speed',
    instruction: 'Pick up to 4 instruments, choose a musical genre and a speed, then ask your teacher to unlock Part 4!',
  },
  {
    turnIndex: 3,
    wizardStep: 4,
    subTask: 'words_and_voice',
    title: 'Choose Action, Describing Word & Singing Voice',
    instruction: 'Pick a strong action verb, a colourful adjective, and who sings your song, then ask your teacher to unlock Part 5!',
  },
  {
    turnIndex: 4,
    wizardStep: 5,
    subTask: 'details_and_title',
    title: 'Add Activity, Chorus Hook & Song Title',
    instruction: 'Tell what your character loves doing, pick a chorus hook, choose a song title, and ask your teacher to unlock the Lyric Studio!',
  },
  {
    turnIndex: 5,
    wizardStep: 6,
    subTask: 'lyric_studio',
    title: 'Shape Your Song Lyrics & Submit to Teacher',
    instruction: 'Edit your song lyrics together, click Done Editing, then submit your song to your teacher to create the music!',
  },
  {
    turnIndex: 6,
    wizardStep: 7,
    subTask: 'padlet_share',
    title: 'Post on Padlet & Unlock Your Song',
    instruction: 'Copy and post your lyrics and prompt onto Padlet, confirm your post, and ask your teacher to unlock Part 8 so you can hear your song!',
  },
  {
    turnIndex: 7,
    wizardStep: 8,
    subTask: 'listen_song',
    title: 'Listen to Your Finished Song',
    instruction: 'Listen to your group’s 30-second Bremen song together and celebrate!',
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
  { value: 'Mistress', label: 'Mistress', hint: 'Owner the animal left behind' },
] as const;

export const SETTING_OPTIONS = [
  { value: 'On the Sunny Farm', label: 'On the Sunny Farm', hint: 'Morning light at the start of the story' },
  { value: 'On the Road to Bremen', label: 'On the Road to Bremen', hint: 'Marching along together with big dreams' },
  { value: 'In the Dark Forest', label: 'In the Dark Forest', hint: 'Tiptoeing under tall trees at night' },
  { value: 'At the Robbers Cottage', label: "At the Robbers' Cottage", hint: 'Peeking through the glowing window' },
  { value: 'On Stage in Bremen', label: 'On Stage in Bremen', hint: 'Performing as famous town musicians' },
] as const;

export function formatSettingLabel(setting: string): string {
  if (!setting) return '';
  return SETTING_OPTIONS.find((opt) => opt.value === setting)?.label ?? setting;
}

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

export interface VocalStyleOption {
  value: string;
  label: string;
  hint: string;
  lyriaDesc: string;
}

export const VOCAL_STYLE_OPTIONS: readonly VocalStyleOption[] = [
  {
    value: 'Character Solo',
    label: 'Character Solo Singer',
    hint: 'One bright expressive voice singing in character',
    lyriaDesc: 'Performed by a clear, charismatic lead vocalist singing right inside the character’s story.',
  },
  {
    value: 'Bremen Animal Quartet',
    label: 'Bremen Animal Quartet',
    hint: 'Donkey, Dog, Cat & Rooster singing in 4-part harmony',
    lyriaDesc: 'Performed by four lively animal-band voices trading lines and joining in joyful harmony.',
  },
  {
    value: 'Kids Choir',
    label: 'Cheerful P3 Kids Choir',
    hint: 'A happy group of classmates singing together',
    lyriaDesc: 'Performed by a cheerful, clear children’s choir singing in unison with bright energy.',
  },
  {
    value: 'Musical Theatre Duet',
    label: 'Musical Theatre Duet',
    hint: 'Two storybook singers acting out the scene together',
    lyriaDesc: 'Performed as a lively two-voice Broadway musical theatre duet acting out the scene.',
  },
  {
    value: 'Town Parade Chorus',
    label: 'Town Parade Chorus',
    hint: 'Big celebratory group voices made for a Bremen stage',
    lyriaDesc: 'Performed by a bold, celebratory town festival chorus with triumphant chorus lift.',
  },
  {
    value: 'Group Chant',
    label: 'Rhythm Chant & Call-Response',
    hint: 'Playful rhythmic shouts, claps, and group echoes',
    lyriaDesc: 'Performed with energetic kid-friendly group chants, claps, and catchy call-and-response vocals.',
  },
  {
    value: 'Storyteller',
    label: 'Warm Fairytale Storyteller',
    hint: 'Expressive narrator voice singing the whole adventure',
    lyriaDesc: 'Performed by a warm, expressive storybook narrator voice that brings the scene alive.',
  },
] as const;

const CHARACTER_VOCAL_CUSTOMIZATIONS: Record<
  string,
  { soloLabel: string; soloHint: string; soloLyria: string }
> = {
  Donkey: {
    soloLabel: 'Donkey’s Brave Solo Voice',
    soloHint: 'Steady, warm lead voice dreaming of playing in Bremen',
    soloLyria: 'Performed by a warm, determined young solo singer portraying the hardworking donkey heading to Bremen.',
  },
  Dog: {
    soloLabel: 'Dog’s Friendly Big Voice',
    soloHint: 'Bold, loyal lead singer with playful bounce',
    soloLyria: 'Performed by an upbeat, loyal young lead vocalist portraying the cheerful hound dog.',
  },
  Cat: {
    soloLabel: 'Cat’s Smooth Midnight Voice',
    soloHint: 'Clever, silky singer made for sneaky night tunes',
    soloLyria: 'Performed by a clever, smooth solo singer portraying the bright-eyed cat singing through the night.',
  },
  Rooster: {
    soloLabel: 'Rooster’s High Morning Solo',
    soloHint: 'Bright, soaring show-off voice that wakes the whole town',
    soloLyria: 'Performed by a bright, soaring young soloist with proud cock-a-doodle-doo energy.',
  },
  'Bremen Band': {
    soloLabel: 'Four Friends Band Lead & Backing',
    soloHint: 'Lead band singer backed by the whole animal troupe',
    soloLyria: 'Performed by an energetic young band leader backed by Donkey, Dog, Cat, and Rooster harmonies.',
  },
  Robber: {
    soloLabel: 'Sneaky Robber Lead Singer',
    soloHint: 'Cheeky, dramatic voice from the forest hideout',
    soloLyria: 'Performed by a playful, cheeky pantomime-style villain singer from the forest cottage.',
  },
  Farmer: {
    soloLabel: 'Farmer’s Barn-Dance Lead Voice',
    soloHint: 'Hearty, cheerful countryside singer out on the farm',
    soloLyria: 'Performed by a hearty, cheerful folk-style solo singer on the sunny farm.',
  },
  Master: {
    soloLabel: 'Master’s Dramatic Solo Voice',
    soloHint: 'Big, booming theatrical voice from back home',
    soloLyria: 'Performed by a bold, dramatic storybook solo voice with clear enunciation.',
  },
  Mistress: {
    soloLabel: 'Mistress’s Expressive Voice',
    soloHint: 'Clear, lively storytelling voice full of big surprises',
    soloLyria: 'Performed by a bright, expressive theatrical singer full of dramatic surprise.',
  },
};

export function getVocalStyleOptions(character: string, setting: string): VocalStyleOption[] {
  const charMeta = CHARACTER_VOCAL_CUSTOMIZATIONS[character];
  const settingDisplay = formatSettingLabel(setting) || 'On the Road to Bremen';
  const settingLower = settingDisplay.toLowerCase();

  return VOCAL_STYLE_OPTIONS.map((opt) => {
    if (opt.value === 'Character Solo' && charMeta) {
      return {
        value: 'Character Solo',
        label: charMeta.soloLabel,
        hint: `${charMeta.soloHint} (${formatSettingLabel(setting) || 'Bremen'})`,
        lyriaDesc: `${charMeta.soloLyria} Set ${settingLower}.`,
      };
    }
    if (opt.value === 'Musical Theatre Duet') {
      const charDisplay = character === 'Bremen Band' ? 'the Bremen friends' : `the ${character.toLowerCase()}`;
      return {
        ...opt,
        hint: `Two expressive singers acting with ${charDisplay} ${settingLower}`,
        lyriaDesc: `${opt.lyriaDesc} Scene features ${charDisplay} ${settingLower}.`,
      };
    }
    if (opt.value === 'Group Chant' && (character === 'Robber' || setting.includes('Robbers') || setting.includes('Forest'))) {
      return {
        ...opt,
        label: 'Sneaky Forest & Cottage Chant',
        hint: 'Cheeky whispered echoes, claps, and bold group shouts!',
        lyriaDesc: 'Performed with playful sneaky whispers, clapping call-and-response chants, and energetic chorus shouts.',
      };
    }
    if (opt.value === 'Town Parade Chorus' && (setting.includes('Stage') || setting.includes('Road'))) {
      return {
        ...opt,
        label: 'Bremen Town Stage Chorus',
        hint: 'Big cheering festival crowd singing your chorus loud and proud',
        lyriaDesc: 'Performed by a big triumphant town-square festival chorus ready for stage applause.',
      };
    }
    return opt;
  });
}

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
