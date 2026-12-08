import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from '../config';
import { createServer, RunningServer } from '../server';

const HASH = 'scrypt$16384$8$1$c2FsdA$a2V5';

describe('the admin app at /admin', () => {
  let root: string;
  let gameDir: string;
  let adminDir: string;
  let server: RunningServer | null = null;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'sgs-admin-static-'));
    gameDir = join(root, 'game');
    adminDir = join(root, 'admin');
    for (const [dir, title] of [[gameDir, 'game'], [adminDir, 'admin']] as const) {
      mkdirSync(dir);
      writeFileSync(join(dir, 'index.html'), `<!doctype html><title>${title}</title>`);
      writeFileSync(join(dir, 'main-B2THbeNN.js'), `// ${title}`);
    }
    // A file beside the admin folder that must never be served through it.
    writeFileSync(join(root, 'secret.txt'), 'secret');
  });

  afterEach(async () => {
    await server?.close();
    server = null;
    rmSync(root, { recursive: true, force: true });
  });

  async function start(env: Record<string, string> = {}) {
    server = await createServer(loadConfig({ STATIC_DIR: gameDir, ADMIN_USERNAME: 'owner', ADMIN_PASSWORD_HASH: HASH, ADMIN_STATIC_DIR: adminDir, ...env }), { logger: false });
    return server.app;
  }
  const get = async (env: Record<string, string>, url: string) => (await start(env)).inject({ method: 'GET', url });

  it('serves the admin index at /admin, /admin/ and a deep link', async () => {
    const app = await start();
    for (const url of ['/admin', '/admin/', '/admin?x=1', '/admin/deep/link']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toContain('text/html');
      expect(res.headers['cache-control']).toBe('no-cache');
      expect(res.body).toContain('<title>admin</title>');
    }
  });

  it('serves a build file under /admin, and answers 404 JSON for a stale one (Review Focus 3)', async () => {
    const app = await start();
    const file = await app.inject({ method: 'GET', url: '/admin/main-B2THbeNN.js' });
    expect(file.statusCode).toBe(200);
    expect(file.body).toBe('// admin');
    expect(file.headers['cache-control']).toContain('immutable');
    const stale = await app.inject({ method: 'GET', url: '/admin/main-old.js' });
    expect(stale.statusCode).toBe(404);
    expect(stale.json().code).toBe('not_found');
  });

  it('never serves a file outside the admin folder (Review Focus 2)', async () => {
    const app = await start();
    for (const url of ['/admin/../secret.txt', '/admin/%2e%2e/secret.txt', '/admin/..%2fsecret.txt', '/admin/%2e%2e%2fsecret.txt']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.body).not.toContain('secret');
    }
  });

  it('leaves everything else to the game app, /administrator included, and never serves the admin for /admin.html (Review Focus 2)', async () => {
    const app = await start();
    for (const url of ['/', '/rooms', '/administrator']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      expect(res.body).toContain('<title>game</title>');
    }
    // A missing file with an extension is the game app's 404, as for any other missing file.
    const html = await app.inject({ method: 'GET', url: '/admin.html' });
    expect(html.statusCode).toBe(404);
    expect(html.body).not.toContain('<title>admin</title>');
    expect((await app.inject({ method: 'GET', url: '/main-B2THbeNN.js' })).body).toBe('// game');
  });

  it('keeps /api/admin/* working', async () => {
    const res = await (await start()).inject({ method: 'GET', url: '/api/admin/users' });
    expect(res.statusCode).toBe(401);
  });

  it('answers 404 JSON, never the game, when no admin is configured (Review Focus 1)', async () => {
    const app = await start({ ADMIN_USERNAME: '', ADMIN_PASSWORD_HASH: '' });
    for (const url of ['/admin', '/admin/', '/admin/x', '/admin/main-B2THbeNN.js']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(404);
      expect(res.json().code).toBe('not_found');
    }
    expect((await app.inject({ method: 'GET', url: '/rooms' })).body).toContain('<title>game</title>');
  });

  it('answers 404 JSON when the admin has no ADMIN_STATIC_DIR (Review Focus 1)', async () => {
    const app = await start({ ADMIN_STATIC_DIR: '' });
    for (const url of ['/admin', '/admin/x']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(404);
      expect(res.json().code).toBe('not_found');
    }
  });

  it('answers HEAD like GET', async () => {
    const res = await (await start()).inject({ method: 'HEAD', url: '/admin' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('');
  });

  it('refuses to start when ADMIN_STATIC_DIR has no index.html', async () => {
    rmSync(join(adminDir, 'index.html'));
    await expect(start()).rejects.toThrow(/index.html/);
  });
});
