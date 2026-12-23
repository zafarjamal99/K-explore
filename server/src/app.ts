import express, { Application, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from './db';
import { HttpError } from './middleware/http';
import apiRouter from './routes/api.routes';

const app: Application = express();

const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? '0');
if (!Number.isInteger(proxyHops) || proxyHops < 0) {
  throw new Error('TRUST_PROXY_HOPS must be a non-negative integer');
}
app.set('trust proxy', proxyHops || false);
app.disable('x-powered-by');

const localOrigins = process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173,http://127.0.0.1:5173';
const clientOrigins = new Set((process.env.CLIENT_ORIGIN ?? localOrigins).split(',').map((value) => value.trim()).filter(Boolean));
for (const origin of clientOrigins) {
  const url = new URL(origin);
  if (origin !== url.origin || !['https:', 'http:'].includes(url.protocol) ||
      (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')) {
    throw new Error('CLIENT_ORIGIN must contain exact frontend origins using HTTPS in production');
  }
}

app.use(helmet());
app.use(cors({
  origin: (origin, done) => done(null, Boolean(origin && clientOrigins.has(origin))),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-CSRF-Protection', 'Idempotency-Key'],
}));

app.use('/api', (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (req.get('x-csrf-protection') !== '1' || (origin && !clientOrigins.has(origin))) {
    return next(new HttpError(403, 'Request origin could not be verified'));
  }
  if (req.get('content-type') && !req.is('application/json')) {
    return next(new HttpError(415, 'Expected application/json'));
  }
  return next();
});

// Rate limiting (100 requests per 15 minutes)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again later.' },
});
app.use('/api', limiter);

// Body parsing
app.use(express.json({ limit: '64kb' }));

// Health Check
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'healthy', timestamp: new Date().toISOString() });
});

app.get('/ready', async (_req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store');
  try {
    await db.$queryRaw`SELECT 1 FROM "Event" LIMIT 1`;
    res.json({ status: 'ready' });
  } catch {
    res.status(503).json({ status: 'unavailable' });
  }
});

// Mount API routes
app.use('/api', apiRouter);

// 404 Handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Centralized Global Error Handler
app.use((err: Error & { type?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ success: false, error: err.message });
  }
  if (err instanceof z.ZodError) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      issues: err.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
    });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'Malformed request body' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, error: 'Request body too large' });
  }
  if (err instanceof Prisma.PrismaClientInitializationError ||
      (err instanceof Prisma.PrismaClientKnownRequestError && ['P1001', 'P1002', 'P1017', 'P2024'].includes(err.code))) {
    return res.status(503).json({ success: false, error: 'Database unavailable' });
  }
  console.error({ message: 'Unhandled request error', errorType: err.name });
  return res.status(500).json({ success: false, error: 'Internal Server Error' });
});

export default app;
