import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LayoutGrid } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { categoryService } from '../services/api';
import { translateCategory } from '../lib/catalogAr';
import type { CategoryDto, CategoriesResponse } from '../services/types';

/** Catégories de repli alignées sur l'univers vestimentaire DJOR-GBAYE (Chaussettes en tête). */
const FALLBACK_CATEGORIES: CategoryDto[] = [
  {
    id: 'chaussettes',
    name: 'Chaussettes',
    slug: 'chaussettes',
    description: 'Chaussettes montantes, invisibles et sport en coton respirant.',
  },
  {
    id: 't-shirts',
    name: 'T-shirts',
    slug: 't-shirts',
    description: 'T-shirts coupe urbaine et coton épais adaptés au climat d’Abidjan.',
  },
  {
    id: 'casquettes',
    name: 'Casquettes',
    slug: 'casquettes',
    description: 'Casquettes structurées, dad caps et accessoires de tête DJOR-GBAYE.',
  },
];

const DEFAULT_CATEGORY_IMAGE =
  'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=600&q=80';

const CATEGORY_IMAGES: Record<string, string> = {
  chaussettes: 'https://images.unsplash.com/photo-1586350977771-b3b0abd50c82?w=600&q=80',
  socks: 'https://images.unsplash.com/photo-1586350977771-b3b0abd50c82?w=600&q=80',
  't-shirts': 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600&q=80',
  tshirts: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600&q=80',
  casquettes: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=600&q=80',
  caps: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=600&q=80',
};

function imageFor(category: CategoryDto): string {
  const directUrl = (category as CategoryDto & { imageUrl?: string | null }).imageUrl;
  if (typeof directUrl === 'string' && directUrl.trim()) {
    return directUrl.trim();
  }
  const normalized = category.slug.toLowerCase();
  const key = Object.keys(CATEGORY_IMAGES).find((k) => normalized.includes(k));
  return key ? CATEGORY_IMAGES[key] : DEFAULT_CATEGORY_IMAGE;
}

function localizedCategoryName(
  category: CategoryDto,
  language: string
): string {
  if (language === 'ar') {
    return translateCategory(category.slug) ?? translateCategory(category.name) ?? category.name;
  }
  if (language === 'en') {
    const slug = category.slug.toLowerCase();
    if (slug.includes('chaussette') || slug.includes('sock')) return 'Socks';
    if (slug.includes('t-shirt') || slug.includes('tee')) return 'T-Shirts';
    if (slug.includes('casquette') || slug.includes('cap')) return 'Caps';
  }
  return category.name;
}

export function Categories() {
  const { t, language } = useAppStore();
  const [categories, setCategories] = useState<CategoriesResponse>(FALLBACK_CATEGORIES);
  const [isDemo, setIsDemo] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    categoryService
      .list()
      .then((list) => {
        if (cancelled) return;
        const normalizedList = Array.isArray(list)
          ? list
          : Array.isArray((list as { categories?: CategoryDto[] } | null)?.categories)
            ? (list as { categories: CategoryDto[] }).categories
            : [];

        const activeList = normalizedList.filter(
          (c) => c && c.slug && (c as CategoryDto & { isActive?: boolean }).isActive !== false
        );

        if (activeList.length > 0) {
          setCategories(activeList);
          setIsDemo(false);
        }
      })
      .catch(() => {
        // FALLBACK_CATEGORIES restent actifs.
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="bg-[#FAF7F2] min-h-screen">
      <div className="container mx-auto px-3 sm:px-4 py-8 sm:py-10">
        <header className="mb-6 sm:mb-10">
          <h1 className="text-xl sm:text-2xl md:text-4xl font-black text-gray-900">
            {t('categoriesTitle')}
          </h1>
          <p className="text-gray-500 mt-1.5 sm:mt-2 text-xs sm:text-sm md:text-base">
            {t('categoriesDesc')}
          </p>
        </header>

        {loading ? (
          <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:gap-5">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="aspect-square sm:aspect-[4/3] bg-gray-200 animate-pulse rounded-xl sm:rounded-2xl"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:gap-5">
            {categories.map((category) => {
              const displayName = localizedCategoryName(category, language);
              return (
                <Link
                  key={category.id ?? category.slug}
                  to={`/products?category=${encodeURIComponent(category.slug)}`}
                  className="group relative aspect-square sm:aspect-[4/3] rounded-xl sm:rounded-2xl overflow-hidden bg-gray-100 border border-gray-100 hover:shadow-lg transition-all"
                >
                  <img
                    src={imageFor(category)}
                    alt={displayName}
                    onError={(e) => {
                      if (e.currentTarget.src !== DEFAULT_CATEGORY_IMAGE) {
                        e.currentTarget.src = DEFAULT_CATEGORY_IMAGE;
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                  <div className="hidden sm:flex absolute top-3 end-3 w-9 h-9 bg-white/90 rounded-lg items-center justify-center text-orange-600 opacity-0 group-hover:opacity-100 transition">
                    <LayoutGrid className="w-4 h-4" />
                  </div>

                  <div className="absolute bottom-2 start-2 end-2 sm:bottom-4 sm:start-4 sm:end-4">
                    <h3 className="text-white font-bold text-[11px] sm:text-base md:text-lg leading-tight drop-shadow-sm truncate">
                      {displayName}
                    </h3>
                    {category.description && (
                      <p className="hidden sm:block text-white/80 text-xs mt-1 line-clamp-1">
                        {category.description}
                      </p>
                    )}
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-white/90 font-semibold mt-2 bg-orange-600/90 px-2.5 py-1 rounded-full">
                      {t('exploreProducts')} →
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {isDemo && !loading && (
          <p className="mt-8 text-center text-xs text-gray-400">{t('demoNotice')}</p>
        )}
      </div>
    </div>
  );
}