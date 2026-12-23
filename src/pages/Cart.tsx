import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2, ArrowRight, Minus, Plus, ShoppingBag } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { Product } from '../data/demoProducts';
import { cartService, getToken, productService } from '../services/api';
import { mapBackendProduct } from '../lib/mappers';
import { formatCurrency } from '../lib/utils';
import { pickLocalized } from '../lib/i18n';
import { Product3DThumb } from '../components/3d/Product3DThumb';

type SupportedLanguage = 'fr' | 'en' | 'ar';

interface BackendVariantLine {
  id?: string;
  productId?: string;
  imageUrl?: string;
  primaryImageUrl?: string;
  images?: unknown[];
  product?: Record<string, unknown>;
}

interface BackendCartItem {
  id: string;
  variantId?: string;
  productId?: string;
  quantity: number;
  availableQty?: number;
  inStock?: boolean;
  unitPriceXof?: number;
  image?: string;
  imageUrl?: string;
  images?: unknown[];
  product?: Record<string, unknown>;
  variant?: BackendVariantLine;
}

interface BackendCartPayload {
  id?: string;
  userId?: string;
  updatedAt?: string;
  items?: BackendCartItem[];
  lines?: BackendCartItem[];
  subtotalXof?: number;
  summary?: {
    totalItems?: number;
    subtotalXof?: number;
    currency?: string;
  };
}

type CartProductExtended = Product & {
  defaultVariantId?: string;
  availableStock?: number;
  variants?: Array<{ id?: string; availableQty?: number; stockQty?: number; isActive?: boolean }>;
};

function toSupportedLanguage(lang: unknown): SupportedLanguage {
  return lang === 'en' || lang === 'ar' ? lang : 'fr';
}

function resolveVariantId(product: CartProductExtended, itemVariantId?: string): string | undefined {
  if (itemVariantId) return itemVariantId;
  if (product.defaultVariantId) return product.defaultVariantId;
  const active = (product.variants ?? []).find((v) => v.isActive !== false && v.id);
  return active?.id ?? product.variants?.[0]?.id;
}

function resolveLineProductKey(line: BackendCartItem): string | undefined {
  const prod = line.product;
  const variantProd = line.variant?.product;

  const slug =
    (typeof prod?.slug === 'string' && prod.slug.trim()) ||
    (typeof variantProd?.slug === 'string' && variantProd.slug.trim());
  if (slug) return slug;

  const raw =
    line.productId ??
    line.variant?.productId ??
    (typeof prod?.id === 'string' ? prod.id : undefined) ??
    (typeof variantProd?.id === 'string' ? variantProd.id : undefined);
  return raw ? String(raw) : undefined;
}

function pickFirstImageUrl(source: unknown): string {
  if (!source || typeof source !== 'object') return '';
  const obj = source as Record<string, unknown>;

  if (typeof obj.image === 'string' && obj.image.trim()) return obj.image.trim();
  if (typeof obj.imageUrl === 'string' && obj.imageUrl.trim()) return obj.imageUrl.trim();
  if (typeof obj.primaryImageUrl === 'string' && obj.primaryImageUrl.trim()) {
    return obj.primaryImageUrl.trim();
  }
  if (typeof obj.thumbnailUrl === 'string' && obj.thumbnailUrl.trim()) {
    return obj.thumbnailUrl.trim();
  }

  if (Array.isArray(obj.images) && obj.images.length > 0) {
    const sorted = [...obj.images].sort((a: any, b: any) =>
      a?.isPrimary ? -1 : b?.isPrimary ? 1 : 0,
    );
    const first = sorted[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first && typeof first === 'object') {
      const candidate =
        (first as { url?: string; src?: string }).url ||
        (first as { url?: string; src?: string }).src;
      if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    }
  }

  return '';
}

function extractLineImage(line: BackendCartItem, fallback?: Product): string {
  return (
    pickFirstImageUrl(line.product) ||
    pickFirstImageUrl(line.variant?.product) ||
    pickFirstImageUrl(line.variant) ||
    pickFirstImageUrl(line) ||
    fallback?.image ||
    ''
  );
}

