import { createClient } from 'redis';

export function createRedisClient(url: string) {
  const client = createClient({
    url,
    socket: {
      reconnectStrategy(retries) {
        return Math.min(retries * 100, 2_000);
      },
    },
  });

  client.on('error', () => {
    // El error se maneja en cada operación. Se omite el detalle para no filtrar datos.
  });

  return client;
}

export type RedisClient = ReturnType<typeof createRedisClient>;
