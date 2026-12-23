import { expect, test, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Products } from './Products';
import * as api from '../services/api';
import { DEMO_PRODUCTS } from '../data/demoProducts';

vi.mock('../services/api', async () => {
  const actual = await vi.importActual<typeof import('../services/api')>('../services/api');
  return {
    ...actual,
    productService: {
      getProducts: vi.fn(),
      getProduct: vi.fn(),
    },
    categoryService: {
      list: vi.fn(),
    },
  };
});

const mockedGetProducts = vi.mocked(api.productService.getProducts);
const mockedCategories = vi.mocked(api.categoryService.list);

const DJOR_GBAYE_CATEGORIES = [
  { id: 'chaussettes', name: 'Chaussettes', slug: 'chaussettes' },
  { id: 't-shirts', name: 'T-shirts', slug: 't-shirts' },
  { id: 'casquettes', name: 'Casquettes', slug: 'casquettes' },
];

function renderProducts(initialUrl = '/products') {
  return render(
    <MemoryRouter initialEntries={[initialUrl]}>
      <Products />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedCategories.mockResolvedValue(DJOR_GBAYE_CATEGORIES);
});

test('shows skeletons while loading, then displays fallback products when the API returns none', async () => {
  mockedGetProducts.mockResolvedValue({
    data: [],
    meta: {
      page: 1,
      pageSize: 12,
      total: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  });

  renderProducts();
  expect(document.querySelector('.animate-pulse')).toBeTruthy();

  await waitFor(() => {
    expect(
      screen.getAllByText(/Demo Data|بيانات تجريبية|Données démo/i).length,
    ).toBeGreaterThan(0);
  });

  if (DEMO_PRODUCTS.length > 0) {
    expect(screen.getByText(DEMO_PRODUCTS[0].name)).toBeTruthy();
  }
});

test('filters products by clicking the Chaussettes category chip', async () => {
  const user = userEvent.setup();
  mockedGetProducts.mockResolvedValue({
    data: [
      {
        id: 'sock-1',
        name: 'Chaussettes DJOR-GBAYE Coton',
        slug: 'chaussettes-djor-gbaye-coton',
        description: 'Chaussettes confortables en coton pour Abidjan',
        specifications: { Matière: '80% Coton, 20% Élasthanne' },
        priceCents: 3500,
        price: '3500',
        currency: 'XOF',
        stockQuantity: 25,
        inStock: true,
        sku: 'DG-CH-001',
        isActive: true,
        isFeatured: true,
        category: { id: 'chaussettes', name: 'Chaussettes', slug: 'chaussettes' },
        brand: { id: 'djor-gbaye', name: 'DJOR-GBAYE', slug: 'djor-gbaye' },
        images: [],
        primaryImageUrl: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'tee-1',
        name: 'T-shirt DJOR-GBAYE Abidjan',
        slug: 't-shirt-djor-gbaye-abidjan',
        description: 'T-shirt coupe urbaine',
        specifications: { Coupe: 'Regular' },
        priceCents: 8500,
        price: '8500',
        currency: 'XOF',
        stockQuantity: 15,
        inStock: true,
        sku: 'DG-TS-001',
        isActive: true,
        isFeatured: false,
        category: { id: 't-shirts', name: 'T-shirts', slug: 't-shirts' },
        brand: { id: 'djor-gbaye', name: 'DJOR-GBAYE', slug: 'djor-gbaye' },
        images: [],
        primaryImageUrl: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ],
    meta: {
      page: 1,
      pageSize: 12,
      total: 2,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  });

  renderProducts();
  await waitFor(() => {
    expect(screen.getByText('Chaussettes DJOR-GBAYE Coton')).toBeTruthy();
    expect(screen.getByText('T-shirt DJOR-GBAYE Abidjan')).toBeTruthy();
  });

  await user.click(screen.getByRole('button', { name: 'Chaussettes' }));

  await waitFor(() => {
    expect(screen.getByText('Chaussettes DJOR-GBAYE Coton')).toBeTruthy();
  });
  expect(screen.queryByText('T-shirt DJOR-GBAYE Abidjan')).toBeNull();
});

test('renders the empty state after a search with no matches', async () => {
  const user = userEvent.setup();
  mockedGetProducts.mockResolvedValue({
    data: [
      {
        id: 'cap-1',
        name: 'Casquette DJOR-GBAYE Orange',
        slug: 'casquette-djor-gbaye-orange',
        description: 'Casquette structurée couleur orange',
        specifications: {},
        priceCents: 6000,
        price: '6000',
        currency: 'XOF',
        stockQuantity: 10,
        inStock: true,
        sku: 'DG-CQ-001',
        isActive: true,
        isFeatured: true,
        category: { id: 'casquettes', name: 'Casquettes', slug: 'casquettes' },
        brand: { id: 'djor-gbaye', name: 'DJOR-GBAYE', slug: 'djor-gbaye' },
        images: [],
        primaryImageUrl: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ],
    meta: {
      page: 1,
      pageSize: 12,
      total: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  });

  renderProducts();
  await waitFor(() => screen.getByText('Casquette DJOR-GBAYE Orange'));

  const searchBox = screen.getByPlaceholderText(
    /Search by product name|Rechercher par nom de produit/i,
  );
  await user.type(searchBox, 'zzzz-aucun-article');

  await waitFor(() => {
    expect(
      screen.getByText(/No products found|لا توجد منتجات|Aucun produit trouvé/i),
    ).toBeTruthy();
  });
});

test('lists real API clothing items in XOF alongside the catalog', async () => {
  mockedGetProducts.mockResolvedValue({
    data: [
      {
        id: 'chaussettes-1',
        name: 'Lot 3 Paires Chaussettes DJOR-GBAYE',
        slug: 'lot-3-paires-chaussettes-djor-gbaye',
        description: 'Lot de 3 paires de chaussettes en coton peigné',
        specifications: { Quantité: '3 paires', Devise: 'XOF' },
        priceCents: 5000,
        price: '5000',
        currency: 'XOF',
        stockQuantity: 40,
        inStock: true,
        sku: 'DG-CH-003',
        isActive: true,
        isFeatured: true,
        category: { id: 'chaussettes', name: 'Chaussettes', slug: 'chaussettes' },
        brand: { id: 'djor-gbaye', name: 'DJOR-GBAYE', slug: 'djor-gbaye' },
        images: [],
        primaryImageUrl: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ],
    meta: {
      page: 1,
      pageSize: 12,
      total: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    },
  });

  renderProducts();
  await waitFor(() => {
    expect(screen.getAllByText('Lot 3 Paires Chaussettes DJOR-GBAYE').length).toBeGreaterThan(0);
  });
});