import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Star,
  MessageSquare,
  CreditCard,
  Truck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { ProductCard } from '../components/products/ProductCard';
import { Product3DViewer } from '../components/3d/Product3DViewer';
import { Product3DThumb } from '../components/3d/Product3DThumb';
import { useAppStore } from '../store/useAppStore';
import { productService } from '../services/api';
import { mapBackendProduct } from '../lib/mappers';
import { dealProducts, discountPercent, mergeCatalog } from '../lib/catalog';
import { pickLocalized } from '../lib/i18n';
import type { Product } from '../data/demoProducts';

const HERO_MODEL_URL = '/models/cover_basket/loqta-cart-1.gltf';

const CATEGORY_LINKS = [
  {
    slug: 'chaussettes',
    fr: 'Chaussettes',
    en: 'Socks',
    ar: 'جوارب',
    image: 'https://images.unsplash.com/photo-1586350977771-b3b0abd50c82?w=400&q=80',
  },
  {
    slug: 't-shirts',
    fr: 'T-shirts',
    en: 'T-Shirts',
    ar: 'تيشيرتات',
    image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=400&q=80',
  },
  {
    slug: 'casquettes',
    fr: 'Casquettes',
    en: 'Caps',
    ar: 'قبعات',
    image: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?w=400&q=80',
  },
];

const TESTIMONIALS = [
  {
    name: { fr: 'Aïcha K.', en: 'Aicha K.', ar: 'عائشة ك.' },
    roleKey: 'verifiedBuyer' as const,
    quote: {
      fr: 'J’ai commandé mes chaussettes et mon t-shirt DJOR-GBAYE : le tissu est épais, confortable et la livraison à Abidjan a été rapide.',
      en: 'I ordered my socks and T-shirt from DJOR-GBAYE: great cotton quality, comfortable fit, and fast delivery.',
      ar: 'طلبت الجوارب والتيشيرت من دجور غباي: خامة مريحة وجودة عالية والتوصيل كان سريعًا.',
    },
    image: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=600&q=80',
    initials: 'AK',
  },
  {
    name: { fr: 'Yao M.', en: 'Yao M.', ar: 'ياو م.' },
    roleKey: 'verifiedBuyer' as const,
    quote: {
      fr: 'La casquette et les t-shirts correspondent exactement aux visuels. Prix clairs en FCFA et commande simple.',
      en: 'The cap and T-shirts match the photos and 3D preview closely. Clear XOF pricing and smooth ordering.',
      ar: 'القبعة والتيشيرت مطابقان تمامًا للصور والعرض، والأسعار واضحة والتجربة سلسة.',
    },
    image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=600&q=80',
    initials: 'YM',
  },
  {
    name: { fr: 'Mireille D.', en: 'Mireille D.', ar: 'ميريل د.' },
    roleKey: 'verifiedBuyer' as const,
    quote: {
      fr: 'Super qualité sur les packs chaussettes et accessoires. Je recommande DJOR-GBAYE pour le style du quotidien.',
      en: 'Great quality on sock packs and everyday essentials. Easy to browse in French and order.',
      ar: 'جودة ممتازة في الجوارب والقطع اليومية، وتصفح سهل ومريح.',
    },
    image: 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=600&q=80',
    initials: 'MD',
  },
];

function formatClientPrice(price: number | null | undefined, language: string): string {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return '';
  const formatted = new Intl.NumberFormat(language === 'ar' ? 'ar-CI' : 'fr-FR').format(
    Math.round(price),
  );
  return `${formatted} FCFA`;
}

