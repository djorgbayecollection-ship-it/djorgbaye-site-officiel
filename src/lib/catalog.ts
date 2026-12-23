import { DEMO_PRODUCTS, type Product } from '../data/demoProducts';

export const DEAL_PRODUCT_IDS: string[] = [];

export function dealProducts(): Product[] {
  return DEAL_PRODUCT_IDS
    .map((id) => DEMO_PRODUCTS.find((product) => product.id === id))
    .filter((product): product is Product => Boolean(product));
}

export function discountPercent(product: Product): number {
  if (!product.originalPrice || !product.price) return 0;
  if (product.originalPrice <= product.price) return 0;
  return Math.round((1 - product.price / product.originalPrice) * 100);
}

/**
 * Retourne exclusivement les produits issus du back-office / API.
 */
export function mergeCatalog(apiProducts: Product[]): Product[] {
  return Array.isArray(apiProducts) ? apiProducts : [];
}