import 'dotenv/config';
import app from './app';
import { db } from './db';
import { sweepExpiredHolds } from './services/booking';

const port = Number(process.env.PORT ?? '5000');
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535');
}

const server = app.listen(port, () => {
  console.log({ message: 'K-Explore API listening', port });
});
let sweep: Promise<void> | undefined;
const cleanup = setInterval(() => {
  sweep ??= sweepExpiredHolds().catch((error: Error) => {
    console.error({ message: 'Expired reservation cleanup failed', errorType: error.name });
  }).finally(() => { sweep = undefined; });
}, 60_000);
cleanup.unref();

function shutdown() {
  clearInterval(cleanup);
  server.close(async (error) => {
    try {
      await sweep;
      await db.$disconnect();
    } finally {
      process.exit(error ? 1 : 0);
    }
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
