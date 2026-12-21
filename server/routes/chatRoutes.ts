import { Router } from 'express';
import { getAIClient } from '../services/aiClient';
import { AI_MODELS, AI_PROMPTS } from '../../src/config/aiConfig';
import { getDomainFallbackReply, isCommercialQuestion } from '../../src/utils/aiDomainFallback';
import { buildProjectContext, findUnitById } from '../../src/config/aiContext';
import { parseChatHistory, parseUnitId } from '../security/aiInput';
import { getClientIp } from '../security/http';
import { rateLimit } from '../security/rateLimit';

export const chatRouter = Router();

chatRouter.post('/api/chat', async (req, res) => {
  const locale = req.body?.locale === 'en' ? 'en' : 'es';
  let isClientConnected = true;
  res.on('close', () => {
    if (!res.writableEnded) {
      isClientConnected = false;
    }
  });

  try {
    // Anti-abuso: máximo 20 mensajes por IP cada 5 minutos (paridad con Vercel Serverless)
    const limit = await rateLimit('chat', getClientIp(req), 20, 300);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      return res.status(429).json({
        error: 'Ha alcanzado el límite de consultas. Intente de nuevo en unos minutos.',
      });
    }

    const history = parseChatHistory(req.body?.history);
    if (!history) {
      return res.status(400).json({ error: 'Conversación inválida o demasiado extensa.' });
    }
    // Contexto construido en el servidor a partir del id de la unidad
    const unit = findUnitById(parseUnitId(req.body?.unitId));
    const context = unit?.name;
    const lastUserMsg = history[history.length - 1].content;
    const ai = isCommercialQuestion(lastUserMsg) ? null : getAIClient();

    let streamResponse: any = null;

    if (ai) {
      const systemInstruction = AI_PROMPTS.getChatSystemInstruction(buildProjectContext(unit), locale);
      const contents = history.map((msg) => ({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: msg.content }],
      }));

      const candidateModels = AI_MODELS.CHAT_STREAMING;

      for (const modelName of candidateModels) {
        try {
          streamResponse = await ai.models.generateContentStream({
            model: modelName,
            contents: contents,
            config: {
              systemInstruction,
            },
          });
          if (streamResponse) break;
        } catch (modelErr: any) {
          console.warn(`Model ${modelName} unavailable, attempting fallback:`, modelErr?.message || modelErr);
          await new Promise((resolve) => setTimeout(resolve, 150));
        }
      }
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof (res as any).flushHeaders === 'function') {
      (res as any).flushHeaders();
    }

    if (streamResponse) {
      for await (const chunk of streamResponse) {
        if (!isClientConnected || res.writableEnded) {
          console.log('Client aborted chat stream early.');
          break;
        }
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
        }
      }
    } else {
      // Local domain concierge stream based on authentic project knowledge
      console.log('Using authentic local domain fallback for /api/chat');
      const fallbackReply = getDomainFallbackReply(lastUserMsg, context, locale);

      const words = fallbackReply.split(' ');
      for (const word of words) {
        if (!isClientConnected || res.writableEnded) break;
        res.write(`data: ${JSON.stringify({ text: word + ' ' })}\n\n`);
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }

    if (!res.writableEnded) {
      res.write('data: [DONE]\n\n');
      res.end();
    }
  } catch (error: any) {
    console.error('Error in /api/chat:', error);
    if (!res.writableEnded) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
      }
      const safeReply = getDomainFallbackReply('', '', locale);
      res.write(`data: ${JSON.stringify({ text: safeReply })}\n\n`);
      res.write('data: [DONE]\n\n');
      res.end();
    }
  }
});
