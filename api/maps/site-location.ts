import type { VercelRequest, VercelResponse } from '../_vercelTypes';
import { handleCors } from '../../server/security/http';
import { resolveSiteLocationData } from '../../server/services/mapsSiteLocationService';

/**
 * Proxy Vercel Serverless para /api/maps/site-location.
 * Mantiene la llave API en el servidor y entrega topografía real de Altamira sin errores 404.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (handleCors(req, res, 'GET, OPTIONS')) return;

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Método no permitido. Utilice GET.' });
  }

  const result = await resolveSiteLocationData();
  if (result.status === 200) {
    res.setHeader('Cache-Control', result.cacheControl);
  }
  return res.status(result.status).json(result.body);
}
