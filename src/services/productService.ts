const PRODUCTS_API_URL = process.env.PRODUCTS_API_URL ?? 'http://localhost:3001';

export interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
}

export async function getProduct(productId: string): Promise<Product | null> {
  const res = await fetch(`${PRODUCTS_API_URL}/api/products/${productId}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to fetch product ${productId}`);
  return res.json() as Promise<Product>;
}

export async function deductStock(productId: string, currentStock: number, quantity: number): Promise<void> {
  const newStock = currentStock - quantity;
  const res = await fetch(`${PRODUCTS_API_URL}/api/products/${productId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stock: newStock }),
  });
  if (!res.ok) throw new Error(`Failed to deduct stock for product ${productId}`);
}
