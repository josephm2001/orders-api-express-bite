import 'dotenv/config';

interface Config {
  port: number;
  productsApiUrl: string;
}

export const config: Config = {
  port: Number(process.env.PORT ?? 3002),
  productsApiUrl: process.env.PRODUCTS_API_URL ?? 'http://localhost:3001',
};
