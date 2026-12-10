import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { GoogleGenAI as GoogleGenAIType } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

const TEACHER_TABLET_PIN = (process.env.TEACHER_PIN || '1111').trim();

function constantTimeEquals(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function clampField(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

interface FailureBucket {
  count: number;
  resetAt: number;
}

function createFailedAttemptLimiter(maxFailures: number, windowMs: number) {
  const buckets = new Map<string, FailureBucket>();
  const getKey = (req: express.Request) => {
    const fwd = req.headers['x-forwarded-for'];
    const rawIp = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : req.ip;
    return (rawIp || 'unknown').trim();
  };
  return {
    isBlocked(req: express.Request): boolean {
      const key = getKey(req);
      const now = Date.now();
      const bucket = buckets.get(key);
      if (!bucket || now >= bucket.resetAt) {
        if (bucket) buckets.delete(key);
        return false;
      }
      return bucket.count >= maxFailures;
    },
    recordFailure(req: express.Request): void {
      const key = getKey(req);
      const now = Date.now();
      const bucket = buckets.get(key);
      if (!bucket || now >= bucket.resetAt) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
      } else {
        bucket.count += 1;
      }
    },
    clear(req: express.Request): void {
      buckets.delete(getKey(req));
    },
  };
}

const pinLimiter = createFailedAttemptLimiter(12, 10 * 60 * 1000);

function getConfiguredApiKey(): string | null {
  const candidates = [process.env.GEMINI_API_KEY, process.env.API_KEY];
  for (const key of candidates) {
    if (key && key !== 'MY_GEMINI_API_KEY') {
      return key;
    }
  }
  return null;
}

let genAiModulePromise: Promise<typeof import('@google/genai')> | null = null;

function loadGenAi(): Promise<typeof import('@google/genai')> {
  if (!genAiModulePromise) {
    genAiModulePromise = import('@google/genai').catch((err) => {
      genAiModulePromise = null;
      throw err;
    });
  }
  return genAiModulePromise;
}

async function getGeminiClient(apiVersion?: string): Promise<GoogleGenAIType | null> {
  const apiKey = getConfiguredApiKey();
  if (!apiKey) {
    return null;
  }
  const { GoogleGenAI } = await loadGenAi();
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const ALLOWED_TTS_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);

function formatGeminiError(err: unknown): { status: number; message: string; details: string; needsPaidKey: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'Live AI music generation hit a quota limit or needs a paid Gemini API key with Lyria access (Settings > Secrets). Please try again shortly or ask your teacher.',
      details: raw,
      needsPaidKey: true,
    };
  }
  if (lower.includes('403') || lower.includes('permission_denied') || lower.includes('api_key_invalid') || lower.includes('400')) {
    return {
      status: 403,
      message:
        'The Gemini API key could not be verified. Please check your paid Gemini API key in Settings > Secrets.',
      details: raw,
      needsPaidKey: true,
    };
  }
  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      message: `Lyria model not available for this API key or endpoint (${raw}). Check Settings > Secrets.`,
      details: raw,
      needsPaidKey: true,
    };
  }
  return {
    status: 500,
    message: `Could not generate AI audio: ${raw}`,
    details: raw,
    needsPaidKey: false,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/verify-teacher-pin', (req, res) => {
    if (pinLimiter.isBlocked(req)) {
      res.status(429).json({ ok: false, error: 'Too many incorrect teacher PIN attempts. Please try again in 10 minutes or sign in with Google.' });
      return;
    }

    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim().slice(0, 32) : '';
    if (!pin) {
      res.status(400).json({ ok: false, error: 'Please enter the teacher PIN.' });
      return;
    }
    if (constantTimeEquals(pin, TEACHER_TABLET_PIN)) {
      pinLimiter.clear(req);
      res.json({ ok: true });
      return;
    }
    pinLimiter.recordFailure(req);
    res.status(401).json({ ok: false, error: 'Incorrect teacher PIN.' });
  });

  app.post('/api/tts', async (req, res) => {
    const client = await getGeminiClient('v1beta');
    if (!client) {
      res.status(400).json({ error: 'Gemini TTS is not configured.', fallbackToBrowser: true });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const requestedVoice = typeof req.body?.voiceName === 'string' ? req.body.voiceName.trim() : 'Kore';
    const voiceName = ALLOWED_TTS_VOICES.has(requestedVoice) ? requestedVoice : 'Kore';

    if (!rawText) {
      res.status(400).json({ error: 'Text is required.' });
      return;
    }

    const safeText = rawText.slice(0, 1500);

    try {
      const response = await client.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: safeText,
                speechMetadata: {
                  style: 'Warm, friendly, clear primary school teacher reading English naturally to 8-year-old students',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'No TTS audio returned.', fallbackToBrowser: true });
        return;
      }

      res.json({
        audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed.';
      res.status(502).json({ error: message, fallbackToBrowser: true });
    }
  });

  app.post('/api/generate-lyrics', async (req, res) => {
    const ai = await getGeminiClient();
    if (!ai) {
      res.status(400).json({
        error: 'No Gemini API key configured in Settings > Secrets. Use Test Mode for free offline template lyrics.',
      });
      return;
    }

    const body = req.body ?? {};
    const mode = body.mode === 'polish' ? 'polish' : 'draft';
    const currentLyrics = clampField(body.currentLyrics, 5000, '');
    const studentClass = clampField(body.studentClass, 10, '3A');
    const groupName = clampField(body.groupName, 80, 'Our Group');
    const groupMembers = clampField(body.groupMembers, 200, 'Awesome Students');
    const songTitle = clampField(body.songTitle, 120, 'Untitled Song');
    const character = clampField(body.character, 40, 'Dog');
    const setting = clampField(body.setting, 60, 'On the Road to Bremen');
    const feeling = clampField(body.feeling, 40, 'Happy');
    const genre = clampField(body.genre, 40, 'pop');
    const tempo = clampField(body.tempo, 20, 'medium');
    const vocalStyle = clampField(body.vocalStyle, 60, 'Kids Choir');
    const action = clampField(body.action, 40, 'singing');
    const adjective = clampField(body.adjective, 40, 'brave');
    const detail = clampField(body.detail, 200, 'having fun');
    const storyHook = clampField(body.storyHook, 200, 'Together we are stronger!');
    const safeInstruments = Array.isArray(body.instruments)
      ? body.instruments
          .filter((item: unknown): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item: string) => item.trim().slice(0, 40))
          .slice(0, 4)
      : [];

    const instrumentText = safeInstruments.length > 0
      ? safeInstruments.join(', ')
      : 'piano and drums';

    try {
      const systemInstruction = [
        'You are an award-winning children’s songwriter helping Hong Kong Primary 3 students (ages 8-9) write fun, singable English songs about The Town Musicians of Bremen.',
        'Rules you must ALWAYS follow:',
        '1. Use clear, joyful P3-level English vocabulary that 8-year-olds can easily read and sing.',
        '2. Every line MUST have natural musical meter (6 to 9 syllables / 5 to 8 words per line).',
        '3. Use strong, exact end-rhymes (AABB or ABCB) in both the Verse and Chorus — never forced or awkward rhymes.',
        '4. Match the emotional tone, setting, tempo, and genre groove.',
        '5. Follow the exact output format with NO markdown fences, NO bullet points, and NO commentary.',
      ].join('\n');

      const taskInstructions =
        mode === 'polish' && currentLyrics.length > 10
          ? [
              `Improve and polish the student group's draft lyrics below so the rhythm, meter, and rhymes flow naturally for singing, while keeping all of their ideas, character, and special message.`,
              `Keep these exact header lines at the top:`,
              `Song Title: ${songTitle}`,
              `Class: ${studentClass}`,
              `Group: ${groupName}`,
              `Students: ${groupMembers}`,
              ``,
              `Student draft to polish:`,
              currentLyrics.trim(),
              ``,
              `Return ONLY the improved song formatted strictly with:`,
              `Song Title: ${songTitle}`,
              `Class: ${studentClass}`,
              `Group: ${groupName}`,
              `Students: ${groupMembers}`,
              ``,
              `[Verse]`,
              `(4 rhyming, rhythmic lines)`,
              ``,
              `[Chorus]`,
              `(4 super catchy rhyming lines including the hook "${storyHook}")`,
              ``,
              `[Outro]`,
              `(2 short joyful ending lines)`,
            ].join('\n')
          : [
              `Write catchy, original song lyrics using ALL of these student choices:`,
              `- Song Title: ${songTitle}`,
              `- Character: ${adjective} ${character}`,
              `- Story Setting: ${setting}`,
              `- Mood / Feeling: ${feeling}`,
              `- Genre & Pace: ${genre} (${tempo} speed)`,
              `- Instruments: ${instrumentText}`,
              `- Singing Style: ${vocalStyle}`,
              `- Key Action: ${action}`,
              `- Favourite Thing to Do: ${detail}`,
              `- Special Chorus Hook / Message: ${storyHook}`,
              ``,
              `Format strictly as:`,
              `Song Title: ${songTitle}`,
              `Class: ${studentClass}`,
              `Group: ${groupName}`,
              `Students: ${groupMembers}`,
              ``,
              `[Verse]`,
              `(4 rhythmic rhyming lines setting the scene and favourite thing)`,
              ``,
              `[Chorus]`,
              `(4 super catchy rhyming lines with the genre vibe, action, and special hook)`,
              ``,
              `[Outro]`,
              `(2 short punchy sing-along lines mentioning the music/instruments)`,
            ].join('\n');

      const { ThinkingLevel } = await loadGenAi();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: taskInstructions,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const lyrics = (response.text ?? '').trim();
      if (!lyrics) {
        res.status(502).json({ error: 'Model returned empty lyrics.' });
        return;
      }
      res.json({ lyrics });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        details: formatted.details,
        needsPaidKey: formatted.needsPaidKey,
      });
    }
  });

  app.post('/api/generate-song', async (req, res) => {
    const aiBeta = await getGeminiClient('v1beta');
    if (!aiBeta) {
      res.status(400).json({
        error: 'No Gemini API key found in Settings > Secrets.',
        needsPaidKey: true,
      });
      return;
    }

    const musicPrompt = clampField(req.body?.prompt, 2000, '');
    const rawLyrics = clampField(req.body?.lyrics, 5000, '');
    const vocalStyle = clampField(req.body?.vocalStyle, 80, '');

    if (!musicPrompt) {
      res.status(400).json({ error: 'Music prompt is required.' });
      return;
    }

    // Strip metadata header lines so Lyria never tries to sing "Class: 3A" or "Students: ..."
    const cleanLyrics = rawLyrics
      .split('\n')
      .filter((line: string) => !/^(Song Title|Class|Group|Members|Student|Students):/i.test(line.trim()))
      .join('\n')
      .trim();

    const vocalNote = vocalStyle ? `Vocal Direction: ${vocalStyle}.` : '';
    const fullPrompt = [
      `Create a polished 30-second child-friendly primary school song with strong melody, tight rhythm, clear vocals, and joyful production.`,
      `Musical Direction & Instruments: ${musicPrompt}`,
      vocalNote,
      cleanLyrics
        ? `Lyrics to sing clearly with catchy melody:\n${cleanLyrics}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const streamLyria = async (client: GoogleGenAIType) => {
      const responseStream = await client.models.generateContentStream({
        model: 'lyria-3-clip-preview',
        contents: fullPrompt,
      });

      const audioChunks: Buffer[] = [];
      let generatedText = '';
      let mimeType = 'audio/mpeg';

      for await (const chunk of responseStream) {
        const parts = chunk.candidates?.[0]?.content?.parts;
        if (!parts) continue;
        for (const part of parts) {
          if (part.inlineData?.data) {
            if (audioChunks.length === 0 && part.inlineData.mimeType) {
              mimeType = part.inlineData.mimeType;
            }
            audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
          }
          if (part.text) {
            generatedText += part.text;
          }
        }
      }

      return { audioChunks, generatedText, mimeType };
    };

    try {
      let result;
      try {
        result = await streamLyria(aiBeta);
      } catch (betaErr) {
        const raw = betaErr instanceof Error ? betaErr.message : String(betaErr);
        const isNotFound = raw.includes('404') || raw.toLowerCase().includes('not_found');
        const aiAlpha = isNotFound ? await getGeminiClient('v1alpha') : null;
        if (aiAlpha) {
          result = await streamLyria(aiAlpha);
        } else if (
          process.env.API_KEY &&
          process.env.API_KEY !== 'MY_GEMINI_API_KEY' &&
          process.env.API_KEY !== process.env.GEMINI_API_KEY
        ) {
          const { GoogleGenAI } = await loadGenAi();
          const fallbackClient = new GoogleGenAI({
            apiKey: process.env.API_KEY,
            apiVersion: 'v1beta',
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          result = await streamLyria(fallbackClient);
        } else {
          throw betaErr;
        }
      }

      const { audioChunks, generatedText, mimeType } = result;
      if (audioChunks.length === 0) {
        res.status(502).json({ error: 'Lyria did not return any audio data. Please try again.' });
        return;
      }

      const audioBase64 = Buffer.concat(audioChunks).toString('base64');
      res.json({
        audioDataUrl: `data:${mimeType};base64,${audioBase64}`,
        mimeType,
        generatedText: generatedText.trim(),
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        error: formatted.message,
        details: formatted.details,
        needsPaidKey: formatted.needsPaidKey,
      });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  let getViteServer: (() => Promise<import('vite').ViteDevServer>) | null = null;

  if (!isProd) {
    let vitePromise: Promise<import('vite').ViteDevServer> | null = null;
    getViteServer = () => {
      if (!vitePromise) {
        vitePromise = import('vite')
          .then(({ createServer: createViteServer }) =>
            createViteServer({
              server: {
                middlewareMode: true,
                hmr: false,
              },
              appType: 'spa',
            })
          )
          .catch((err) => {
            vitePromise = null;
            throw err;
          });
      }
      return vitePromise;
    };

    app.use(async (req, res, next) => {
      try {
        const vite = await getViteServer!();
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '30d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Song Generator server running on http://localhost:${PORT}`);
    if (getViteServer) {
      setImmediate(() => {
        void getViteServer!().catch((err) => {
          console.error('Failed to initialize Vite middleware:', err);
        });
      });
    }
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