function extractCartContainer(raw: unknown): BackendCartPayload | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  if (obj.cart && typeof obj.cart === 'object') {
    return obj.cart as BackendCartPayload;
  }
  if (obj.data && typeof obj.data === 'object') {
    const inner = obj.data as Record<string, unknown>;
    if (inner.cart && typeof inner.cart === 'object') {
      return inner.cart as BackendCartPayload;
    }
    return inner as BackendCartPayload;
  }
  return obj as BackendCartPayload;
}

export function Cart() {
  const { cart, addToCart, decreaseQuantity, removeFromCart, language, t } = useAppStore();
  const navigate = useNavigate();
  const safeLanguage = toSupportedLanguage(language);

  const [hydratedProducts, setHydratedProducts] = useState<Record<string, Product>>({});
  const [serverCartItems, setServerCartItems] = useState<BackendCartItem[] | null>(null);
  const [serverSubtotalXof, setServerSubtotalXof] = useState<number | null>(null);
  const [serverCurrency, setServerCurrency] = useState<string>('XOF');
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [cartError, setCartError] = useState<string | null>(null);

  const failedProductKeysRef = useRef<Set<string>>(new Set());

  const isAuthenticated = Boolean(getToken());

  const applyServerCart = (rawPayload: unknown) => {
    const cartData = extractCartContainer(rawPayload);
    if (!cartData) return;

    const items = Array.isArray(cartData.items)
      ? cartData.items
      : Array.isArray(cartData.lines)
        ? cartData.lines
        : null;

    if (items) setServerCartItems(items);

    const subtotalFromSummary = cartData.summary?.subtotalXof;
    if (typeof subtotalFromSummary === 'number') {
      setServerSubtotalXof(subtotalFromSummary);
    } else if (typeof cartData.subtotalXof === 'number') {
      setServerSubtotalXof(cartData.subtotalXof);
    }

    if (typeof cartData.summary?.currency === 'string' && cartData.summary.currency.trim()) {
      setServerCurrency(cartData.summary.currency.trim());
    }
  };

  const refreshServerCart = async () => {
    const res = await cartService.get();
    applyServerCart(res?.data ?? res);
  };

  useEffect(() => {
    if (!isAuthenticated) {
      setServerCartItems(null);
      setServerSubtotalXof(null);
      return;
    }

    let active = true;
    cartService
      .get()
      .then((res) => {
        if (!active) return;
        applyServerCart(res?.data ?? res);
      })
      .catch(() => {
        if (active) {
          setServerCartItems(null);
          setServerSubtotalXof(null);
        }
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    let active = true;

    const localMissingKeys = cart
      .map((item) => {
        if (item.product?.image || item.id.startsWith('demo-')) return null;
        const slug = item.product?.slug?.trim();
        const key = slug || item.id;
        if (!key || hydratedProducts[key] || failedProductKeysRef.current.has(key)) {
          return null;
        }
        return key;
      })
      .filter((key): key is string => Boolean(key));

    const serverMissingKeys = (serverCartItems ?? [])
      .map((line) => {
        const key = resolveLineProductKey(line);
        if (!key || key.startsWith('demo-')) return null;
        if (hydratedProducts[key] || failedProductKeysRef.current.has(key)) return null;
        const hasImg = Boolean(extractLineImage(line));
        return hasImg ? null : key;
      })
      .filter((key): key is string => Boolean(key));

    const missingKeys = Array.from(new Set([...localMissingKeys, ...serverMissingKeys]));
    if (missingKeys.length === 0) return;

    Promise.all(
      missingKeys.map(async (key) => {
        try {
          const res = await productService.getProduct(key);
          if (res?.data) {
            return [key, mapBackendProduct(res.data)] as const;
          }
          failedProductKeysRef.current.add(key);
        } catch {
          failedProductKeysRef.current.add(key);
        }
        return null;
      }),
    ).then((entries) => {
      if (!active) return;
      const updates: Record<string, Product> = {};
      for (const entry of entries) {
        if (entry) {
          const [key, mapped] = entry;
          updates[key] = mapped;
          if (mapped.id) updates[mapped.id] = mapped;
          if (mapped.slug) updates[mapped.slug] = mapped;
        }
      }
      if (Object.keys(updates).length > 0) {
        setHydratedProducts((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [cart, serverCartItems, hydratedProducts]);

  const usingServerCart = isAuthenticated && serverCartItems !== null;

  const cartDetails = usingServerCart
    ? serverCartItems.map((line) => {
        const productKey = resolveLineProductKey(line) ?? line.id;
        const rawProductObj = line.product ?? line.variant?.product ?? line.variant;
        const mappedProduct = rawProductObj ? mapBackendProduct(rawProductObj) : undefined;
        const localMatch = cart.find(
          (c) =>
            c.id === productKey ||
            c.product?.id === productKey ||
            c.product?.slug === productKey ||
            (mappedProduct?.id && (c.id === mappedProduct.id || c.product?.id === mappedProduct.id)),
        )?.product;
        const hydratedMatch =
          hydratedProducts[productKey] ||
          (mappedProduct?.id ? hydratedProducts[mappedProduct.id] : undefined) ||
          (mappedProduct?.slug ? hydratedProducts[mappedProduct.slug] : undefined);

        const resolvedImage =
          extractLineImage(line, mappedProduct) ||
          hydratedMatch?.image ||
          localMatch?.image ||
          '';

        const product: CartProductExtended = {
          ...(localMatch ?? {}),
          ...(hydratedMatch ?? {}),
          ...(mappedProduct ?? {}),
          id: mappedProduct?.id || hydratedMatch?.id || localMatch?.id || productKey,
          name:
            mappedProduct?.name ||
            hydratedMatch?.name ||
            localMatch?.name ||
            (safeLanguage === 'fr' ? 'Article' : safeLanguage === 'ar' ? 'منتج' : 'Item'),
          description:
            mappedProduct?.description ||
            hydratedMatch?.description ||
            localMatch?.description ||
            '',
          image: resolvedImage,
          category:
            mappedProduct?.category ||
            hydratedMatch?.category ||
            localMatch?.category ||
            'Catalogue',
          currency:
            mappedProduct?.currency ||
            hydratedMatch?.currency ||
            localMatch?.currency ||
            serverCurrency ||
            'XOF',
          price:
            typeof line.unitPriceXof === 'number' && line.unitPriceXof > 0
              ? line.unitPriceXof
              : mappedProduct?.price || hydratedMatch?.price || localMatch?.price || 0,
          inStock: line.inStock ?? mappedProduct?.inStock ?? true,
          isDemo: false,
        };

        return {
          lineId: line.id,
          id: product.id || line.id,
          variantId: line.variantId ?? line.variant?.id,
          quantity: line.quantity,
          availableQty: line.availableQty ?? product.availableStock,
          inStock: product.inStock,
          product,
        };
      })
    : cart.map((item) => {
        const lookupKey = item.product?.slug?.trim() || item.id;
        const hydratedMatch =
          hydratedProducts[lookupKey] ||
          hydratedProducts[item.id] ||
          (item.product?.id ? hydratedProducts[item.product.id] : undefined);
        const product: CartProductExtended = {
          ...(hydratedMatch ?? {}),
          ...(item.product ?? {}),
          id: item.product?.id || hydratedMatch?.id || item.id,
          name:
            item.product?.name ||
            hydratedMatch?.name ||
            (safeLanguage === 'fr' ? 'Article' : safeLanguage === 'ar' ? 'منتج' : 'Item'),
          description: item.product?.description || hydratedMatch?.description || '',
          image: item.product?.image || hydratedMatch?.image || '',
          category: item.product?.category || hydratedMatch?.category || 'Catalogue',
          currency: item.product?.currency || hydratedMatch?.currency || 'XOF',
          inStock: item.product?.inStock ?? true,
          isDemo: false,
        };
        return {
          lineId: item.id,
          id: item.id,
          variantId: product.defaultVariantId,
          quantity: item.quantity,
          availableQty: product.availableStock,
          inStock: product.inStock,
          product,
        };
      });

  const computedSubtotal = cartDetails.reduce(
    (sum, item) => sum + (item.product?.price || 0) * item.quantity,
    0,
  );
  const subtotal =
    usingServerCart && typeof serverSubtotalXof === 'number'
      ? serverSubtotalXof
      : computedSubtotal;

  const grandTotal = subtotal;

  const currency = cartDetails[0]?.product?.currency || serverCurrency || 'XOF';
  const removeLabel =
    safeLanguage === 'ar' ? 'إزالة' : safeLanguage === 'en' ? 'Remove' : 'Supprimer';
  const freeShippingLabel =
    safeLanguage === 'ar' ? 'مجاني' : safeLanguage === 'en' ? 'Free' : 'Gratuit';

  const handleIncrease = async (entry: (typeof cartDetails)[number]) => {
    setCartError(null);
    if (!usingServerCart) {
      addToCart(entry.id, entry.product);
      return;
    }

    const nextQty = entry.quantity + 1;
    setSyncingId(entry.lineId);
    try {
      const res = await cartService.updateItem(entry.lineId, nextQty);
      applyServerCart(res?.data ?? res);
      await refreshServerCart();
    } catch {
      const variantId = resolveVariantId(entry.product, entry.variantId);
      if (variantId) {
        try {
          const res = await cartService.addItem(variantId, 1);
          applyServerCart(res?.data ?? res);
          await refreshServerCart();
          return;
        } catch (err) {
          console.error('[Cart] handleIncrease fallback failed:', err);
        }
      }
      setCartError(
        safeLanguage === 'en'
          ? 'Unable to update item quantity.'
          : 'Impossible de mettre à jour la quantité.',
      );
    } finally {
      setSyncingId(null);
    }
  };

  const handleDecrease = async (entry: (typeof cartDetails)[number]) => {
    setCartError(null);
    if (!usingServerCart) {
      decreaseQuantity(entry.id);
      return;
    }
    const nextQty = entry.quantity - 1;
    setSyncingId(entry.lineId);
    try {
      const res = await cartService.updateItem(entry.lineId, Math.max(0, nextQty));
      applyServerCart(res?.data ?? res);
      await refreshServerCart();
    } catch (err) {
      console.error('[Cart] handleDecrease failed:', err);
      setCartError(
        safeLanguage === 'en'
          ? 'Unable to update item quantity.'
          : 'Impossible de mettre à jour la quantité.',
      );
    } finally {
      setSyncingId(null);
    }
  };

  const handleRemove = async (entry: (typeof cartDetails)[number]) => {
    setCartError(null);
    if (!usingServerCart) {
      removeFromCart(entry.id);
      return;
    }
    setSyncingId(entry.lineId);
    try {
      const res = await cartService.removeItem(entry.lineId);
      applyServerCart(res?.data ?? res);
      await refreshServerCart();
    } catch (err) {
      console.error('[Cart] handleRemove failed:', err);
      setCartError(
        safeLanguage === 'en'
          ? 'Unable to remove item.'
          : "Impossible de supprimer l'article.",
      );
    } finally {
      setSyncingId(null);
    }
  };

  if (cartDetails.length === 0) {
    return (
      <div className="container mx-auto px-4 py-32 text-center flex flex-col items-center bg-cream min-h-screen">
        <div className="w-24 h-24 bg-orange-50 rounded-full flex items-center justify-center mb-6">
          <ShoppingBag className="w-10 h-10 text-orange-600" />
        </div>
        <h2 className="text-3xl font-black text-gray-900 mb-4">{t('emptyCart')}</h2>
        <p className="text-gray-500 mb-8 max-w-md">{t('emptyCartDesc')}</p>
        <Link
          to="/products"
          className="bg-orange-600 text-white px-8 py-3.5 rounded-full font-bold hover:bg-orange-700 hover:shadow-lg transition-all"
        >
          {t('startShopping')}
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-cream min-h-screen">
      <div className="container mx-auto px-4 py-10 max-w-6xl">
        <h1 className="text-2xl md:text-3xl font-black text-gray-900 mb-8">
          {t('shoppingCart')}
        </h1>

        {cartError && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {cartError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Articles */}
          <div className="lg:col-span-2 space-y-4">
            {cartDetails.map((entry) => {
              const { product, quantity, lineId, availableQty, inStock } = entry;
              const displayName = pickLocalized(
                safeLanguage,
                product.name,
                (product as Product & { nameAr?: string }).nameAr,
              );
              const displayCategory = pickLocalized(
                safeLanguage,
                product.category,
                (product as Product & { categoryAr?: string }).categoryAr,
              );
              const itemCurrency = product.currency || 'XOF';
              const isBusy = syncingId === lineId;
              const reachedStockLimit =
                typeof availableQty === 'number' && quantity >= availableQty;

              return (
                <div
                  key={lineId}
                  className="flex flex-col sm:flex-row items-center gap-5 bg-white p-4 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition"
                >
                  <div className="w-28 h-28 sm:w-32 sm:h-32 shrink-0 bg-gray-50 rounded-xl overflow-hidden flex items-center justify-center">
                    <Product3DThumb
                      modelUrl={product.modelUrl}
                      image={product.image}
                      alt={displayName}
                      imageClassName="p-2"
                    />
                  </div>
                  <div className="flex-grow text-center sm:text-start">
                    <div className="flex items-center justify-center sm:justify-start gap-2">
                      <h3 className="font-bold text-lg text-gray-900 line-clamp-1">
                        {displayName}
                      </h3>
                      {inStock === false && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-600">
                          Rupture
                        </span>
                      )}
                    </div>
                    <p className="text-gray-400 text-xs mb-2">{displayCategory}</p>
                    <p className="text-orange-600 font-extrabold text-lg">
                      {formatCurrency(product.price || 0, itemCurrency, safeLanguage)}
                    </p>
                  </div>

                  <div className="flex flex-col items-center gap-3">
                    <div className="flex items-center gap-2 bg-gray-50 p-1 rounded-lg border border-gray-200">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDecrease(entry)}
                        className="p-1.5 hover:bg-white rounded-md shadow-sm transition text-gray-600 hover:text-orange-600 disabled:opacity-40"
                        aria-label="decrease"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-bold w-6 text-center text-sm">{quantity}</span>
                      <button
                        type="button"
                        disabled={isBusy || reachedStockLimit || inStock === false}
                        onClick={() => void handleIncrease(entry)}
                        className="p-1.5 hover:bg-white rounded-md shadow-sm transition text-gray-600 hover:text-orange-600 disabled:opacity-40"
                        aria-label="increase"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleRemove(entry)}
                      className="text-red-500 text-xs font-semibold hover:underline flex items-center gap-1 disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {removeLabel}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Récapitulatif */}
          <div className="lg:col-span-1">
            <div className="bg-white p-6 md:p-8 rounded-3xl border border-gray-100 shadow-sm sticky top-28">
              <h2 className="text-xl font-black text-gray-900 mb-6">{t('orderSummary')}</h2>

              <div className="flex justify-between mb-3 text-gray-600 text-sm">
                <span>{t('subtotal')}</span>
                <span className="font-semibold text-gray-900">
                  {formatCurrency(subtotal, currency, safeLanguage)}
                </span>
              </div>
              <div className="flex justify-between mb-6 text-gray-600 text-sm">
                <span>{t('shipping')}</span>
                <span className="text-orange-600 font-semibold">{freeShippingLabel}</span>
              </div>
              <div className="flex justify-between font-black text-2xl text-gray-900 border-t border-gray-100 pt-5 mb-6">
                <span>{t('total')}</span>
                <span className="text-orange-600">
                  {formatCurrency(grandTotal, currency, safeLanguage)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="w-full bg-orange-600 text-white py-3.5 rounded-xl font-bold hover:bg-orange-700 transition-all flex items-center justify-center gap-2 shadow-sm hover:shadow-md"
              >
                {t('checkout')}
                <ArrowRight className="w-5 h-5 rtl:rotate-180" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
