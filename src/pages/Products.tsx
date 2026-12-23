import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, SearchX, X } from 'lucide-react';
import { ProductCard } from '../components/products/ProductCard';
import { useAppStore } from '../store/useAppStore';
import { productService, categoryService } from '../services/api';
import { mapBackendProduct } from '../lib/mappers';
import { mergeCatalog } from '../lib/catalog';
import { translateCategory } from '../lib/catalogAr';
import type { Product } from '../data/demoProducts';
import type { CategoryDto, ProductListQuery, CategoriesResponse } from '../services/types';

const PAGE_SIZE = 12;
const SEARCH_DEBOUNCE_MS = 350;

type CategoryWithFr = CategoryDto & { nameFr?: string };

/** Catégories de repli alignées sur la boutique DJOR-GBAYE si l'API est indisponible. */
const FALLBACK_CATEGORIES: CategoryDto[] = [
  { id: 'chaussettes', name: 'Chaussettes', slug: 'chaussettes' },
  { id: 't-shirts', name: 'T-shirts', slug: 't-shirts' },
  { id: 'casquettes', name: 'Casquettes', slug: 'casquettes' },
];

function getCategoryLabel(
  category: CategoryWithFr,
  language: string,
  fallbackText: string,
): string {
  const slug = category.slug ?? '';
  if (language === 'ar') {
    return translateCategory(slug) ?? category.name ?? category.nameFr ?? slug ?? fallbackText;
  }
  return (
    category.name?.trim() ||
    category.nameFr?.trim() ||
    translateCategory(slug) ||
    slug ||
    fallbackText
  );
}

function filterAndSort(
  products: Product[],
  search: string,
  categorySlugOrName: string,
  sort: string,
): Product[] {
  let result = products;
  if (search) {
    const q = search.toLowerCase();
    result = result.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.nameAr ?? '').includes(search) ||
        p.category.toLowerCase().includes(q) ||
        (p.slug ?? '').toLowerCase().includes(q),
    );
  }
  if (categorySlugOrName) {
    const target = categorySlugOrName.toLowerCase();
    result = result.filter((p) => {
      const cat = p.category.toLowerCase();
      const slug = (p.slug ?? '').toLowerCase();
      const catSlug = (p as Product & { categorySlug?: string }).categorySlug?.toLowerCase() ?? '';
      return (
        cat === target ||
        catSlug === target ||
        cat.includes(target) ||
        slug.includes(target)
      );
    });
  }
  switch (sort) {
    case 'price_asc':
      result = [...result].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
      break;
    case 'price_desc':
      result = [...result].sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
      break;
    case 'name_asc':
      result = [...result].sort((a, b) => a.name.localeCompare(b.name));
      break;
    default:
      break;
  }
  return result;
}

