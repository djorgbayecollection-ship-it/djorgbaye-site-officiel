export interface Product {
  id: string;
  slug?: string;
  name: string;
  nameAr?: string;
  description: string;
  descriptionAr?: string;
  image: string;
  modelUrl?: string;
  category: string;
  categoryAr?: string;
  price?: number;
  currency?: string;
  originalPrice?: number;
  inStock: boolean;
  isDemo: boolean;
  rating?: number;
  specifications?: Record<string, string>;
  specificationsAr?: Record<string, string>;
}

/**
 * Aucun article en dur : tout le catalogue DJOR-GBAYE est géré et publié
 * depuis le back-office via l'API (/api/v1/catalog/products).
 */
export const DEMO_PRODUCTS: Product[] = [];