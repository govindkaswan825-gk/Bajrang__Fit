import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VOICES = new Set(['Charon', 'Fenrir', 'Puck', 'Orus', 'Zephyr']);

// Dedicated v1beta client for Gemini 3.8 TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    timeout: 60_000,
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Simple bounded in-memory cache so re-previews and exports are instant
const ttsCache = new Map<string, Buffer>();
const MAX_CACHE_ENTRIES = 64;

function setCachedAudio(key: string, buffer: Buffer) {
  if (ttsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey) ttsCache.delete(oldestKey);
  }
  ttsCache.set(key, buffer);
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function synthesizeSpeechWithRetry(
  text: string,
  voice: string,
  style: string,
  maxAttempts = 3,
): Promise<Buffer> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'hi-IN',
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        throw new Error(
          `No audio returned from TTS model (status: ${interaction.status ?? 'unknown'})`,
        );
      }

      return Buffer.from(audio.data, 'base64');
    } catch (err) {
      lastError = err;
      const errMessage = err instanceof Error ? err.message : String(err);
      const isTransient =
        errMessage.includes('429') ||
        errMessage.includes('503') ||
        errMessage.includes('500') ||
        errMessage.includes('UNAVAILABLE') ||
        errMessage.includes('RESOURCE_EXHAUSTED') ||
        errMessage.includes('timeout');

      if (attempt < maxAttempts && isTransient) {
        await sleep(800 * Math.pow(2, attempt - 1));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error:
            'Hindi voiceover service is unavailable because the API key is not configured. Check Settings > Secrets.',
        });
        return;
      }

      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const rawVoice = typeof req.body?.voice === 'string' ? req.body.voice.trim() : 'Charon';
      const rawStyle =
        typeof req.body?.style === 'string' && req.body.style.trim()
          ? req.body.style.trim()
          : 'Natural, calm yet intriguing male Hindi documentary narrator, clear pure Hindi pronunciation, steady warm baritone, subtle dramatic pauses at punctuation.';

      if (!rawText) {
        res.status(400).json({ error: 'Voiceover text is required.' });
        return;
      }

      if (rawText.length > 1000) {
        res.status(400).json({ error: 'Voiceover text exceeds maximum length of 1000 characters.' });
        return;
      }

      const voice = ALLOWED_VOICES.has(rawVoice) ? rawVoice : 'Charon';
      const style = rawStyle.slice(0, 300);
      const cacheKey = `${voice}::${style}::${rawText}`;

      const cached = ttsCache.get(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Content-Length', cached.length.toString());
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Audio-Cache', 'hit');
        res.send(cached);
        return;
      }

      const wavBuffer = await synthesizeSpeechWithRetry(rawText, voice, style);
      setCachedAudio(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', wavBuffer.length.toString());
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Audio-Cache', 'miss');
      res.send(wavBuffer);
    } catch (err) {
      console.error('[TTS Error]', err);
      const message = err instanceof Error ? err.message : 'Failed to generate Hindi voiceover.';
      let status = 502;
      if (message.includes('API_KEY_INVALID') || message.includes('400')) status = 400;
      else if (message.includes('PERMISSION_DENIED') || message.includes('403')) status = 403;
      else if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) status = 429;
      else if (message.includes('NOT_FOUND') || message.includes('404')) status = 404;

      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Alag History Studio listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
