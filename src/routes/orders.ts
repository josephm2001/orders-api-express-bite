import { FastifyInstance } from 'fastify';
import * as orderRepository from '../repositories/orderRepository';
import * as productService from '../services/productService';
import { CreateOrderBody, UpdateOrderBody, OrderStatus, OrderItem } from '../types/order';

const VALID_STATUSES = Object.values(OrderStatus);

const orderItemSchema = {
  type: 'object',
  properties: {
    productId: {
      type: 'string',
      description: 'ID del producto en products-api',
      example: '1',
    },
    quantity: {
      type: 'number',
      description: 'Cantidad solicitada de este producto',
      example: 2,
    },
    priceAtPurchase: {
      type: 'number',
      description: 'Precio unitario capturado al momento de crear la orden (en centavos). No cambia si el precio del producto se actualiza después.',
      example: 14500,
    },
  },
};

const orderSchema = {
  type: 'object',
  properties: {
    id: {
      type: 'string',
      description: 'Identificador único de la orden (UUID v4)',
      example: 'a3f1c2d4-1234-4abc-8def-000000000001',
    },
    customerName: {
      type: 'string',
      description: 'Nombre del cliente que realizó la orden',
      example: 'Usuario Actual',
    },
    tableNumber: {
      type: 'string',
      description: 'Número o código de la mesa. Usar "Virtual" para pedidos sin mesa física.',
      example: 'A1',
    },
    items: {
      type: 'array',
      description: 'Lista de productos incluidos en la orden con su precio capturado',
      items: orderItemSchema,
    },
    total: {
      type: 'number',
      description: 'Total de la orden en centavos, calculado como la suma de priceAtPurchase × quantity por cada ítem',
      example: 34500,
    },
    status: {
      type: 'string',
      enum: VALID_STATUSES,
      description: 'Estado actual de la orden. Flujo esperado: PENDING → PREPARING → READY → DELIVERED. CANCELLED puede aplicarse en cualquier punto.',
      example: 'PENDING',
    },
    createdAt: {
      type: 'string',
      format: 'date-time',
      description: 'Fecha y hora de creación de la orden en formato ISO 8601',
      example: '2026-03-19T15:30:00.000Z',
    },
  },
};

const errorSchema = {
  type: 'object',
  properties: {
    error: {
      type: 'string',
      description: 'Mensaje descriptivo del error ocurrido',
    },
  },
};

