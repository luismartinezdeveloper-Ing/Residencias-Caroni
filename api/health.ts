import type { VercelRequest, VercelResponse } from './_vercelTypes';
import { handleCors } from '../server/security/http';

/**
 * Endpoint ligero de salud para Vercel Serverless.
 * Evita falsos 404 en el monitor de latencia/recuperación del cliente en producción.
 */
export default function handler(req: VercelRequest, res: VercelResponse) {
  if (handleCors(req, res, 'GET, OPTIONS')) return;

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Método no permitido. Utilice GET.' });
  }

  res.setHeader('Cache-Control', 'no-store');
  return res.status(200).json({
    status: 'ok',
    service: 'Residencias Caroní · API Gateway',
    timestamp: new Date().toISOString(),
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'production',
  });
}