export function Home() {
  const { t, language } = useAppStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState(false);
  const [activeTab, setActiveTab] = useState<'bestselling' | 'new' | 'brands'>('bestselling');
  const [testimonialIndex, setTestimonialIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function fetchProducts() {
      setLoading(true);
      setApiError(false);
      try {
        const response = await productService.getProducts({
          page: 1,
          pageSize: 100,
          limit: 100,
          sort: 'newest',
        } as Parameters<typeof productService.getProducts>[0]);

        const items = (response.data ?? [])
          .map(mapBackendProduct)
          .filter((item) => Boolean(item.id || item.name));
        if (cancelled) return;

        const merged = items.length > 0 ? mergeCatalog(items) : mergeCatalog([]);
        setProducts(merged);
      } catch {
        if (!cancelled) {
          setApiError(true);
          setProducts(mergeCatalog([]));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchProducts();
    return () => {
      cancelled = true;
    };
  }, []);

  const weeklyPopular = useMemo(() => products.slice(0, 6), [products]);

  const bestDeals = useMemo(() => {
    if (activeTab === 'new') {
      return products.slice(0, 9);
    }
    if (activeTab === 'brands') {
      const sortedByBrand = [...products].sort((a, b) => {
        const aBrand = (a as Product & { brand?: string | null }).brand ?? 'DJOR-GBAYE';
        const bBrand = (b as Product & { brand?: string | null }).brand ?? 'DJOR-GBAYE';
        return aBrand.localeCompare(bBrand);
      });
      return sortedByBrand.slice(0, 9);
    }
    const featuredFirst = [...products].sort((a, b) => {
      const aFeat = (a as Product & { isFeatured?: boolean }).isFeatured ? 1 : 0;
      const bFeat = (b as Product & { isFeatured?: boolean }).isFeatured ? 1 : 0;
      return bFeat - aFeat;
    });
    return featuredFirst.slice(0, 9);
  }, [products, activeTab]);

  const promoItems = useMemo(() => {
    const discountedApi = products.filter((p) => discountPercent(p) > 0).slice(0, 6);
    return discountedApi.length > 0 ? discountedApi : dealProducts().slice(0, 6);
  }, [products]);

  const getCategoryText = (c: (typeof CATEGORY_LINKS)[number]) => {
    if (language === 'ar') return c.ar;
    if (language === 'en') return c.en;
    return c.fr;
  };

  return (
    <div className="flex flex-col bg-cream">
      {/* HERO */}
      <section className="container mx-auto px-3 sm:px-4 pt-5 sm:pt-6">
        <div className="relative rounded-3xl overflow-hidden bg-orange-100">
          <div className="absolute inset-0 bg-gradient-to-r from-orange-200/70 via-orange-100/40 to-transparent" />
          <div className="relative grid grid-cols-1 md:grid-cols-2 gap-6 p-6 sm:p-8 md:p-14 items-center">
            <div>
              <h1 className="text-2xl sm:text-3xl md:text-5xl font-black text-orange-950 leading-tight mb-3 sm:mb-4 tracking-tight text-balance">
                {t('heroTitle')}
              </h1>
              <p className="text-xs sm:text-sm md:text-base text-orange-900/80 mb-5 sm:mb-6 max-w-md">
                {t('heroSubtitle')}
              </p>
              <Link
                to="/products"
                className="inline-flex items-center gap-2 bg-orange-600 text-white px-5 sm:px-6 py-2.5 sm:py-3 rounded-full font-bold text-xs sm:text-sm hover:bg-orange-700 transition shadow-md"
              >
                {t('shopNow')}
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </Link>
            </div>
            <div className="relative h-52 sm:h-64 md:h-96">
              <Product3DViewer
                modelUrl={HERO_MODEL_URL}
                productName={t('heroTitle')}
                className="w-full h-full overflow-hidden relative"
                showReset={false}
                interactive={false}
                alwaysRotate
                zoom={0.72}
              />
            </div>
          </div>
        </div>
      </section>

      {apiError && !loading && (
        <section className="container mx-auto px-3 sm:px-4 mt-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
            Catalogue API temporairement indisponible : affichage des articles locaux.
          </div>
        </section>
      )}

      {/* CATEGORIES */}
      <section className="container mx-auto px-3 sm:px-4 mt-10 sm:mt-12">
        <h2 className="text-lg sm:text-xl md:text-2xl font-black text-gray-900 mb-4 sm:mb-5">
          {t('shopByCategories')}
        </h2>
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {CATEGORY_LINKS.map((c) => {
            const label = getCategoryText(c);
            return (
              <Link
                key={c.slug}
                to={`/products?category=${c.slug}`}
                className="relative aspect-square sm:aspect-[4/3] rounded-xl sm:rounded-2xl overflow-hidden group border border-gray-100 min-w-0"
              >
                <img
                  src={c.image}
                  alt={label}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                <span className="absolute bottom-2 sm:bottom-3 start-1.5 end-1.5 sm:start-3 sm:end-3 text-white font-bold text-[11px] sm:text-sm md:text-base text-center truncate">
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* WEEKLY POPULAR */}
      <section className="container mx-auto px-3 sm:px-4 mt-10 sm:mt-12">
        <div className="flex items-end justify-between mb-4 sm:mb-5">
          <h2 className="text-lg sm:text-xl md:text-2xl font-black text-gray-900">
            {t('weeklyPopular')}
          </h2>
          <Link
            to="/products"
            className="text-xs sm:text-sm font-semibold text-orange-600 hover:underline flex items-center gap-1 shrink-0"
          >
            {t('viewAll')} <ArrowRight className="w-4 h-4 rtl:rotate-180" />
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2 sm:gap-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="h-44 sm:h-64 md:h-72 bg-gray-200 animate-pulse rounded-xl sm:rounded-2xl"
              />
            ))}
          </div>
        ) : weeklyPopular.length > 0 ? (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2 sm:gap-4">
            {weeklyPopular.map((p) => (
              <div key={p.id} className="min-w-0">
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 py-8">{t('noProducts')}</p>
        )}
      </section>

      {/* PROMOTIONS */}
      {promoItems.length > 0 && (
        <section className="container mx-auto px-3 sm:px-4 mt-10 sm:mt-12">
          <h2 className="text-lg sm:text-xl md:text-2xl font-black text-gray-900 mb-4 sm:mb-5">
            {t('getUpTo70')}
          </h2>
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2 sm:gap-4">
            {promoItems.map((item) => {
              const name = pickLocalized(language, item.name, item.nameAr);
              const discount = discountPercent(item);
              const priceLabel = formatClientPrice(item.price, language);
              const compareLabel = formatClientPrice(
                (item as Product & { compareAtPrice?: number | null }).compareAtPrice,
                language,
              );
              const description = pickLocalized(
                language,
                (item as Product & { description?: string | null }).description ?? '',
                (item as Product & { descriptionAr?: string | null }).descriptionAr,
              );

              return (
                <Link
                  key={item.id}
                  to={`/products/${item.slug ?? item.id}`}
                  className="group relative bg-white rounded-xl sm:rounded-2xl overflow-hidden border border-gray-100 hover:shadow-lg transition flex flex-col min-w-0"
                >
                  <div className="relative aspect-square bg-gray-50 overflow-hidden">
                    <Product3DThumb modelUrl={item.modelUrl} image={item.image} alt={name} />
                    {discount > 0 && (
                      <span className="absolute top-1.5 start-1.5 sm:top-3 sm:start-3 bg-orange-600 text-white text-[9px] sm:text-[11px] font-bold px-1.5 sm:px-2 py-0.5 rounded-md">
                        -{discount}%
                      </span>
                    )}
                  </div>
                  <div className="p-2 sm:p-3.5 flex-1 flex flex-col justify-between gap-1 sm:gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-xs font-bold text-gray-900 line-clamp-1">
                        {name}
                      </p>
                      {description && (
                        <p className="hidden sm:block text-[11px] text-gray-500 line-clamp-2 mt-0.5">
                          {description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 pt-0.5 sm:pt-1">
                      <div className="flex items-baseline gap-1 min-w-0">
                        {priceLabel && (
                          <span className="text-[10px] sm:text-xs font-black text-orange-600 truncate">
                            {priceLabel}
                          </span>
                        )}
                        {compareLabel && (
                          <span className="hidden sm:inline text-[10px] line-through text-gray-400 truncate">
                            {compareLabel}
                          </span>
                        )}
                      </div>
                      <span className="hidden sm:inline-flex shrink-0 p-1.5 bg-orange-50 text-orange-600 rounded-md group-hover:bg-orange-600 group-hover:text-white transition">
                        <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* TODAY'S BEST DEALS */}
      <section className="container mx-auto px-3 sm:px-4 mt-10 sm:mt-12">
        <div className="flex items-center justify-between mb-4 sm:mb-5 flex-wrap gap-3">
          <h2 className="text-lg sm:text-xl md:text-2xl font-black text-gray-900">
            {t('todayBestDeals')}
          </h2>
          <Link
            to="/products"
            className="text-xs sm:text-sm font-semibold text-orange-700 bg-orange-50 px-3.5 sm:px-4 py-1.5 rounded-full hover:bg-orange-100 transition"
          >
            {t('seeAll')}
          </Link>
        </div>

        <div className="flex gap-1 mb-4 sm:mb-5 border-b border-gray-200 overflow-x-auto">
          {[
            { key: 'bestselling', label: t('bestselling') },
            { key: 'new', label: t('newArrivals') },
            { key: 'brands', label: t('brands') },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as 'bestselling' | 'new' | 'brands')}
              className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold border-b-2 transition whitespace-nowrap shrink-0 ${
                activeTab === tab.key
                  ? 'text-orange-600 border-orange-600'
                  : 'text-gray-500 border-transparent hover:text-gray-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2 sm:gap-4">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
              <div
                key={i}
                className="h-44 sm:h-64 md:h-72 bg-gray-200 animate-pulse rounded-xl sm:rounded-2xl"
              />
            ))}
          </div>
        ) : bestDeals.length > 0 ? (
          <div className="grid grid-cols-3 md:grid-cols-4 gap-2 sm:gap-4">
            {bestDeals.map((p) => (
              <div key={p.id} className="min-w-0">
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500 py-8">{t('noProducts')}</p>
        )}
      </section>

      {/* 10% CASHBACK BANNER */}
      <section className="container mx-auto px-3 sm:px-4 mt-10 sm:mt-12">
        <div className="relative rounded-3xl overflow-hidden bg-orange-100 p-6 sm:p-8 md:p-12">
          <div className="absolute inset-0 bg-gradient-to-r from-orange-200/70 to-transparent" />
          <div className="relative grid grid-cols-1 md:grid-cols-2 items-center gap-6">
            <div>
              <h2 className="text-xl sm:text-2xl md:text-3xl font-black text-orange-950 mb-4 text-balance">
                {t('get10Cashback')}
              </h2>
              <Link
                to="/products"
                className="inline-flex items-center gap-2 bg-orange-600 text-white px-5 py-2.5 rounded-full font-bold text-xs sm:text-sm hover:bg-orange-700 transition"
              >
                {t('learnMore')}
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </Link>
            </div>
            <div className="relative h-44 sm:h-48 md:h-56">
              <img
                src="https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=600&q=80"
                alt="Cashback"
                className="w-full h-full object-contain drop-shadow-lg"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </section>

      {/* TESTIMONIALS */}
      <section className="container mx-auto px-3 sm:px-4 mt-14 sm:mt-16">
        <h2 className="text-lg sm:text-xl md:text-2xl font-black text-gray-900 mb-5 sm:mb-6">
          {t('whatClientsSay')}
        </h2>
        {(() => {
          const item = TESTIMONIALS[testimonialIndex];
          const goTo = (delta: number) =>
            setTestimonialIndex((i) => (i + delta + TESTIMONIALS.length) % TESTIMONIALS.length);
          const displayName =
            language === 'ar' ? item.name.ar : language === 'en' ? item.name.en : item.name.fr;
          const displayQuote =
            language === 'ar'
              ? item.quote.ar
              : language === 'en'
                ? item.quote.en
                : item.quote.fr;

          return (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center bg-white rounded-3xl border border-gray-100 p-5 sm:p-6 md:p-8">
              <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-gray-100">
                <img
                  src={item.image}
                  alt={displayName}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>
              <div>
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="w-10 h-10 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => goTo(-1)}
                      aria-label={t('previous')}
                      className="p-2 rounded-full border border-gray-200 hover:bg-gray-50 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                    </button>
                    <button
                      type="button"
                      onClick={() => goTo(1)}
                      aria-label={t('next')}
                      className="p-2 rounded-full border border-gray-200 hover:bg-gray-50 transition-colors"
                    >
                      <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                    </button>
                  </div>
                </div>
                <p className="text-gray-700 leading-relaxed mb-4 text-sm md:text-base">
                  {displayQuote}
                </p>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-orange-100 text-orange-700 flex items-center justify-center text-sm font-bold shrink-0">
                    {item.initials}
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm">{displayName}</p>
                    <p className="text-xs text-gray-500">{t(item.roleKey)}</p>
                  </div>
                </div>
                <div className="flex gap-0.5 mt-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />
                  ))}
                </div>
                <div className="flex items-center gap-1.5 mt-4">
                  {TESTIMONIALS.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setTestimonialIndex(i)}
                      aria-label={`${i + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        i === testimonialIndex
                          ? 'w-6 bg-orange-600'
                          : 'w-2 bg-gray-300 hover:bg-gray-400'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-[11px] text-gray-400 mt-4">{t('testimonialsDemo')}</p>
              </div>
            </div>
          );
        })()}
      </section>

      {/* SERVICES */}
      <section className="container mx-auto px-3 sm:px-4 mt-14 sm:mt-16">
        <h2 className="text-lg sm:text-xl md:text-2xl font-black text-gray-900 mb-5 sm:mb-6">
          {t('servicesTitle')}
        </h2>
        <div className="grid grid-cols-3 gap-2 sm:gap-4">
          {[
            {
              icon: <MessageSquare className="w-4 h-4 sm:w-6 sm:h-6" />,
              image: 'https://images.unsplash.com/photo-1556745753-b2904692b3cd?w=600&q=80',
              label: t('faqService'),
            },
            {
              icon: <CreditCard className="w-4 h-4 sm:w-6 sm:h-6" />,
              image: 'https://images.unsplash.com/photo-1563013544-824ae1b704d3?w=600&q=80',
              label: t('paymentService'),
            },
            {
              icon: <Truck className="w-4 h-4 sm:w-6 sm:h-6" />,
              image: 'https://images.unsplash.com/photo-1566576912321-d58ddd7a6088?w=600&q=80',
              label: t('deliveryService'),
            },
          ].map((s, i) => (
            <div
              key={i}
              className="bg-white rounded-xl sm:rounded-2xl overflow-hidden border border-gray-100 hover:shadow-lg transition min-w-0"
            >
              <div className="aspect-square sm:aspect-[16/9] bg-gray-50 overflow-hidden">
                <img
                  src={s.image}
                  alt={s.label}
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                  loading="lazy"
                />
              </div>
              <div className="p-2 sm:p-4 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-3 text-center sm:text-start">
                <span className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                  {s.icon}
                </span>
                <p className="font-bold text-[10px] sm:text-sm text-gray-900 line-clamp-2">
                  {s.label}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* NEWSLETTER */}
      <section className="container mx-auto px-3 sm:px-4 mt-14 sm:mt-16 mb-8">
        <div className="bg-orange-100 rounded-3xl p-6 sm:p-8 md:p-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="text-center md:text-start">
              <h2 className="text-lg sm:text-xl md:text-2xl font-black text-orange-950 mb-1">
                {t('newsletter')}
              </h2>
              <p className="text-xs sm:text-sm text-orange-900/80">{t('newsletterDesc')}</p>
            </div>
            <form
              onSubmit={(e) => e.preventDefault()}
              className="flex w-full md:w-auto bg-white rounded-full p-1 shadow-sm max-w-md"
            >
              <input
                type="email"
                required
                placeholder={t('emailPlaceholder')}
                className="flex-1 min-w-0 px-4 py-2 text-sm bg-transparent focus:outline-none"
              />
              <button
                type="submit"
                className="bg-orange-600 text-white px-5 py-2 rounded-full text-sm font-bold hover:bg-orange-700 transition whitespace-nowrap"
              >
                {t('subscribeNow')}
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}