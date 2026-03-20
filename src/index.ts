import Fastify from 'fastify';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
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
    servers: [{ url: 'http://localhost:3002', description: 'Local' }],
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
    await fastify.listen({ port: Number(process.env.PORT ?? 3002), host: '0.0.0.0' });
    console.log(`orders-api running on http://localhost:${process.env.PORT ?? 3002}`);
    console.log(`Swagger UI: http://localhost:${process.env.PORT ?? 3002}/docs`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
