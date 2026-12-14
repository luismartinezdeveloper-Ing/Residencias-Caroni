import type { VercelRequest, VercelResponse } from './_vercelTypes';
import { handleCors } from '../server/security/http';

const ALLOWED_EVENTS = new Set([
  'page_view',
  'section_view',
  'lead_gate_open',
  'lead_gate_submit',
  'vip_code_verified',
  'model_3d_open',
  'model_3d_view_mode',
  'unit_selected',
  'advisor_open',
  'advisor_message_sent',
  'cta_schedule_click',
  'cta_whatsapp_click',
  'locale_change',
  'video_adaptive_stream',
]);

/**
 * Receptor ligero de telemetría first-party para Vercel Serverless.
 * Valida contra la lista blanca sin almacenar PII y evita errores 404 de sendBeacon en producción.
 */
export default function handler(req: VercelRequest, res: VercelResponse) {
  if (handleCors(req, res, 'POST, OPTIONS')) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido. Utilice POST.' });
  }

  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return res.status(400).json({ error: 'Formato JSON inválido.' });
    }
  } else if (req.body && typeof req.body === 'object') {
    body = req.body as Record<string, unknown>;
  }

  const event = typeof body.event === 'string' ? body.event.trim() : '';
  if (!ALLOWED_EVENTS.has(event)) {
    return res.status(400).json({ error: 'Evento de analítica no reconocido.' });
  }

  res.setHeader('Cache-Control', 'no-store');
  return res.status(202).json({ accepted: true, event });
}
