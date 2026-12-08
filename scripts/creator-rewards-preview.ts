/**
 * Start the actual Next application with disposable PostgreSQL and locally signed
 * fixture accounts. The persona chooser only exists in this development process.
 * Run from an isolated checkout with pnpm exec tsx scripts/creator-rewards-preview.ts.
 */
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import {
  startStudioAuthFixture,
  STUDIO_FIXTURE_NON_ADMIN,
  STUDIO_FIXTURE_OWNERS,
} from '../tests/helpers/studio-auth-fixture';
import {
  startDisposablePostgres,
  createPaidGenerationTestSchema,
} from '../tests/helpers/disposable-postgres';
import { createStudioPreviewEnvironment } from './_lib/studio-preview-environment.mjs';
import { creatorPreviewLabel } from '../frontend/config/creator-rewards';

async function main() {
  const args = process.argv.slice(2);
  const productionBuild = args.includes('--build');
  const portArgs = args.filter((arg) => arg !== '--build');
  const appPort = Number(portArgs[0] ?? 44620);
  if (portArgs.length > 1 || !Number.isInteger(appPort) || appPort < 1024 || appPort > 65533)
    throw Error('Usage: pnpm preview:creator-rewards [port between 1024 and 65533] [--build]');
  // Next start gives loopback requests a localhost origin. Bind to the same
  // loopback socket but use that browser URL in the optimized rehearsal.
  const host = productionBuild ? 'localhost' : '127.0.0.1';
  const appOrigin = `http://${host}:${appPort}`;
  const chooserOrigin = `http://${host}:${appPort + 1}`;
  const frontend = resolve('frontend');
  for (const dir of ['.', frontend]) {
    for (const file of ['.env', '.env.local', '.env.development', '.env.development.local', '.env.production', '.env.production.local']) {
      if (existsSync(resolve(dir, file)))
        throw Error('Use an isolated checkout without Next environment files.');
    }
  }
  const database = await startDisposablePostgres('creator-preview');
  let child: ChildProcess | undefined;
  let auth: Awaited<ReturnType<typeof startStudioAuthFixture>> | undefined;
  let chooser: ReturnType<typeof createServer> | undefined;
  let closing = false;
  async function close() {
    if (closing) return;
    closing = true;
    child?.kill();
    chooser?.closeAllConnections();
    chooser?.close();
    await auth?.close();
    await database.cleanup();
  }
  try {
    const migrate = (file: string) => database.pool.query(readFileSync(resolve('neon/migrations', file), 'utf8'));
    await createPaidGenerationTestSchema(database.pool);
    await migrate('00_create_profiles.sql');
    execFileSync(resolve('frontend/node_modules/.bin/tsx'), [
      '--tsconfig', 'frontend/tsconfig.json', 'scripts/bootstrap-application-schema.ts', '--allow-local-postgres-test',
    ], {
      env: { PATH: process.env.PATH, NODE_ENV: 'test', APPLICATION_DATABASE_URL: database.databaseUrl },
      stdio: 'inherit',
    });
    for (const migration of [
      '01_legal_documents.sql',
      '04_profiles_timestamps.sql',
      '12_app_settings.sql',
      '45_generation_timing_samples.sql',
      '46_generation_provider_timing.sql',
      '54_customer_tariff_cells.sql',
      '55_customer_tariff_versions.sql',
      '99_legal_adult_eligibility.sql',
      '111_creator_wallet.sql',
      '112_creator_rewards_program.sql',
      '113_creator_youtube_connections.sql',
      '114_creator_reward_verification.sql',
    ]) {
      await migrate(migration);
    }
    await database.pool.query('INSERT INTO user_roles VALUES ($1, $2)', [STUDIO_FIXTURE_OWNERS[0], 'admin']);
    auth = await startStudioAuthFixture({ appOrigin });
    const fixture = auth;
    const personas = new Map([
      ['/creator', { id: STUDIO_FIXTURE_NON_ADMIN, destination: '/fr/createurs?vue=credits' }],
      ['/team', { id: STUDIO_FIXTURE_OWNERS[0], destination: '/admin/creator-rewards' }],
    ]);
    chooser = createServer((req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader(
        'Content-Security-Policy',
        `default-src 'none'; form-action 'self' ${appOrigin}; frame-ancestors 'none'`,
      );
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      if (req.headers.host !== new URL(chooserOrigin).host) {
        res.writeHead(400).end();
        return;
      }
      if (req.method === 'GET' && req.url === '/') {
        res
          .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(
            '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Essayer le programme Créateurs</title><h1>Essayer le programme Créateurs</h1><p>Comptes de démonstration et base de données locale. Les décisions et les crédits disparaissent à l’arrêt du serveur.</p><form action="/creator" method="post"><button>Entrer comme créateur</button></form><p></p><form action="/team" method="post"><button>Entrer comme membre de l’équipe</button></form></html>',
          );
        return;
      }
      const persona = personas.get(req.url ?? '');
      if (req.method !== 'POST' || req.headers.origin !== chooserOrigin || !persona) {
        res.writeHead(403).end();
        return;
      }
      const session = fixture.createSession(persona.id);
      res.setHeader(
        'Set-Cookie',
        fixture.cookiesFor(session).map((c) => c.name + '=' + c.value + '; Path=/; SameSite=Lax'),
      );
      res.writeHead(303, { Location: appOrigin + persona.destination }).end();
    });
    await new Promise<void>((ok, fail) => {
      chooser!.once('error', fail);
      chooser!.listen(appPort + 1, '127.0.0.1', ok);
    });
    const runtime = createRequire(resolve(frontend, 'package.json')).resolve('next/dist/bin/next');
    const env = {
      ...createStudioPreviewEnvironment({ port: appPort, executable: process.execPath, inherited: process.env }),
      NODE_ENV: productionBuild ? 'production' : 'development',
      CREATOR_REWARDS_ENABLED: '1',
      DATABASE_URL: database.databaseUrl,
      NEXT_PUBLIC_SITE_URL: appOrigin,
      SITE_URL: appOrigin,
      NEXT_PUBLIC_SUPABASE_URL: auth.origin,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: auth.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: auth.serviceRoleKey,
      NEXT_PUBLIC_ENV_LABEL: creatorPreviewLabel,
    };
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
    if (productionBuild) {
      await new Promise<void>((complete, fail) => {
        child = spawn(process.execPath, [runtime, 'build'], { cwd: frontend, env, stdio: 'inherit' });
        child.once('error', fail);
        child.once('exit', (code) => code === 0 ? complete() : fail(Error('The isolated Next build failed.')));
      });
    }
    const command = productionBuild ? 'start' : 'dev';
    child = spawn(process.execPath, [runtime, command, '--hostname', '127.0.0.1', '--port', String(appPort)], {
      cwd: frontend,
      env,
      stdio: 'inherit',
    });
    child.once('error', async (error) => {
      console.error(error.message);
      process.exitCode = 1;
      await close();
    });
    child.once('exit', async (code) => {
      process.exitCode = code ?? 0;
      await close();
    });
    console.log('Galerie ' + appOrigin + '/fr/createurs\nComptes de démonstration ' + chooserOrigin);
  } catch (error) {
    await close();
    throw error;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
