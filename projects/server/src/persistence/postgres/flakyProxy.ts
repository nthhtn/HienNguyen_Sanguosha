import { AddressInfo, connect, createServer, Socket } from 'node:net';

// For tests: a TCP proxy in front of Postgres whose network can be made to fail.
export interface FlakyProxy {
  // `url` with its host and port replaced by the proxy's.
  urlFor(url: string): string;
  // Resets every open connection, as a network drop does: no goodbye from Postgres.
  reset(): void;
  // While stalled, connections stay open but nothing gets through.
  stall(stalled: boolean): void;
  close(): Promise<void>;
}

export async function startFlakyProxy(target: string, port = 0): Promise<FlakyProxy> {
  const { hostname, port: targetPort } = new URL(target);
  const clients = new Set<Socket>();
  let stalled = false;
  const server = createServer((client) => {
    const upstream = connect(Number(targetPort || 5432), hostname);
    clients.add(client);
    client.on('data', (data) => !stalled && upstream.write(data));
    upstream.on('data', (data) => !stalled && client.write(data));
    client.on('error', () => undefined);
    upstream.on('error', () => undefined);
    client.on('close', () => {
      clients.delete(client);
      upstream.destroy();
    });
    upstream.on('close', () => client.destroy());
  });
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve));
  const address = server.address() as AddressInfo;
  return {
    urlFor: (url) => {
      const proxied = new URL(url);
      proxied.hostname = '127.0.0.1';
      proxied.port = String(address.port);
      return proxied.toString();
    },
    reset: () => clients.forEach((client) => client.resetAndDestroy()),
    stall: (value) => {
      stalled = value;
    },
    close: async () => {
      clients.forEach((client) => client.destroy());
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
