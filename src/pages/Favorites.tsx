import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, ChevronLeft, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { DEMO_PRODUCTS, Product } from '../data/demoProducts';
import { ProductCard } from '../components/products/ProductCard';
import { favoriteService, productService } from '../services/api';
import { mapBackendProduct } from '../lib/mappers';

function extractFavoriteProductsPayload(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.favorites)) return obj.favorites;
    if (Array.isArray(obj.data)) return obj.data;
    if (obj.data && typeof obj.data === 'object') {
      const nested = obj.data as Record<string, unknown>;
      if (Array.isArray(nested.favorites)) return nested.favorites;
      if (Array.isArray(nested.items)) return nested.items;
      if (Array.isArray(nested.data)) return nested.data;
    }
  }
  return [];
}

function normalizeFavoriteProduct(entry: unknown): Product {
  if (entry && typeof entry === 'object') {
    const obj = entry as Record<string, unknown>;
    if (obj.product && typeof obj.product === 'object') {
      return mapBackendProduct(obj.product);
    }
  }
  return mapBackendProduct(entry);
}

export function Favorites() {
  const navigate = useNavigate();
  const { favorites, toggleFavorite, user, t, language } = useAppStore();
  const [favoriteProducts, setFavoriteProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadFavorites() {
      setLoading(true);
      setActionError(null);

      const apiProducts: Product[] = [];
      if (user) {
        try {
          const response = await favoriteService.list({ page: 1, pageSize: 100 });
          const rawItems = extractFavoriteProductsPayload(response);
          apiProducts.push(...rawItems.map(normalizeFavoriteProduct));
        } catch {
          // Repli sur les favoris locaux / store si l'API est indisponible
        }
      }

      const knownIds = new Set(apiProducts.map((p) => p.id));
      const extraIds = favorites.filter((id) => !knownIds.has(id));
      const extraProducts: Product[] = [];

      for (const id of extraIds) {
        const demoMatch = DEMO_PRODUCTS.find((p) => p.id === id || p.slug === id);
        if (demoMatch) {
          extraProducts.push(demoMatch);
          continue;
        }
        if (!id.startsWith('demo-')) {
          try {
            const detailRes = await productService.getProduct(id);
            if (detailRes?.data) {
              extraProducts.push(mapBackendProduct(detailRes.data));
            }
          } catch {
            // Ignore si l'article n'est plus disponible côté API
          }
        }
      }

      if (!cancelled) {
        setFavoriteProducts(user ? [...apiProducts, ...extraProducts] : extraProducts);
        setLoading(false);
      }
    }

    void loadFavorites();
    return () => {
      cancelled = true;
    };
  }, [user, favorites]);

  const handleRemoveFavorite = async (productId: string) => {
    setActionError(null);
    setRemovingId(productId);
    const previousProducts = favoriteProducts;

    // Mise à jour optimiste locale immédiate
    setFavoriteProducts((prev) => prev.filter((p) => p.id !== productId));

    try {
      if (user && !productId.startsWith('demo-')) {
        await favoriteService.remove(productId);
      }
      if (useAppStore.getState().favorites.includes(productId)) {
        await toggleFavorite(productId);
      }
    } catch {
      setFavoriteProducts(previousProducts);
      setActionError('Impossible de retirer ce produit des favoris.');
    } finally {
      setRemovingId(null);
    }
  };

  const handleToggleFavorite = async (productId: string) => {
    setActionError(null);
    setRemovingId(productId);
    const previousProducts = favoriteProducts;

    setFavoriteProducts((prev) => prev.filter((p) => p.id !== productId));

    try {
      await toggleFavorite(productId);
    } catch {
      setFavoriteProducts(previousProducts);
      setActionError('Impossible de mettre à jour les favoris.');
    } finally {
      setRemovingId(null);
    }
  };

  const backHomeLabel =
    language === 'ar'
      ? 'العودة للرئيسية'
      : language === 'en'
        ? 'Back to Home'
        : 'Retour à l’accueil';

  const countLabel =
    language === 'ar'
      ? `${favoriteProducts.length} منتج في المفضلة`
      : language === 'en'
        ? `${favoriteProducts.length} ${favoriteProducts.length === 1 ? 'item' : 'items'} saved`
        : `${favoriteProducts.length} ${favoriteProducts.length === 1 ? 'article enregistré' : 'articles enregistrés'}`;

  if (loading) {
    return (
      <div className="bg-cream min-h-screen">
        <div className="container mx-auto px-4 py-10">
          <div className="h-8 w-56 bg-gray-200 animate-pulse rounded mb-8" />
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="h-80 bg-gray-200 animate-pulse rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (favoriteProducts.length === 0) {
    return (
      <div className="bg-cream min-h-screen flex items-center justify-center px-4">
        <div className="container mx-auto py-24 text-center flex flex-col items-center">
          <div className="w-24 h-24 bg-orange-50 rounded-full flex items-center justify-center mb-6">
            <Heart className="w-10 h-10 text-orange-400" />
          </div>
          <h2 className="text-2xl md:text-3xl font-black text-gray-900 mb-3">
            {t('noFavorites')}
          </h2>
          <p className="text-gray-500 mb-8 max-w-md text-sm md:text-base">
            {t('noFavoritesDesc')}
          </p>
          <Link
            to="/products"
            className="bg-orange-600 text-white px-8 py-3.5 rounded-full font-bold hover:bg-orange-700 hover:shadow-lg transition-all"
          >
            {t('exploreProducts')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-cream min-h-screen">
      <div className="container mx-auto px-4 py-10">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
          <div>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center text-gray-500 hover:text-orange-600 text-sm font-medium mb-3 transition"
            >
              <ChevronLeft className="w-4 h-4 me-1 rtl:rotate-180" />
              {backHomeLabel}
            </button>
            <h1 className="text-2xl md:text-3xl font-black text-gray-900 flex items-center gap-2.5">
              <Heart className="w-6 h-6 fill-orange-600 text-orange-600" />
              {t('yourFavorites')}
            </h1>
            <p className="text-gray-500 text-sm mt-1">{countLabel}</p>
          </div>

          <Link
            to="/products"
            className="inline-flex items-center gap-2 bg-white border border-gray-200 text-orange-600 px-5 py-2.5 rounded-full font-semibold text-sm hover:bg-orange-50 hover:border-orange-200 transition self-start sm:self-auto"
          >
            {t('exploreProducts')}
          </Link>
        </div>

        {actionError && (
          <div
            className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {actionError}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {favoriteProducts.map((product) => (
            <div key={product.id} className="relative group">
              <ProductCard product={product} />
              <div className="mt-2 flex items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  disabled={removingId === product.id}
                  onClick={() => void handleToggleFavorite(product.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-700 hover:text-orange-800 disabled:opacity-50"
                >
                  <Heart className="w-3.5 h-3.5 fill-orange-600 text-orange-600" />
                  Basculer
                </button>
                <button
                  type="button"
                  disabled={removingId === product.id}
                  onClick={() => void handleRemoveFavorite(product.id)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {removingId === product.id ? 'Suppression...' : 'Retirer'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}