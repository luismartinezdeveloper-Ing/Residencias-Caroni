import express from "express";
import http from "http";
import path from "path";
import dotenv from "dotenv";
import { JsonFileLeadRepository } from "./src/services/leadRepository";
import { startLeadSyncWorker } from "./src/services/leadSyncWorker";
import { authRouter } from "./server/routes/authRoutes";
import { hasConfiguredJwtSecret, isProductionEnv } from "./server/security/auth";
import { createLeadRouter } from "./server/routes/leadRoutes";
import { chatRouter } from "./server/routes/chatRoutes";
import { createHealthRouter } from "./server/routes/healthRoutes";
import { ttsRouter } from "./server/routes/ttsRoutes";
import { analyticsRouter } from "./server/routes/analyticsRoutes";
import { mapsRouter } from "./server/routes/mapsRoutes";
import { setupLiveVoiceWebSocket } from "./server/websocket/liveVoiceHandler";

dotenv.config();

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  const server = http.createServer(app);
  // Respect Cloud Run PORT environment variable, defaulting to 3000 for AI Studio preview
  const PORT = Number(process.env.PORT) || 3000;

  // Trust proxy for secure HTTPS detection in Cloud Run / Reverse Proxies
  app.set('trust proxy', 1);

  // Security & Hardware Permissions-Policy Headers
  app.use((req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'microphone=(self), xr-spatial-tracking=(self), gyroscope=(self), accelerometer=(self), magnetometer=(self)'
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://maps.googleapis.com https://maps.gstatic.com; worker-src 'self' blob: https://maps.googleapis.com https://maps.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://maps.googleapis.com https://maps.gstatic.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; media-src 'self' blob: data: https:; connect-src 'self' blob: data: ws: wss: https:; frame-ancestors 'self' https://*.google.com https://*.run.app;"
    );

    if (process.env.NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    next();
  });


  // Non-fatal notice in production when using ephemeral in-memory JWT signing key
  if (isProductionEnv() && !hasConfiguredJwtSecret()) {
    console.warn('[SECURITY NOTICE] JWT_SECRET no configurado; usando clave efímera aleatoria en memoria para esta instancia.');
  }

  app.use(express.json({ limit: '64kb' }));
  app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Formato JSON inválido en la solicitud.' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'El tamaño de la solicitud excede el límite permitido (64KB).' });
    }
    return next(err);
  });

  const publicDir = path.join(process.cwd(), 'public');

  // Static serving for high-performance video streaming with HTTP 206 partial ranges + HTTP caching
  app.use(
    '/videos',
    express.static(path.join(publicDir, 'videos'), {
      acceptRanges: true,
      etag: true,
      lastModified: true,
      setHeaders: (res, filePath) => {
        if (/\.(webp|jpe?g|avif)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
        }
      },
    })
  );

  // Static serving for 3D GLB models and DRACO/Basis WASM decoders with immutable caching & MIME types
  app.use(
    '/models',
    express.static(path.join(publicDir, 'models'), {
      etag: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.glb')) {
          res.setHeader('Content-Type', 'model/gltf-binary');
        }
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
      },
    })
  );

  app.use(
    '/decoders',
    express.static(path.join(publicDir, 'decoders'), {
      etag: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.wasm')) {
          res.setHeader('Content-Type', 'application/wasm');
        }
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    })
  );

  // Static serving for AVIF/WebP/JPEG architectural photography and 2K blueprints
  const mediaStaticOptions = {
    etag: true,
    setHeaders: (res: express.Response, filePath: string) => {
      if (filePath.endsWith('.avif')) {
        res.setHeader('Content-Type', 'image/avif');
      } else if (filePath.endsWith('.webp')) {
        res.setHeader('Content-Type', 'image/webp');
      }
      res.setHeader('Cache-Control', 'public, max-age=2592000, stale-while-revalidate=86400');
    },
  };
  app.use('/imagen', express.static(path.join(publicDir, 'imagen'), mediaStaticOptions));
  app.use('/planos', express.static(path.join(publicDir, 'planos'), mediaStaticOptions));
  app.use('/assets/aistudio', express.static(path.join(publicDir, 'assets', 'aistudio'), mediaStaticOptions));

  // Lead transactional repository & background synchronization worker
  const leadRepository = new JsonFileLeadRepository();
  const syncWorker = startLeadSyncWorker(leadRepository, 60000);

  // Modular API routes
  app.use(createHealthRouter(leadRepository));
  app.use(authRouter);
  app.use(createLeadRouter(leadRepository));
  app.use(chatRouter);
  app.use(ttsRouter);
  app.use(analyticsRouter);
  app.use(mapsRouter);

  // Explicit JSON 404 for unknown API endpoints (prevents SPA HTML fallback returning 200 OK)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint de API no encontrado.' });
  });

  // Gemini Multimodal Live API WebSocket Server
  const liveVoice = setupLiveVoiceWebSocket(server);

  // Vite middleware for development vs static serve for production
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.get('/en', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'en.html'));
    });
    app.use(
      '/assets',
      express.static(path.join(distPath, 'assets'), {
        maxAge: '1y',
        immutable: true,
      })
    );
    app.use(
      express.static(distPath, {
        etag: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    // Servir archivos raíz de public/ (manifest, icon.svg, sw.js, favicon.ico) sin duplicarlos dentro de dist/
    app.use(
      express.static(publicDir, {
        etag: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  const gracefulShutdown = () => {
    console.log("Shutting down gracefully...");
    syncWorker.stop();
    liveVoice.close();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", gracefulShutdown);
  process.on("SIGTERM", gracefulShutdown);
}

startServer();
