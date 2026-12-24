/**
 * Wire types — the JSON shapes the API returns (mock and real).
 * docs/api-contract.md is written from this file.
 */
import type { Localized } from '@pf/core/react/i18n';
export type { Page } from '@pf/core/http';

export type L = Localized;
export type FoodArt = 'rice' | 'burger' | 'wrap' | 'pizza' | 'salad' | 'fries' | 'cup' | 'juice' | 'dessert' | 'grill' | 'bowl' | 'sushi' | 'can' | 'pastry';
export type Point = { x: number; y: number };

export interface Cuisine {
  id: string;
  name: L;
  art: FoodArt;
  count: number;
}

export interface RestaurantSummary {
  id: string;
  slug: string;
  name: L;
  tagline: L;
  cuisine: string;
  cuisineName: L;
  rating: number;
  reviews: number;
  priceLevel: 1 | 2 | 3;
  /** minutes, prep + travel for the caller's address */
  eta: [number, number];
  deliveryFee: number;
  minOrder: number;
  distanceKm: number;
  open: boolean;
  opensAt: number | null;
  tags: ('popular' | 'offer' | 'new' | 'free_delivery')[];
  offer: L | null;
  colors: [string, string];
  art: FoodArt;
  location: Point;
  favorite: boolean;
}

export interface OptionGroup {
  id: string;
  name: L;
  min: number;
  max: number;
  options: { id: string; name: L; price: number }[];
}

export interface MenuItem {
  id: string;
  name: L;
  desc: L;
  price: number;
  art: FoodArt;
  category: string;
  popular: boolean;
  available: boolean;
  groups: OptionGroup[];
}

export interface Restaurant extends RestaurantSummary {
  hours: [number, number];
  categories: { id: string; name: L }[];
  menu: MenuItem[];
}

/** selections: group id → option ids */
export interface CartLine {
  key: string;
  itemId: string;
  qty: number;
  selections: Record<string, string[]>;
  note?: string;
}

export interface QuoteLine extends CartLine {
  name: L;
  art: FoodArt;
  unitPrice: number;
  lineTotal: number;
  optionNames: L[];
  available: boolean;
}

export type PaymentMethod = 'card' | 'applepay' | 'cash';

export interface Quote {
  restaurantId: string;
  lines: QuoteLine[];
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  discount: number;
  tip: number;
  total: number;
  vat: number;
  minOrder: number;
  belowMinimum: boolean;
  coupon: { code: string; label: L } | null;
  couponError: string | null;
  eta: [number, number];
  issues: { key: string; code: 'UNAVAILABLE' | 'CLOSED' | 'INVALID_OPTIONS' }[];
}

export interface QuoteRequest {
  restaurantId: string;
  items: CartLine[];
  addressId?: string;
  coupon?: string;
  tip?: number;
  payment?: PaymentMethod;
}

export interface Address {
  id: string;
  label: string;
  district: string;
  street: string;
  details: string;
  location: Point;
}

export type OrderStatus = 'placed' | 'accepted' | 'preparing' | 'ready' | 'picked_up' | 'delivered' | 'cancelled' | 'rejected';

export interface Courier {
  name: string;
  vehicle: L;
  plate: string;
  /** null until the first rating */
  rating: number | null;
  phone: string;
}

export interface Order {
  id: string;
  number: string;
  userId: string;
  customer?: { name: string; phone?: string };
  restaurant: Pick<RestaurantSummary, 'id' | 'slug' | 'name' | 'colors' | 'art' | 'location'>;
  address: Address;
  lines: QuoteLine[];
  totals: Pick<Quote, 'subtotal' | 'deliveryFee' | 'serviceFee' | 'discount' | 'tip' | 'total' | 'vat'>;
  payment: { method: PaymentMethod; status: 'paid' | 'pending' | 'refunded' };
  status: OrderStatus;
  /** status → ISO time it happened (or is scheduled to, for the simulation) */
  timeline: Partial<Record<OrderStatus, string>>;
  /** when the courier is expected at the door */
  etaAt: string;
  prepMinutes: number;
  courier: Courier | null;
  /** route from restaurant to customer, in map units */
  route: Point[];
  rating: { restaurant: number; courier: number; comment: string } | null;
  rejectReason: string | null;
  createdAt: string;
  /** demo clock: how many times faster than real time the simulation runs */
  speed: number;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  role: 'customer' | 'partner';
  restaurantId: string | null;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface OtpResponse {
  requestId: string;
  expiresIn: number;
  /** mock only: the code is shown in the UI so reviewers can sign in */
  devCode?: string;
  isNew: boolean;
}

export interface PartnerStats {
  today: { revenue: number; orders: number; avgPrep: number; rating: number };
  hourly: { hour: number; orders: number }[];
  top: { itemId: string; name: L; art: FoodArt; qty: number }[];
}
