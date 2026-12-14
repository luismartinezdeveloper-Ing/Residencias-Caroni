import express from 'express';
import {
  ALTAMIRA_PARCEL_COORDS,
  resolveSiteLocationData,
  type ElevationSamplePoint,
  type SiteLocationResponse,
  type SiteTopographyProfile,
} from '../services/mapsSiteLocationService';

export {
  ALTAMIRA_PARCEL_COORDS,
  type ElevationSamplePoint,
  type SiteLocationResponse,
  type SiteTopographyProfile,
};

export const mapsRouter = express.Router();

/**
 * Proxy server-side para Google Maps Platform (Geocoding API v4 + Elevation API).
 * Comparte la lógica con /api/maps/site-location en Vercel Serverless.
 */
mapsRouter.get('/api/maps/site-location', async (_req, res) => {
  const result = await resolveSiteLocationData();
  if (result.status === 200) {
    res.setHeader('Cache-Control', result.cacheControl);
  }
  return res.status(result.status).json(result.body);
});
