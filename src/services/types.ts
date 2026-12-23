/**
 * TypeScript interfaces for the Loqta storefront and backend API.
 */

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder?: number;
  isActive?: boolean;
}

export interface BrandDto {
  id: string;
  name: string;
  slug: string;
}

export interface ProductImageDto {
  id: string;
  url: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

/** Product as returned by catalog endpoints and mapped in the storefront */
export interface ProductDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Specifications are returned as an object (or occasionally JSON text). */
  specifications: Record<string, string>;
  priceCents: number;
  /** Formatted price string (e.g. "12000" or "1299.00"), may be "0.00". */
  price: string;
  currency: string;
  stockQuantity: number;
  inStock: boolean;
  sku: string | null;
  isActive: boolean;
  isFeatured: boolean;
  category: { id: string; name: string; slug: string };
  brand: BrandDto | null;
  images: ProductImageDto[];
  primaryImageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ProductListQuery {
  search?: string;
  category?: string;
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  featured?: boolean;
  sort?:
    | 'newest'
    | 'oldest'
    | 'price_asc'
    | 'price_desc'
    | 'name_asc'
    | 'name_desc';
  page?: number;
  pageSize?: number;
}

export interface CartItemDto {
  id: string;
  product: ProductDto;
  quantity: number;
  unitPriceCents: number;
  unitPrice: string;
  lineTotalCents: number;
  lineTotal: string;
  available: boolean;
}

export interface CartDto {
  id: string;
  items: CartItemDto[];
  itemCount: number;
  subtotalCents: number;
  subtotal: string;
  currency: string;
  updatedAt: string;
}

export interface UserDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: 'User' | 'Admin' | 'CLIENT' | 'STAFF' | 'ADMIN';
  preferredLang?: 'fr' | 'en' | 'ar';
  createdAt: string;
  updatedAt: string;
}

/** POST /auth/login | /auth/register */
export interface AuthResponse {
  user: UserDto;
  session?: { expiresAt: string };
  token?: string;
  accessToken?: string;
  refreshToken?: string;
}

/** Standard envelope shapes used by the frontend services. */
export interface ApiEnvelope<T> {
  data: T;
}

export interface ApiPaginated<T> {
  data: T[];
  meta: PaginationMeta;
}

/** GET /categories (list endpoint returns an array of categories). */
export type CategoriesResponse = CategoryDto[];