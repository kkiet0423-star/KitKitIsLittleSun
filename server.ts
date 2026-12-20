import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared server-side Gemini client
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY chưa được cấu hình trên máy chủ.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/recognize-handwriting', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, languageHint } = req.body ?? {};

      if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
        res.status(400).json({ error: 'Thiếu dữ liệu hình ảnh nét viết tay.' });
        return;
      }

      const safeMime =
        typeof mimeType === 'string' && ALLOWED_IMAGE_MIME.has(mimeType.toLowerCase())
          ? mimeType.toLowerCase()
          : 'image/png';

      // Strip data URL prefix if client sent one
      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '').trim();
      if (!cleanBase64 || cleanBase64.length > 10_000_000) {
        res.status(400).json({ error: 'Dữ liệu hình ảnh không hợp lệ hoặc quá lớn.' });
        return;
      }

      const langNote =
        typeof languageHint === 'string' && languageHint.trim()
          ? languageHint.trim().slice(0, 80)
          : 'Vietnamese, English, and math formulas';

      const ai = getGeminiClient();

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are an accurate handwriting OCR engine for a digital whiteboard used in education and math. ' +
          'Transcribe only the handwritten text, numbers, or mathematical expressions clearly shown in the image. ' +
          'Preserve line breaks and clean math notation (using Unicode symbols like ², ³, √, π, ±, ≤, ≥, ≠, ×, ÷, → where appropriate). ' +
          'Do not add explanations, quotes, markdown fences, or commentary—output only the transcribed text.',
        input: [
          {
            type: 'image',
            mime_type: safeMime,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: `Transcribe the handwritten content accurately (${langNote}).`,
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const recognizedText = (interaction.output_text ?? '').trim();
      if (!recognizedText) {
        res.status(422).json({
          error: 'Không nhận diện được chữ viết rõ ràng. Hãy chọn vùng nét viết rõ hơn và thử lại.',
        });
        return;
      }

      res.json({ text: recognizedText });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Lỗi nhận diện chữ viết tay.';
      const statusCode =
        msg.includes('GEMINI_API_KEY') ? 503 :
        msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') ? 401 :
        msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') ? 429 :
        500;
      res.status(statusCode).json({ error: msg });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
