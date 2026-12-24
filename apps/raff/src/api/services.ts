import { http, type Page, type Query } from '@pf/core/http';
import type {
  Address,
  AdminStats,
  AuthResponse,
  Category,
  CheckoutRequest,
  CheckoutResponse,
  Coupon,
  Customer,
  Order,
  OrderStatus,
  Product,
  ProductInput,
  Quote,
  QuoteRequest,
  Review,
  StatsRange,
  User,
} from './types';

/**
 * The service layer — the only place that knows endpoint paths. Pages and stores call these.
 * With VITE_USE_MOCK=false the same calls go to the real backend unchanged.
 */
export interface ProductQuery extends Query {
  q?: string;
  category?: string;
  color?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  tag?: string;
  sort?: 'popular' | 'newest' | 'price_asc' | 'price_desc' | 'rating';
  page?: number;
  limit?: number;
}

export interface ReviewPage extends Page<Review> {
  breakdown: { star: number; count: number }[];
  rating: number;
  reviewCount: number;
}

export type Suggestion = Pick<Product, 'slug' | 'name' | 'art' | 'price'> & { hex: string };

export const api = {
  auth: {
    login: (email: string, password: string) => http.post<AuthResponse>('/auth/login', { email, password }),
    register: (body: { name: string; email: string; phone: string; password: string }) => http.post<AuthResponse>('/auth/register', body),
    me: () => http.get<User>('/auth/me'),
    logout: () => http.post<null>('/auth/logout'),
  },
  catalog: {
    categories: () => http.get<Category[]>('/categories'),
    products: (query: ProductQuery) => http.get<Page<Product>>('/products', query),
    product: (slug: string) => http.get<Product>(`/products/${encodeURIComponent(slug)}`),
    related: (slug: string) => http.get<Product[]>(`/products/${encodeURIComponent(slug)}/related`),
    reviews: (slug: string, page = 1) => http.get<ReviewPage>(`/products/${encodeURIComponent(slug)}/reviews`, { page }),
    addReview: (slug: string, body: { rating: number; body: string }) => http.post<Review>(`/products/${encodeURIComponent(slug)}/reviews`, body),
    suggest: (q: string) => http.get<Suggestion[]>('/search/suggest', { q }),
  },
  cart: {
    quote: (body: QuoteRequest) => http.post<Quote>('/cart/quote', body),
  },
  checkout: {
    place: (body: CheckoutRequest) => http.post<CheckoutResponse>('/checkout', body),
    confirm3ds: (paymentId: string, otp: string) => http.post<Order>(`/payments/${paymentId}/confirm`, { otp }),
  },
  orders: {
    mine: (page = 1) => http.get<Page<Order>>('/orders', { page }),
    get: (number: string, email?: string) => http.get<Order>(`/orders/${encodeURIComponent(number)}`, { email }),
    cancel: (number: string) => http.post<Order>(`/orders/${encodeURIComponent(number)}/cancel`),
  },
  me: {
    wishlist: () => http.get<Product[]>('/me/wishlist'),
    like: (productId: string) => http.put<string[]>(`/me/wishlist/${productId}`),
    unlike: (productId: string) => http.del<string[]>(`/me/wishlist/${productId}`),
    addresses: () => http.get<Address[]>('/me/addresses'),
    addAddress: (a: Omit<Address, 'id'>) => http.post<Address>('/me/addresses', a),
    removeAddress: (id: string) => http.del<null>(`/me/addresses/${id}`),
  },
  admin: {
    stats: (range: StatsRange) => http.get<AdminStats>('/admin/stats', { range }),
    orders: (query: { status?: OrderStatus | ''; q?: string; page?: number }) => http.get<Page<Order>>('/admin/orders', query),
    setOrderStatus: (number: string, status: OrderStatus) => http.patch<Order>(`/admin/orders/${encodeURIComponent(number)}`, { status }),
    products: (query: { q?: string; category?: string; stock?: 'low' | ''; page?: number }) => http.get<Page<Product & { sold: number }>>('/admin/products', query),
    createProduct: (body: ProductInput) => http.post<Product>('/admin/products', body),
    updateProduct: (id: string, body: Partial<ProductInput>) => http.patch<Product>(`/admin/products/${id}`, body),
    deleteProduct: (id: string) => http.del<null>(`/admin/products/${id}`),
    restoreProduct: (id: string) => http.post<Product>(`/admin/products/${id}/restore`),
    coupons: () => http.get<Coupon[]>('/admin/coupons'),
    createCoupon: (body: Omit<Coupon, 'id' | 'uses'>) => http.post<Coupon>('/admin/coupons', body),
    updateCoupon: (id: string, body: Partial<Omit<Coupon, 'id' | 'code' | 'uses'>>) => http.patch<Coupon>(`/admin/coupons/${id}`, body),
    deleteCoupon: (id: string) => http.del<null>(`/admin/coupons/${id}`),
    clearSampleData: () => http.del<null>('/admin/sample-data'),
    customers: (query: { q?: string; sort?: 'spent' | 'recent'; page?: number }) => http.get<Page<Customer>>('/admin/customers', query),
  },
};
