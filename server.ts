import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    return next(err);
  });

  app.get('/api/health', (_req, res) => {
    const aiConfigured = Boolean(getGeminiClient());
    res.json({ ok: true, app: 'VECTOR MASTER', version: '1.0.0', aiConfigured });
  });

  app.post('/api/ai/assist', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'AI Assistant requires GEMINI_API_KEY in Settings > Secrets. Offline vector editing remains fully functional.',
        });
      }

      const { mode, prompt, selectedTool, documentContext } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'A prompt string is required.' });
      }

      const safeMode = typeof mode === 'string' ? mode : 'general';
      const systemInstruction = [
        'You are the built-in Design Assistant for VECTOR MASTER (v1.0), a professional vector graphics and illustration application.',
        'Provide clear, practical, beginner-friendly graphic design advice, palette recommendations (hex codes), font pairings, layout guidance, or step-by-step tool instructions.',
        'Keep responses concise, structured, and immediately actionable inside the vector editor.',
      ].join(' ');

      const contextText = [
        `Task mode: ${safeMode}`,
        selectedTool ? `Active tool: ${selectedTool}` : '',
        documentContext ? `Document summary: ${JSON.stringify(documentContext).slice(0, 800)}` : '',
        `User request: ${prompt.slice(0, 1500)}`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: contextText,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING, description: 'Clear concise response for the designer.' },
              steps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Step-by-step actions the user can take in VECTOR MASTER.',
              },
              palettes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    colors: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
                description: 'Optional recommended hex color palettes.',
              },
              fonts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    body: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = { summary: raw, steps: [], palettes: [], fonts: [] };
      }
      return res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI request failed.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/generate-vector', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Text-to-Vector requires GEMINI_API_KEY in Settings > Secrets. Offline vector drawing remains fully functional.',
        });
      }

      const { prompt, artboardWidth = 800, artboardHeight = 600 } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'A vector description prompt is required.' });
      }
      const safeW = Number.isFinite(Number(artboardWidth)) ? Math.max(100, Math.min(10000, Math.round(Number(artboardWidth)))) : 800;
      const safeH = Number.isFinite(Number(artboardHeight)) ? Math.max(100, Math.min(10000, Math.round(Number(artboardHeight)))) : 600;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a clean, multi-layered geometric vector graphic inside a ${safeW}x${safeH} canvas for: "${prompt.slice(0, 600)}"`,
        config: {
          systemInstruction:
            'You are a precision vector illustration generator. Output clean geometric shapes and SVG path strings (`M`, `L`, `C`, `Q`, `Z`) with balanced colors, crisp hierarchy, and coordinates centered within the target artboard dimensions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              shapes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    type: { type: Type.STRING, description: 'One of: rect, ellipse, polygon, path, text' },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    width: { type: Type.NUMBER },
                    height: { type: Type.NUMBER },
                    rx: { type: Type.NUMBER },
                    d: { type: Type.STRING, description: 'SVG path data in local 0..width x 0..height coordinates if type is path' },
                    text: { type: Type.STRING },
                    fontSize: { type: Type.NUMBER },
                    fill: { type: Type.STRING },
                    stroke: { type: Type.STRING },
                    strokeWidth: { type: Type.NUMBER },
                    opacity: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return res.status(502).json({ error: 'Could not parse generated vector geometry.' });
      }
      return res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Vector generation failed.';
      return res.status(500).json({ error: message });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VECTOR MASTER server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