export async function orderRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/api/orders', {
    schema: {
      tags: ['orders'],
      summary: 'Listar todas las órdenes',
      description: 'Retorna el historial completo de órdenes registradas en el sistema, en todos sus estados.',
      response: {
        200: {
          description: 'Lista de órdenes obtenida exitosamente',
          type: 'array',
          items: orderSchema,
        },
        500: {
          description: 'Error interno al consultar las órdenes',
          ...errorSchema,
        },
      },
    },
  }, async (_request, reply) => {
    try {
      return reply.code(200).send(orderRepository.findAll());
    } catch {
      return reply.code(500).send({ error: 'Failed to fetch orders' });
    }
  });

  fastify.post<{ Body: CreateOrderBody }>('/api/orders', {
    schema: {
      tags: ['orders'],
      summary: 'Crear una nueva orden',
      description: `Crea una orden con estado inicial PENDING. El proceso:
1. Valida que \`items\` no esté vacío.
2. Consulta cada producto en products-api para obtener precio y verificar stock.
3. Rechaza si el stock disponible es insuficiente para cualquier ítem.
4. Calcula el total sumando \`priceAtPurchase × quantity\` de cada ítem.
5. Guarda el precio al momento de la compra (no se ve afectado por cambios futuros en el precio del producto).`,
      body: {
        type: 'object',
        required: ['items'],
        properties: {
          customerName: {
            type: 'string',
            description: 'Nombre del cliente. Por defecto: "Usuario Actual".',
            example: 'Juan Pérez',
          },
          tableNumber: {
            type: 'string',
            description: 'Mesa asignada. Por defecto: "Virtual" para pedidos sin mesa.',
            example: 'A1',
          },
          items: {
            type: 'array',
            minItems: 1,
            description: 'Lista de productos a ordenar. Debe contener al menos un ítem.',
            items: {
              type: 'object',
              required: ['productId', 'quantity'],
              properties: {
                productId: {
                  type: 'string',
                  description: 'ID del producto en products-api. Debe existir y tener stock suficiente.',
                  example: '1',
                },
                quantity: {
                  type: 'number',
                  minimum: 1,
                  description: 'Cantidad solicitada. Debe ser mayor a 0 y no superar el stock disponible.',
                  example: 2,
                },
              },
            },
          },
        },
      },
      response: {
        201: {
          description: 'Orden creada exitosamente con estado PENDING',
          ...orderSchema,
        },
        400: {
          description: 'El campo items está ausente o vacío',
          ...errorSchema,
        },
        500: {
          description: 'Error de negocio: producto no encontrado, stock insuficiente, o error interno',
          ...errorSchema,
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { items, customerName, tableNumber } = request.body;

      if (!items || items.length === 0) {
        return reply.code(400).send({ error: 'Items are required' });
      }

      const resolvedItems: OrderItem[] = [];

      for (const item of items) {
        const product = await productService.getProduct(item.productId);
        if (!product) {
          return reply.code(500).send({ error: `Product ${item.productId} not found` });
        }
        if (product.stock < item.quantity) {
          return reply.code(500).send({ error: `Insufficient stock for ${product.name}` });
        }
        resolvedItems.push({
          productId: item.productId,
          quantity: item.quantity,
          priceAtPurchase: product.price,
        });
      }

      const total = resolvedItems.reduce(
        (sum, item) => sum + item.priceAtPurchase * item.quantity,
        0
      );

      const order = orderRepository.create({
        customerName: customerName ?? 'Usuario Actual',
        tableNumber: tableNumber ?? 'Virtual',
        items: resolvedItems,
        total,
      });

      return reply.code(201).send(order);
    } catch {
      return reply.code(500).send({ error: 'Failed to create order' });
    }
  });

  fastify.patch<{ Params: { id: string }; Body: UpdateOrderBody }>('/api/orders/:id', {
    schema: {
      tags: ['orders'],
      summary: 'Actualizar el estado de una orden',
      description: `Cambia el estado de una orden existente. Comportamiento especial al transicionar a **READY**:
- Si la orden aún no estaba en READY, descuenta automáticamente el stock de cada ítem en products-api.
- El descuento ocurre una sola vez (si ya estaba en READY, no se vuelve a descontar).

Estados válidos: \`PENDING\` → \`PREPARING\` → \`READY\` → \`DELIVERED\`. \`CANCELLED\` puede aplicarse en cualquier momento.`,
      params: {
        type: 'object',
        properties: {
          id: {
            type: 'string',
            description: 'ID único de la orden a actualizar',
            example: 'a3f1c2d4-1234-4abc-8def-000000000001',
          },
        },
        required: ['id'],
      },
      body: {
        type: 'object',
        required: ['status'],
        properties: {
          status: {
            type: 'string',
            enum: VALID_STATUSES,
            description: `Nuevo estado de la orden. Valores permitidos: ${VALID_STATUSES.join(', ')}.`,
            example: 'READY',
          },
        },
      },
      response: {
        200: {
          description: 'Estado actualizado exitosamente. Retorna la orden completa con el nuevo estado.',
          ...orderSchema,
        },
        400: {
          description: 'El campo status está ausente o tiene un valor inválido',
          ...errorSchema,
        },
        404: {
          description: 'No existe una orden con el ID proporcionado',
          ...errorSchema,
        },
        500: {
          description: 'Error al descontar stock en products-api o error interno del servidor',
          ...errorSchema,
        },
      },
    },
  }, async (request, reply) => {
    const { id } = request.params;
    try {
      const { status } = request.body;

      if (!status) {
        return reply.code(400).send({ error: 'Status is required' });
      }

      if (!VALID_STATUSES.includes(status as OrderStatus)) {
        return reply.code(400).send({ error: `Invalid status. Valid values: ${VALID_STATUSES.join(', ')}` });
      }

      const order = orderRepository.findById(id);
      if (!order) {
        return reply.code(404).send({ error: `Order ${id} not found` });
      }

      const newStatus = status as OrderStatus;

      if (newStatus === OrderStatus.READY && order.status !== OrderStatus.READY) {
        for (const item of order.items) {
          const product = await productService.getProduct(item.productId);
          if (!product) {
            return reply.code(500).send({ error: `Failed to update order ${id} to READY` });
          }
          await productService.deductStock(item.productId, product.stock, item.quantity);
        }
      }

      const updated = orderRepository.updateStatus(id, newStatus);
      return reply.code(200).send(updated);
    } catch {
      return reply.code(500).send({ error: `Failed to update order ${id} to ${request.body?.status ?? ''}` });
    }
  });
}
