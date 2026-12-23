import { Product } from '../data/demoProducts';
import { resolveModelUrl } from '../data/modelRegistry';
import { resolveImageUrl } from './images';
import {
  resolveCategoryLabelFr,
  translateCategory,
  translateProductName,
} from './catalogAr';

interface BackendVariantLike {
  id?: string;
  sku?: string | null;
  size?: string;
  colorName?: string;
  colorHex?: string | null;
  price?: number | string | null;
  priceXof?: number | string | null;
  priceCents?: number | null;
  compareAtPrice?: number | string | null;
  stockQty?: number;
  reservedQty?: number;
  availableQty?: number;
  stockQuantity?: number;
  isActive?: boolean;
}

const API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';

function pickImage(item: any): string {
  const candidates = [
    item?.primaryImageUrl,
    item?.imageUrl,
    item?.thumbnailUrl,
    ...(Array.isArray(item?.images)
      ? [...item.images]
          .sort((a: any, b: any) => (a?.isPrimary ? -1 : b?.isPrimary ? 1 : 0))
          .map((image: any) => (typeof image === 'string' ? image : image?.url))
      : []),
  ];

  for (const candidate of candidates) {
    const resolved = resolveImageUrl(candidate, API_BASE_URL);
    if (resolved) return resolved;
  }

  return '';
}

function parseNumericAmount(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/\s+/g, '').replace(',', '.').replace(/[^\d.-]/g, '');
    const parsed = Number.parseFloat(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function normalizeVariants(item: any) {
  const rawVariants: BackendVariantLike[] = Array.isArray(item?.variants)
    ? item.variants
    : [];

  return rawVariants.map((v) => {
    const availableQty =
      typeof v.availableQty === 'number'
        ? Math.max(0, v.availableQty)
        : typeof v.stockQty === 'number'
          ? Math.max(0, v.stockQty - (typeof v.reservedQty === 'number' ? v.reservedQty : 0))
          : typeof v.stockQuantity === 'number'
            ? Math.max(0, v.stockQuantity)
            : 0;

    const priceXof =
      parseNumericAmount(v.priceXof) ||
      parseNumericAmount(v.price) ||
      (typeof v.priceCents === 'number' ? v.priceCents / 100 : 0) ||
      null;

    return {
      id: v.id,
      size: v.size,
      colorName: v.colorName,
      colorHex: v.colorHex ?? null,
      priceXof,
      stockQty: v.stockQty,
      reservedQty: v.reservedQty,
      availableQty,
      isActive: v.isActive !== false,
    };
  });
}

function resolvePrice(item: any, variants: ReturnType<typeof normalizeVariants>): {
  price: number;
  originalPrice?: number;
} {
  const activeVariantMinPrice = variants
    .filter((v) => v.isActive)
    .map((v) => v.priceXof)
    .filter((p): p is number => typeof p === 'number' && p > 0)
    .sort((a, b) => a - b)[0];

  const price =
    parseNumericAmount(item?.price) ||
    parseNumericAmount(item?.basePriceXof) ||
    parseNumericAmount(item?.packPriceXof) ||
    (typeof item?.priceCents === 'number' ? item.priceCents / 100 : 0) ||
    activeVariantMinPrice ||
    0;

  const rawComparePrice =
    item?.originalPrice ??
    item?.compareAtXof ??
    item?.compareAtPrice ??
    item?.comparePrice;

  const parsedCompare =
    rawComparePrice !== undefined && rawComparePrice !== null
      ? parseNumericAmount(rawComparePrice)
      : 0;

  return {
    price,
    originalPrice: parsedCompare > price ? parsedCompare : undefined,
  };
}

export function mapBackendProduct(item: any): Product & {
  defaultVariantId?: string;
  availableStock?: number;
  basePriceXof?: number | null;
  compareAtXof?: number | null;
  brand?: string | null;
  isFeatured?: boolean;
  variants?: ReturnType<typeof normalizeVariants>;
} {
  let specifications: Record<string, string> | undefined;
  let specificationsAr: Record<string, string> | undefined;

  if (item?.specifications) {
    if (typeof item.specifications === 'string') {
      try {
        const parsed = JSON.parse(item.specifications);
        if (parsed && typeof parsed === 'object') {
          specifications = parsed as Record<string, string>;
        }
      } catch {
        specifications = undefined;
      }
    } else if (typeof item.specifications === 'object') {
      specifications = item.specifications as Record<string, string>;
    }
  }

  if (item?.specificationsAr && typeof item.specificationsAr === 'object') {
    specificationsAr = item.specificationsAr as Record<string, string>;
  }

  const variants = normalizeVariants(item);
  const defaultVariantId =
    item?.defaultVariantId ?? item?.variantId ?? variants[0]?.id ?? undefined;

  const hasStockField = variants.length > 0 || typeof item?.stockQty === 'number';
  const availableQty =
    variants.length > 0
      ? variants.reduce((sum, v) => sum + (v.isActive ? v.availableQty : 0), 0)
      : typeof item?.stockQty === 'number'
        ? Math.max(0, item.stockQty - (typeof item?.reservedQty === 'number' ? item.reservedQty : 0))
        : 0;

  const modelUrl =
    item?.modelUrl ||
    item?.model3dUrl ||
    item?.model ||
    item?.glbUrl ||
    item?.gltfUrl ||
    item?.assetUrl ||
    resolveModelUrl(item?.nameFr ?? item?.name ?? '') ||
    undefined;

  const { price, originalPrice } = resolvePrice(item, variants);

  const inStock =
    typeof item?.inStock === 'boolean'
      ? item.inStock
      : hasStockField
        ? availableQty > 0
        : true;

  const rawCategoryName =
    typeof item?.category === 'string'
      ? item.category
      : item?.category?.nameFr || item?.category?.name || item?.category?.nameEn || 'Catalogue';

  const categoryName = resolveCategoryLabelFr(rawCategoryName) ?? rawCategoryName;

  const categorySlugOrName =
    typeof item?.category === 'object'
      ? item?.category?.slug ?? item?.category?.nameFr ?? item?.category?.name
      : item?.category;

  const productName = String(item?.nameFr ?? item?.name ?? item?.nameEn ?? '');
  const description = String(
    item?.descriptionFr ?? item?.description ?? item?.descriptionEn ?? ''
  ).trim();

  return {
    id: String(item?.id ?? ''),
    slug: item?.slug ? String(item.slug) : String(item?.id ?? ''),
    name: productName,
    nameAr: item?.nameAr ?? item?.name_ar ?? translateProductName(productName),
    description: description || 'Aucune description disponible pour cet article.',
    descriptionAr: item?.descriptionAr ?? item?.description_ar ?? undefined,
    image: pickImage(item),
    modelUrl,
    category: categoryName,
    categoryAr:
      item?.category?.nameAr ??
      item?.category?.name_ar ??
      translateCategory(categorySlugOrName),
    price,
    currency: item?.currency || 'XOF',
    originalPrice,
    inStock,
    isDemo: false,
    rating: typeof item?.rating === 'number' ? item.rating : undefined,
    specifications,
    specificationsAr,
    defaultVariantId,
    availableStock: hasStockField ? availableQty : undefined,
    basePriceXof:
      typeof item?.basePriceXof === 'number' ? item.basePriceXof : price || null,
    compareAtXof:
      typeof item?.compareAtXof === 'number' ? item.compareAtXof : originalPrice ?? null,
    brand: item?.brand ?? null,
    isFeatured: Boolean(item?.isFeatured),
    variants,
  };
}