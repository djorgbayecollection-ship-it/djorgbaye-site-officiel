import { Link } from 'react-router-dom';
import { Heart, ShoppingCart, Star, Sparkles } from 'lucide-react';
import { Product } from '../../data/demoProducts';
import { useAppStore } from '../../store/useAppStore';
import { formatCurrency } from '../../lib/utils';
import { pickLocalized } from '../../lib/i18n';
import { Product3DThumb } from '../3d/Product3DThumb';

type ExtendedProduct = Product & {
  description?: string | null;
  descriptionAr?: string | null;
  basePriceXof?: number | null;
  compareAtXof?: number | null;
  brand?: string | null;
  isFeatured?: boolean;
  variants?: Array<{
    id?: string;
    size?: string;
    colorName?: string;
    colorHex?: string | null;
    priceXof?: number | null;
    stockQty?: number;
    availableQty?: number;
    isActive?: boolean;
  }>;
};

export function ProductCard({ product }: { product: Product }) {
  const { t, language, favorites, toggleFavorite, addToCart } = useAppStore();
  const ext = product as ExtendedProduct;

  const isFavorite = favorites.includes(product.id);

  const name = pickLocalized(language, product.name, product.nameAr);
  const category = pickLocalized(language, product.category, product.categoryAr);
  const description = pickLocalized(
    language,
    ext.description ?? '',
    ext.descriptionAr ?? undefined
  ).trim();

  const activeVariants = (ext.variants ?? []).filter((v) => v.isActive !== false);
  const variantMinPrice = activeVariants
    .map((v) => v.priceXof)
    .filter((p): p is number => typeof p === 'number' && p > 0)
    .sort((a, b) => a - b)[0];

  const effectivePrice =
    typeof product.price === 'number' && product.price > 0
      ? product.price
      : typeof ext.basePriceXof === 'number' && ext.basePriceXof > 0
        ? ext.basePriceXof
        : variantMinPrice ?? 0;

  const originalPrice =
    typeof product.originalPrice === 'number' && product.originalPrice > 0
      ? product.originalPrice
      : typeof ext.compareAtXof === 'number' && ext.compareAtXof > 0
        ? ext.compareAtXof
        : undefined;

  const hasDiscount =
    typeof originalPrice === 'number' &&
    effectivePrice > 0 &&
    originalPrice > effectivePrice;

  const discountPct = hasDiscount
    ? Math.round(((originalPrice - effectivePrice) / originalPrice) * 100)
    : 0;

  const totalAvailable = activeVariants.reduce((sum, v) => {
    const qty =
      typeof v.availableQty === 'number'
        ? v.availableQty
        : typeof v.stockQty === 'number'
          ? v.stockQty
          : 0;
    return sum + Math.max(0, qty);
  }, 0);

  const colors = Array.from(
    new Map(
      activeVariants
        .filter((v) => v.colorHex)
        .map((v) => [v.colorHex!.toLowerCase(), v.colorHex!])
    ).values()
  ).slice(0, 4);

  const currency = product.currency || 'XOF';
  const productHref = `/products/${product.slug ?? product.id}`;

  return (
    <div className="group relative bg-white rounded-2xl hover:shadow-lg transition-all duration-300 overflow-hidden border border-gray-100 flex flex-col">
      <div className="absolute top-3 start-3 z-10 flex flex-col gap-1">
        {product.isDemo && (
          <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-md">
            {t('demoDataNotice')}
          </span>
        )}
        {!product.isDemo && ext.isFeatured && (
          <span className="inline-flex items-center gap-1 bg-orange-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-sm">
            <Sparkles className="w-2.5 h-2.5" />
            {ext.brand || 'DJOR-GBAYE'}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => toggleFavorite(product.id)}
        className="absolute top-3 end-3 z-10 p-2 bg-white/90 rounded-full shadow-sm hover:bg-white transition"
        aria-label="Toggle Favorite"
      >
        <Heart
          className={`w-4 h-4 ${
            isFavorite ? 'fill-red-500 text-red-500' : 'text-gray-400'
          }`}
        />
      </button>

      <Link
        to={productHref}
        className="block relative aspect-square overflow-hidden bg-gray-50"
      >
        <Product3DThumb
          modelUrl={product.modelUrl}
          image={product.image}
          alt={name}
          imageClassName="p-6 group-hover:scale-105 transition-transform duration-500"
        />
        {hasDiscount && (
          <span className="absolute bottom-3 start-3 bg-orange-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
            -{discountPct}%
          </span>
        )}
      </Link>

      <div className="p-4 flex flex-col flex-grow">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="text-[11px] text-gray-400 uppercase tracking-wider truncate">
            {category || ext.brand || 'DJOR-GBAYE'}
          </span>
          {activeVariants.length > 0 && (
            <span
              className={`text-[10px] font-semibold shrink-0 ${
                totalAvailable > 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {totalAvailable > 0 ? `${totalAvailable} dispo` : 'Rupture'}
            </span>
          )}
        </div>

        <Link to={productHref} className="block">
          <h3 className="text-sm font-semibold text-gray-900 line-clamp-1 group-hover:text-orange-600 transition-colors">
            {name}
          </h3>
        </Link>

        {description && (
          <p className="text-xs text-gray-500 line-clamp-2 mt-1">
            {description}
          </p>
        )}

        <div className="flex items-center justify-between gap-2 mt-2">
          {typeof product.rating === 'number' ? (
            <div className="flex items-center gap-1">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              <span className="text-xs text-gray-500">
                {product.rating.toFixed(1)}
              </span>
            </div>
          ) : (
            <span />
          )}

          {colors.length > 0 && (
            <div className="flex items-center gap-1" title="Couleurs disponibles">
              {colors.map((hex) => (
                <span
                  key={hex}
                  className="w-3 h-3 rounded-full border border-black/15"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="mt-auto pt-3 flex items-center justify-between gap-2">
          <div className="flex flex-col">
            {effectivePrice > 0 ? (
              <>
                <span className="text-base font-extrabold text-gray-900 leading-tight">
                  {formatCurrency(effectivePrice, currency, language)}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-gray-400 line-through">
                    {formatCurrency(originalPrice!, currency, language)}
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs text-gray-500">
                {t('priceUnavailable')}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => addToCart(product.id, product)}
            disabled={activeVariants.length > 0 && totalAvailable <= 0}
            className="p-2 bg-orange-50 text-orange-600 rounded-lg hover:bg-orange-600 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors shrink-0"
            aria-label={t('addToCart')}
          >
            <ShoppingCart className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}