import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from './app';
import { ConfigError, loadConfig } from './config/config';

// Local development reads its configuration from backend/.env when there is one. Variables already
// set in the environment win, so the Docker image (which has no such file) is unaffected.
const envFile = resolve(__dirname, '../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Where the built frontend lives. In the Docker image this is set explicitly; locally it points at
// the Angular build output so `pnpm build && pnpm start` serves the whole app.
const staticDir =
  process.env['STATIC_DIR'] ?? resolve(__dirname, '../../frontend/dist/frontend/browser');

async function bootstrap(): Promise<void> {
  const config = loadConfig(process.env);
  const app = await createApp({
    config,
    staticDir: existsSync(staticDir) ? staticDir : undefined,
  });
  await app.listen(config.port);
  console.log(`solarcalc listening on port ${config.port}`);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? error.message : error);
  process.exit(1);
});
