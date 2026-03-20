import Fastify from 'fastify';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { config } from './config';
import { orderRoutes } from './routes/orders';

const fastify = Fastify({
  logger: true,
  ajv: { customOptions: { strict: false } },
});

fastify.register(swagger, {
  openapi: {
    info: {
      title: 'Orders API',
      description: 'API para gestión de órdenes de Express Bite',
      version: '1.0.0',
    },
    servers: [{ url: `http://localhost:${config.port}`, description: 'Local' }],
    tags: [{ name: 'orders', description: 'Operaciones sobre órdenes' }],
  },
});

fastify.register(swaggerUi, {
  routePrefix: '/docs',
  uiConfig: { docExpansion: 'list', deepLinking: false },
});

fastify.register(orderRoutes);

const start = async (): Promise<void> => {
  try {
    await fastify.listen({ port: config.port, host: '0.0.0.0' });
    console.log(`orders-api running on http://localhost:${config.port}`);
    console.log(`Swagger UI: http://localhost:${config.port}/docs`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