export function Products() {
  const { t, language } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(false);

  const [searchInput, setSearchInput] = useState(searchParams.get('q') ?? '');
  const search = searchInput.trim();
  const category = searchParams.get('category') ?? '';
  const sort = (searchParams.get('sort') as ProductListQuery['sort']) ?? 'newest';
  const [page, setPage] = useState(1);

  const [categories, setCategories] = useState<CategoriesResponse>(FALLBACK_CATEGORIES);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setPage(1);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (search) next.set('q', search);
          else next.delete('q');
          return next;
        },
        { replace: true },
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    categoryService
      .list()
      .then((list) => {
        if (!cancelled && Array.isArray(list) && list.length > 0) {
          setCategories(list);
        }
      })
      .catch(() => {
        // FALLBACK_CATEGORIES restent actifs.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setApiError(false);

    const query: ProductListQuery = {
      page: 1,
      pageSize: 100,
      sort: sort ?? 'newest',
      ...(category ? { category } : {}),
      ...(search ? { search } : {}),
    };

    productService
      .getProducts(query)
      .then((response) => {
        if (cancelled) return;
        const apiItems = (response.data ?? [])
          .map(mapBackendProduct)
          .filter((item) => Boolean(item.id || item.name));

        const merged = apiItems.length > 0 ? mergeCatalog(apiItems) : mergeCatalog([]);
        setProducts(merged);
      })
      .catch(() => {
        if (!cancelled) {
          setApiError(true);
          setProducts(mergeCatalog([]));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [category, search, sort]);

  const activeCategoryObj = useMemo(() => {
    if (!category) return undefined;
    return categories.find((c) => c.slug === category || c.id === category) as
      | CategoryWithFr
      | undefined;
  }, [categories, category]);

  const activeCategoryFilter = useMemo(() => {
    if (!category) return '';
    return activeCategoryObj?.slug ?? activeCategoryObj?.name ?? category;
  }, [activeCategoryObj, category]);

  const activeCategoryLabel = useMemo(() => {
    if (!category) return '';
    if (!activeCategoryObj) return category;
    return getCategoryLabel(activeCategoryObj, language, category);
  }, [activeCategoryObj, category, language]);

  const filtered = useMemo(
    () => filterAndSort(products, search, activeCategoryFilter, sort ?? 'newest'),
    [products, search, activeCategoryFilter, sort],
  );

  const visibleProducts = filtered.slice(0, page * PAGE_SIZE);
  const hasNextPage = visibleProducts.length < filtered.length;

  const activeFilterLabel = useMemo(() => {
    const parts: string[] = [];
    if (category) {
      parts.push(`${t('filterByCategory')}: ${activeCategoryLabel || category}`);
    }
    if (search) parts.push(`"${search}"`);
    return parts.join(' · ');
  }, [category, search, t, activeCategoryLabel]);

  const setCategory = (slug: string) => {
    setPage(1);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (slug) next.set('category', slug);
        else next.delete('category');
        return next;
      },
      { replace: true },
    );
  };

  const setSort = (value: string) => {
    setPage(1);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value && value !== 'newest') next.set('sort', value);
        else next.delete('sort');
        return next;
      },
      { replace: true },
    );
  };

  const clearFilters = () => {
    setSearchInput('');
    setPage(1);
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const loadingSkeleton = (
    <div className="grid grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-4 lg:gap-6">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <div
          key={i}
          className="h-44 sm:h-64 lg:h-80 bg-gray-200 animate-pulse rounded-xl sm:rounded-2xl"
        />
      ))}
    </div>
  );

  return (
    <div className="container mx-auto px-3 sm:px-4 py-8 sm:py-10">
      <header className="mb-6 sm:mb-8">
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-gray-900">
          {t('products')}
        </h1>
      </header>

      {/* Contrôles */}
      <div className="flex flex-col md:flex-row gap-3 sm:gap-4 mb-6 sm:mb-8">
        <div className="flex-1 relative">
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="w-full ps-10 pe-10 py-2.5 sm:py-3 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition"
          />
          <SlidersHorizontal className="w-5 h-5 text-gray-400 absolute start-3 top-1/2 -translate-y-1/2" />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="absolute end-3 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-gray-600"
              aria-label={t('clearFilters')}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          aria-label={t('sort')}
          className="px-4 py-2.5 sm:py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 text-sm font-medium"
        >
          <option value="newest">{t('sortNewest')}</option>
          <option value="price_asc">{t('sortPriceAsc')}</option>
          <option value="price_desc">{t('sortPriceDesc')}</option>
          <option value="name_asc">{t('sortNameAsc')}</option>
        </select>
      </div>

      {/* Filtres catégories */}
      <div className="flex flex-wrap gap-2 mb-6 sm:mb-8" role="group" aria-label={t('filterByCategory')}>
        <button
          type="button"
          onClick={() => setCategory('')}
          className={`shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-semibold transition ${
            !category
              ? 'bg-orange-600 text-white'
              : 'bg-white border border-gray-200 text-gray-700 hover:bg-orange-50 hover:text-orange-600'
          }`}
        >
          {t('allCategories')}
        </button>
        {categories.map((c) => {
          const cat = c as CategoryWithFr;
          const label = getCategoryLabel(cat, language, c.slug);
          const filterKey = c.slug || c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(filterKey)}
              title={label}
              className={`shrink-0 whitespace-nowrap px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-semibold transition ${
                category === filterKey
                  ? 'bg-orange-600 text-white'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-orange-50 hover:text-orange-600'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {apiError && !loading && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          Catalogue API temporairement indisponible : affichage des articles locaux.
        </div>
      )}

      {activeFilterLabel && !loading && (
        <div className="flex items-center justify-between mb-6 text-xs sm:text-sm text-gray-500">
          <span>
            {filtered.length} {t('results')} · {activeFilterLabel}
          </span>
          <button
            type="button"
            onClick={clearFilters}
            className="text-orange-600 font-semibold hover:underline"
          >
            {t('clearFilters')}
          </button>
        </div>
      )}

      {/* Contenu */}
      {loading ? (
        loadingSkeleton
      ) : filtered.length === 0 ? (
        <div className="py-24 text-center flex flex-col items-center">
          <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-6">
            <SearchX className="w-10 h-10 text-gray-400" />
          </div>
          <h2 className="text-2xl font-black text-gray-900 mb-2">{t('noProducts')}</h2>
          <p className="text-gray-500 mb-6">{t('noProductsDesc')}</p>
          <button
            type="button"
            onClick={clearFilters}
            className="text-orange-600 font-bold hover:underline"
          >
            {t('clearFilters')}
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-2 sm:gap-4 lg:gap-6">
            {visibleProducts.map((product) => (
              <div key={product.id} className="min-w-0">
                <ProductCard product={product} />
              </div>
            ))}
          </div>

          <div className="flex justify-center mt-10">
            {hasNextPage && (
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={loading}
                className="px-8 py-3 bg-white border border-gray-200 text-orange-600 font-bold rounded-full hover:bg-orange-50 transition"
              >
                {t('loadMore')}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}