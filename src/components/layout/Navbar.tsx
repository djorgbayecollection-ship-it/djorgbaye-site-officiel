import { Link, useNavigate } from 'react-router-dom';
import { useMemo, useState } from 'react';
import {
  ShoppingCart,
  Heart,
  User,
  Search,
  Globe,
  Menu,
  X,
  LogIn,
  ChevronDown,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { authService } from '../../services/api';

type AppLang = 'fr' | 'en' | 'ar';

const LANG_ORDER: AppLang[] = ['fr', 'en', 'ar'];

const NAV_CATEGORIES: { slug: string; fr: string; en: string; ar: string }[] = [
  { slug: 'chaussettes', fr: 'Chaussettes', en: 'Socks', ar: 'جوارب' },
  { slug: 't-shirts', fr: 'T-shirts', en: 'T-Shirts', ar: 'تيشيرتات' },
  { slug: 'casquettes', fr: 'Casquettes', en: 'Caps', ar: 'قبعات' },
];

export function Navbar() {
  const { t, language, setLanguage, cart, favorites, user, setUser } = useAppStore();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const currentLang: AppLang =
    language === 'fr' || language === 'en' || language === 'ar' ? language : 'fr';

  const cartCount = useMemo(
    () => cart.reduce((acc, item) => acc + Math.max(0, item.quantity || 0), 0),
    [cart]
  );

  const favoritesCount = useMemo(() => new Set(favorites).size, [favorites]);

  const getCategoryLabel = (c: (typeof NAV_CATEGORIES)[number]) => {
    if (currentLang === 'ar') return c.ar;
    if (currentLang === 'en') return c.en;
    return c.fr;
  };

  const handleCycleLanguage = () => {
    const idx = LANG_ORDER.indexOf(currentLang);
    const nextLang = LANG_ORDER[(idx + 1) % LANG_ORDER.length] ?? 'fr';
    setLanguage(nextLang);
  };

  const handleLogout = async () => {
    setUserMenuOpen(false);
    setMenuOpen(false);
    try {
      await authService.logout();
    } catch {
      // Déconnexion locale garantie même si le jeton est déjà expiré
    }
    await setUser(null);
    navigate('/');
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
    setMenuOpen(false);
  };

  const closeMenus = () => {
    setMenuOpen(false);
    setUserMenuOpen(false);
    setCatOpen(false);
  };

  const badge = (count: number) =>
    count > 0 && (
      <span className="absolute -top-0.5 -right-0.5 bg-orange-600 text-white text-[10px] font-bold min-w-4 h-4 px-1 rounded-full flex items-center justify-center transition-transform duration-150">
        {count > 99 ? '99+' : count}
      </span>
    );

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-gray-100 shadow-sm">
      <div className="container mx-auto px-4 h-16 md:h-20 flex items-center justify-between gap-3">
        {/* Mobile menu button */}
        <button
          type="button"
          className="p-2 -ms-2 text-gray-700 hover:text-orange-600 md:hidden"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? t('close') : t('menu')}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>

        {/* Logo */}
        <Link
          to="/"
          className="text-xl md:text-2xl font-black text-orange-600 tracking-tighter shrink-0 hover:text-orange-700 transition"
          onClick={closeMenus}
        >
          DJOR GBAYE
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1 flex-1 justify-center max-w-xl">
          <Link
            to="/"
            className="px-3 py-2 text-sm font-medium text-gray-700 hover:text-orange-600 transition"
          >
            {t('home')}
          </Link>
          <div
            className="relative"
            onMouseEnter={() => setCatOpen(true)}
            onMouseLeave={() => setCatOpen(false)}
          >
            <button
              type="button"
              onClick={() => setCatOpen((prev) => !prev)}
              className="px-3 py-2 text-sm font-medium text-gray-700 hover:text-orange-600 transition flex items-center gap-1"
            >
              {t('categories')}
              <ChevronDown className="w-4 h-4" />
            </button>
            {catOpen && (
              <div className="absolute top-full start-0 mt-1 w-56 bg-white rounded-xl shadow-lg border border-gray-100 py-2">
                {NAV_CATEGORIES.map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => {
                      navigate(`/products?category=${c.slug}`);
                      closeMenus();
                    }}
                    className="block w-full text-start px-4 py-2 text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-700 transition"
                  >
                    {getCategoryLabel(c)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <Link
            to="/products"
            className="px-3 py-2 text-sm font-medium text-gray-700 hover:text-orange-600 transition"
          >
            {t('deals')}
          </Link>
        </nav>

        {/* Search Bar (desktop) */}
        <form
          className="hidden md:flex flex-1 max-w-sm relative"
          role="search"
          onSubmit={handleSearch}
        >
          <input
            type="search"
            aria-label={t('search')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full ps-10 pe-4 py-2.5 bg-gray-50 border border-gray-200 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 focus:bg-white transition"
          />
          <Search className="w-4 h-4 text-gray-400 absolute start-3 top-1/2 -translate-y-1/2" />
        </form>

        {/* Actions */}
        <div className="flex items-center gap-1 md:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCycleLanguage}
            className="p-2 text-gray-700 hover:text-orange-600 flex items-center gap-1 font-medium text-sm uppercase"
            aria-label="Switch language"
          >
            <Globe className="w-5 h-5" />
            <span className="hidden md:inline">{currentLang.toUpperCase()}</span>
          </button>

          <Link
            to="/favorites"
            className="p-2 text-gray-700 hover:text-orange-600 relative"
            aria-label={t('favorites')}
          >
            <Heart className="w-5 h-5" />
            {badge(favoritesCount)}
          </Link>

          <Link
            to="/cart"
            className="p-2 text-gray-700 hover:text-orange-600 relative"
            aria-label={t('cart')}
          >
            <ShoppingCart className="w-5 h-5" />
            {badge(cartCount)}
          </Link>

          {user ? (
            <div className="relative">
              <button
                type="button"
                className="flex items-center gap-2 p-2 text-gray-700 hover:text-orange-600 font-medium"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
              >
                <User className="w-5 h-5" />
                <span className="hidden md:inline max-w-24 truncate text-sm">
                  {user.fullName}
                </span>
              </button>
              {userMenuOpen && (
                <div
                  className="absolute end-0 mt-2 w-48 bg-white border border-gray-100 rounded-xl shadow-lg"
                  role="menu"
                >
                  <div className="p-2 flex flex-col">
                    <Link
                      to="/profile"
                      className="px-4 py-2 hover:bg-orange-50 hover:text-orange-700 rounded-lg text-sm transition"
                      onClick={closeMenus}
                      role="menuitem"
                    >
                      {t('profile')}
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="px-4 py-2 hover:bg-gray-50 rounded-lg text-sm text-start text-red-600"
                      role="menuitem"
                    >
                      {t('logout')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              className="hidden md:flex items-center gap-1.5 bg-orange-600 text-white px-4 py-2 rounded-full font-semibold text-sm hover:bg-orange-700 transition"
            >
              <User className="w-4 h-4" />
              {t('login')}
            </Link>
          )}
        </div>
      </div>

      {/* Mobile drawer */}
      {menuOpen && (
        <div
          className="lg:hidden border-t border-gray-100 bg-white px-4 py-4 space-y-4"
          role="navigation"
        >
          <form className="flex relative" role="search" onSubmit={handleSearch}>
            <input
              type="search"
              aria-label={t('search')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full ps-10 pe-4 py-2.5 bg-gray-50 border border-gray-200 rounded-full focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
            />
            <Search className="w-5 h-5 text-gray-400 absolute start-3 top-1/2 -translate-y-1/2" />
          </form>

          <nav className="flex flex-wrap gap-2">
            {NAV_CATEGORIES.map((c) => (
              <button
                key={c.slug}
                type="button"
                onClick={() => {
                  navigate(`/products?category=${c.slug}`);
                  closeMenus();
                }}
                className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-full text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200 transition"
              >
                {getCategoryLabel(c)}
              </button>
            ))}
          </nav>

          {user ? (
            <div className="flex gap-2">
              <Link
                to="/profile"
                onClick={closeMenus}
                className="flex-1 text-center px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-full font-medium text-sm hover:border-orange-200 hover:text-orange-600 transition"
              >
                {t('profile')}
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex-1 px-4 py-2.5 bg-red-50 text-red-600 rounded-full font-medium text-sm"
              >
                {t('logout')}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Link
                to="/login"
                onClick={closeMenus}
                className="flex-1 text-center px-4 py-2.5 bg-orange-600 text-white rounded-full font-medium text-sm flex items-center justify-center gap-2 hover:bg-orange-700 transition"
              >
                <LogIn className="w-4 h-4" />
                {t('login')}
              </Link>
              <Link
                to="/register"
                onClick={closeMenus}
                className="flex-1 text-center px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-full font-medium text-sm hover:border-orange-200 hover:text-orange-600 transition"
              >
                {t('register')}
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}