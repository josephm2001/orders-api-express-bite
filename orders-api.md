# Orders API Specification

## Objetivo
Esta especificación describe el contrato de la API de Orders del proyecto para facilitar su implementación como microservicio en **TypeScript + Fastify**.

## Base URL
- `/api/orders`

## Modelo de datos (Order)

```json
{
  "id": "742",
  "customerName": "Usuario Actual",
  "items": [
    {
      "productId": "1",
      "quantity": 2,
      "priceAtPurchase": 14500
    }
  ],
  "total": 29000,
  "status": "PENDING",
  "createdAt": "2026-03-19T15:30:00.000Z",
  "tableNumber": "Virtual"
}
```

### `status` usado en el proyecto
- `PENDING`
- `PREPARING`
- `READY`
- `DELIVERED`
- `CANCELLED`

---

## Endpoints disponibles

## 1) GET `/api/orders`

**Descripción**: Obtiene el listado completo de órdenes registradas.

### Input JSON
No recibe body.


### Output JSON (200)

```json
[
  {
    "id": "742",
    "customerName": "Usuario Actual",
    "items": [
      {
        "productId": "1",
        "quantity": 2,
        "priceAtPurchase": 14500
      },
      {
        "productId": "2",
        "quantity": 1,
        "priceAtPurchase": 5500
      }
    ],
    "total": 34500,
    "status": "PENDING",
    "createdAt": "2026-03-19T15:30:00.000Z",
    "tableNumber": "A1"
  }
]
```

### Errores
- **500**

```json
{
  "error": "Failed to fetch orders"
}
```

---

## 2) POST `/api/orders`
Crea una nueva orden:
- valida que exista `items` y que no esté vacío;
- obtiene cada producto por `productId`;
- valida stock suficiente;
- calcula `total`;
- guarda `priceAtPurchase` por ítem;
- crea la orden con estado inicial `PENDING`.

### Input JSON

```json
{
  "customerName": "Usuario Actual",
  "tableNumber": "A1",
  "items": [
    {
      "productId": "1",
      "quantity": 2
    },
    {
      "productId": "2",
      "quantity": 1
    }
  ]
}
```

### Defaults aplicados
Si faltan campos:
- `customerName` => `"Usuario Actual"`
- `tableNumber` => `"Virtual"`

### Output JSON (201)

```json
{
  "id": "742",
  "customerName": "Usuario Actual",
  "items": [
    {
      "productId": "1",
      "quantity": 2,
      "priceAtPurchase": 14500
    },
    {
      "productId": "2",
      "quantity": 1,
      "priceAtPurchase": 5500
    }
  ],
  "total": 34500,
  "status": "PENDING",
  "createdAt": "2026-03-19T15:30:00.000Z",
  "tableNumber": "A1"
}
```

### Errores
- **400** (body inválido)

```json
{
  "error": "Items are required"
}
```

- **500** (errores de negocio/infraestructura)

```json
{
  "error": "Product 99 not found"
}
```

```json
{
  "error": "Insufficient stock for Café de Especialidad"
}
```

```json
{
  "error": "Failed to create order"
}
```

---

## 3) PATCH `/api/orders/{id}`
Actualiza el estado de una orden existente.

Cuando el nuevo estado es `READY` y la orden aún no estaba en `READY`, se descuenta inventario por cada ítem (`-quantity`) en Products.

### Input JSON

```json
{
  "status": "READY"
}
```

### Output JSON (200)

```json
{
  "id": "742",
  "customerName": "Usuario Actual",
  "items": [
    {
      "productId": "1",
      "quantity": 2,
      "priceAtPurchase": 14500
    }
  ],
  "total": 29000,
  "status": "READY",
  "createdAt": "2026-03-19T15:30:00.000Z",
  "tableNumber": "A1"
}
```

### Errores
- **400**

```json
{
  "error": "Status is required"
}
```

- **404**

```json
{
  "error": "Order 742 not found"
}
```

- **500**

```json
{
  "error": "Failed to update order 742 to READY"
}
```

```json
{
  "error": "Internal server error"
}
```

---

## Consideraciones técnicas y lógicas
### Identificación
- Los IDs de órdenes deben ser únicos
- Recomendado usar UUID v4 o similar para garantizar unicidad global

### Persistencia
- Las órdenes deben almacenarse en una base de datos persistente
- El estado de cada orden debe mantenerse entre sesiones

### Cálculo de total
- Se calcula sumando `priceAtPurchase * quantity` para cada item
- El precio se captura al momento de crear la orden (no cambia con actualizaciones posteriores de precios en Products)

### Descuento de stock
- Ocurre automáticamente al cambiar el status a `READY` por primera vez
- Solo se descuenta si la orden está en estado diferente a `READY` antes de la actualización
- El descuento se aplica en el repositorio de Products

### Flujo de la orden
1. Cliente crea orden con `POST /api/orders`
2. Sistema registra orden con status `PENDING`
3. Cuando la orden está lista, cambiar a `READY` con `PATCH /api/orders/{id}`
4. En ese momento se descuenta automáticamente del inventario de Products
5. Estados intermedios (`PREPARING`, `DELIVERED`, `CANCELLED`) pueden utilizarse según lógica del negocio

### Validaciones
- `items` no debe estar vacío
- `productId` en cada item debe existir en Products
- `quantity` debe ser número positivo
- Stock disponible en Products debe ser >= cantidad solicitada
- `status` debe ser uno de los valores definidos (enum)
- `customerName` no debe estar vacío
- `tableNumber` no debe estar vacío
