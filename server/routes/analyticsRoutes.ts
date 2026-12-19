import { Router } from 'express';
import { ALLOWED_EVENTS } from '../../src/types/analytics';

/**
 * Receptor de Analítica & Tracking de Conversión First-Party — Residencias Caroní
 * Ingeniería de Software: Ing. Luis Martinez
 */
export const analyticsRouter = Router();

const eventCounters: Record<string, number> = {};
let lastRecordedAt: string | null = null;

analyticsRouter.post('/api/analytics', (req, res) => {
  const event = typeof req.body?.event === 'string' ? req.body.event.trim() : '';
  if (!ALLOWED_EVENTS.has(event)) {
    return res.status(400).json({ error: 'Evento de analítica no reconocido.' });
  }

  eventCounters[event] = (eventCounters[event] || 0) + 1;
  lastRecordedAt = new Date().toISOString();

  return res.status(202).json({ accepted: true, event });
});

analyticsRouter.get('/api/analytics/summary', (_req, res) => {
  const totalEvents = Object.values(eventCounters).reduce((sum, count) => sum + count, 0);
  res.json({
    totalEvents,
    lastRecordedAt,
    counts: { ...eventCounters },
  });
});
