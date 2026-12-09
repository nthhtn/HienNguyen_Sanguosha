import { ConfigError, loadConfig } from './config';

describe('loadConfig', () => {
  it('has dev defaults', () => {
    expect(loadConfig({})).toEqual({
      port: 4201,
      host: '127.0.0.1',
      databaseUrl: null,
      publicOrigin: 'http://localhost:4200',
      buildId: 'dev',
      trustProxy: false,
      cookieSecure: false,
      production: false,
      staticDir: null,
      adminStaticDir: null,
      databaseSsl: false,
      google: null,
      admin: null,
    });
  });

  it('reads every variable', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      PORT: '8080',
      HOST: '0.0.0.0',
      DATABASE_URL: 'postgres://u:p@db/x',
      PUBLIC_ORIGIN: 'https://sgs.example/',
      BUILD_ID: 'abc123',
      TRUST_PROXY: '1',
      STATIC_DIR: '/app/dist/app/browser',
      ADMIN_STATIC_DIR: '/app/dist/admin/browser',
      DATABASE_SSL: 'require',
    });
    expect(config).toEqual({
      port: 8080,
      host: '0.0.0.0',
      databaseUrl: 'postgres://u:p@db/x',
      publicOrigin: 'https://sgs.example',
      buildId: 'abc123',
      trustProxy: 1,
      cookieSecure: true,
      production: true,
      staticDir: '/app/dist/app/browser',
      adminStaticDir: '/app/dist/admin/browser',
      databaseSsl: true,
      google: null,
      admin: null,
    });
  });

  it('has no admin unless both the username and the password hash are set', () => {
    const hash = 'scrypt$16384$8$1$c2FsdA$a2V5';
    expect(loadConfig({}).admin).toBeNull();
    expect(loadConfig({ ADMIN_USERNAME: 'owner', ADMIN_PASSWORD_HASH: hash }).admin).toEqual({ username: 'owner', passwordHash: hash });
    expect(() => loadConfig({ ADMIN_USERNAME: 'owner' })).toThrow(ConfigError);
    expect(() => loadConfig({ ADMIN_PASSWORD_HASH: hash })).toThrow(ConfigError);
    expect(() => loadConfig({ ADMIN_USERNAME: 'owner', ADMIN_PASSWORD_HASH: 'plain-password' })).toThrow(/scrypt/);
  });

  it('has no Google sign-in unless both credentials are set', () => {
    expect(loadConfig({}).google).toBeNull();
    expect(loadConfig({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' }).google).toEqual({ clientId: 'id', clientSecret: 'secret' });
    expect(() => loadConfig({ GOOGLE_CLIENT_ID: 'id' })).toThrow(ConfigError);
    expect(() => loadConfig({ GOOGLE_CLIENT_SECRET: 'secret' })).toThrow(ConfigError);
  });

  it('uses RENDER_GIT_COMMIT when BUILD_ID is unset', () => {
    expect(loadConfig({ RENDER_GIT_COMMIT: 'deadbeef' }).buildId).toBe('deadbeef');
  });

  it('prefers BUILD_ID over RENDER_GIT_COMMIT', () => {
    expect(loadConfig({ BUILD_ID: 'mine', RENDER_GIT_COMMIT: 'deadbeef' }).buildId).toBe('mine');
  });

  it('treats an empty STATIC_DIR as unset', () => {
    expect(loadConfig({ STATIC_DIR: '' }).staticDir).toBeNull();
  });

  it('treats an empty or missing ADMIN_STATIC_DIR as unset', () => {
    expect(loadConfig({ ADMIN_STATIC_DIR: '' }).adminStaticDir).toBeNull();
    expect(loadConfig({}).adminStaticDir).toBeNull();
  });

  it('reads DATABASE_SSL=require and off', () => {
    expect(loadConfig({ DATABASE_SSL: 'require' }).databaseSsl).toBe(true);
    expect(loadConfig({ DATABASE_SSL: 'off' }).databaseSsl).toBe(false);
    expect(loadConfig({ DATABASE_SSL: '' }).databaseSsl).toBe(false);
  });

  it('refuses an unknown DATABASE_SSL value', () => {
    expect(() => loadConfig({ DATABASE_SSL: 'true' })).toThrow(/DATABASE_SSL/);
  });

  it.each(['sslmode=disable', 'ssl=0', 'sslmode=require', 'sslrootcert=x.pem'])('refuses a DATABASE_URL carrying %s when DATABASE_SSL=require', (param) => {
    expect(() => loadConfig({ DATABASE_URL: `postgres://u:p@db/x?${param}`, DATABASE_SSL: 'require' })).toThrow(/sslmode|ssl/);
  });

  it('accepts a DATABASE_URL with other parameters when DATABASE_SSL=require', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://u:p@db/x?application_name=sgs', DATABASE_SSL: 'require' }).databaseSsl).toBe(true);
  });

  it('binds to every interface by default in production', () => {
    expect(loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://x', DATABASE_SSL: 'off', PUBLIC_ORIGIN: 'https://a.example' }).host).toBe('0.0.0.0');
  });

  it('refuses to start in production without a database, public origin or DATABASE_SSL, naming all', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(ConfigError);
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL.*PUBLIC_ORIGIN.*DATABASE_SSL/);
  });

  it('rejects a port that is not a number', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(ConfigError);
  });

  it('rejects a PUBLIC_ORIGIN with a path', () => {
    expect(() => loadConfig({ PUBLIC_ORIGIN: 'https://a.example/app' })).toThrow(ConfigError);
  });

  describe('TRUST_PROXY', () => {
    const trustProxy = (value: string | undefined) => loadConfig({ TRUST_PROXY: value }).trustProxy;

    it('trusts no proxy when unset, empty or "false"', () => {
      expect(trustProxy(undefined)).toBe(false);
      expect(trustProxy('')).toBe(false);
      expect(trustProxy('false')).toBe(false);
    });

    it('reads a hop count', () => {
      expect(trustProxy('1')).toBe(1);
      expect(trustProxy('0')).toBe(0);
    });

    it('reads a comma-separated list of proxy addresses', () => {
      expect(trustProxy('10.0.0.0/8, 127.0.0.1')).toEqual(['10.0.0.0/8', '127.0.0.1']);
    });

    it('refuses "true", which would let clients spoof their IP', () => {
      expect(() => trustProxy('true')).toThrow(ConfigError);
      expect(() => trustProxy('true')).toThrow(/hop count/);
    });
  });

  describe('PUBLIC_ORIGIN in production', () => {
    const production = (origin: string) => loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://x', DATABASE_SSL: 'off', PUBLIC_ORIGIN: origin });

    it('must be https, so the session cookie is Secure', () => {
      expect(() => production('http://sgs.example')).toThrow(ConfigError);
      expect(() => production('http://sgs.example')).toThrow(/https/);
    });

    it('may be http on localhost', () => {
      expect(production('http://localhost:4200').publicOrigin).toBe('http://localhost:4200');
      expect(production('http://127.0.0.1:4200').publicOrigin).toBe('http://127.0.0.1:4200');
    });
  });
});
