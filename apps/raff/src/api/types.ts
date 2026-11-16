/**
 * Wire types — the exact JSON shapes the API returns. The mock server produces these,
 * the real backend must too (docs/api-contract.md is written from this file).
 */
import type { Localized } from '@pf/core/react/i18n';
export type { Page } from '@pf/core/http';

export type L = Localized;
export type ArtKind = 'vase' | 'jar' | 'mug' | 'bowl' | 'plate' | 'basket' | 'tray' | 'cushion' | 'rug' | 'dallah' | 'finjan' | 'burner' | 'candle' | 'lantern';

export interface Category {
  id: string;
  name: L;
  story: L;
  count: number;
}

export interface Artisan {
  id: string;
  name: L;
  city: L;
  since: number;
}

export interface Variant {
  id: string;
  color: string;
  name: L;
  hex: string;
  stock: number;
}

export interface Product {
  id: string;
  slug: string;
  category: string;
  artisan: Artisan;
  art: ArtKind;
  name: L;
  blurb: L;
  material: L;
  size: L;
  /** VAT-inclusive SAR */
  price: number;
  compareAt: number | null;
  rating: number;
  reviewCount: number;
  tags: ('new' | 'bestseller' | 'sale')[];
  variants: Variant[];
  status: 'active' | 'draft';
  createdAt: string;
}

export interface Review {
  id: string;
  productId: string;
  author: string;
  city: string;
  rating: number;
  body: string;
  verified: boolean;
  createdAt: string;
}

export interface CartLine {
  productId: string;
  variantId: string;
  qty: number;
}

export interface QuoteLine extends CartLine {
  slug: string;
  name: L;
  art: ArtKind;
  variantName: L;
  hex: string;
  unitPrice: number;
  lineTotal: number;
  available: number;
}

export type ShippingMethod = 'standard' | 'express' | 'pickup';
export type PaymentMethod = 'mada' | 'card' | 'applepay' | 'installments' | 'cod';

export interface Totals {
  subtotal: number;
  discount: number;
  shipping: number;
  codFee: number;
  total: number;
  /** VAT (15%) already included in total, shown for the invoice */
  vat: number;
}

export interface QuoteIssue {
  variantId: string;
  code: 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK' | 'UNAVAILABLE';
  available: number;
}

export interface Quote extends Totals {
  lines: QuoteLine[];
  coupon: { code: string; label: L } | null;
  couponError: string | null;
  freeShippingFrom: number;
  issues: QuoteIssue[];
}

export interface QuoteRequest {
  items: CartLine[];
  coupon?: string;
  shipping?: ShippingMethod;
  payment?: PaymentMethod;
  city?: string;
}

export interface Address {
  id: string;
  label: string;
  name: string;
  phone: string;
  city: string;
  district: string;
  street: string;
  building: string;
  postal: string;
  shortCode?: string;
}

export type OrderStatus = 'pending_payment' | 'paid' | 'processing' | 'shipped' | 'delivered' | 'cancelled';

export interface Order {
  id: string;
  number: string;
  userId: string | null;
  email: string;
  lines: QuoteLine[];
  totals: Totals;
  coupon: string | null;
  address: Omit<Address, 'id' | 'label'>;
  shipping: ShippingMethod;
  payment: { method: PaymentMethod; status: 'requires_action' | 'paid' | 'cod' | 'failed' | 'refunded'; last4?: string; installments?: { due: string; amount: number; paid: boolean }[] };
  status: OrderStatus;
  timeline: { status: OrderStatus; at: string }[];
  trackingCode: string | null;
  createdAt: string;
}

export interface CheckoutRequest extends QuoteRequest {
  email: string;
  address: Omit<Address, 'id' | 'label'>;
  shipping: ShippingMethod;
  payment: PaymentMethod;
  /** only last 4 digits ever leave the card form; tokenisation is the gateway's job */
  card?: { last4: string; brand: 'mada' | 'visa' | 'mastercard' };
  saveAddress?: boolean;
}

export interface CheckoutResponse {
  order: Order;
  /** card & mada need a 3-D Secure step before the order is paid */
  nextAction: { type: '3ds'; paymentId: string } | null;
}

export type Role = 'customer' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'fixed' | 'shipping';
  value: number;
  minSubtotal: number;
  label: L;
  active: boolean;
  uses: number;
  maxUses: number | null;
  expiresAt: string | null;
}

export interface Customer extends User {
  orders: number;
  spent: number;
  lastOrderAt: string | null;
  city: string | null;
}

export type StatsRange = '7d' | '30d' | '90d';

export interface AdminStats {
  range: StatsRange;
  revenue: number;
  orders: number;
  aov: number;
  customers: number;
  /** change vs previous period, fraction (0.12 = +12%) */
  deltas: { revenue: number; orders: number; aov: number; customers: number };
  series: { date: string; revenue: number; orders: number }[];
  byCategory: { category: string; revenue: number }[];
  topProducts: { productId: string; slug: string; name: L; art: ArtKind; hex: string; units: number; revenue: number }[];
  lowStock: { productId: string; slug: string; name: L; variantId: string; variantName: L; stock: number }[];
  statusCounts: Record<OrderStatus, number>;
}

export interface ProductInput {
  name: L;
  blurb: L;
  category: string;
  art: ArtKind;
  price: number;
  compareAt: number | null;
  status: 'active' | 'draft';
  variants: { id?: string; color: string; stock: number }[];
  material?: L;
  size?: L;
}
