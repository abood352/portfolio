/**
 * Wire types — the JSON shapes the API returns (mock and real). docs/api-contract.md is written from this file.
 */
import type { Localized } from '@pf/core/react/i18n';
export type { Page } from '@pf/core/http';

export type L = Localized;
export type Point = { x: number; y: number };
export type Purpose = 'sale' | 'rent';
export type PropertyType = 'apartment' | 'villa' | 'floor' | 'townhouse' | 'land';
export type Facing = 'north' | 'south' | 'east' | 'west' | 'corner';
export type Feature = 'furnished' | 'pool' | 'elevator' | 'parking' | 'maidRoom' | 'driverRoom' | 'annex' | 'basement' | 'garden' | 'centralAC' | 'kitchen';

export interface District {
  id: string;
  name: L;
  at: Point;
  /** median SAR per m² for sale / land / yearly rent */
  sale: number;
  land: number;
  rent: number;
}

export interface City {
  id: string;
  name: L;
  districts: District[];
  count: number;
}

export interface Agency {
  id: string;
  name: L;
  /** FAL brokerage licence (REGA) */
  fal: string;
  city: string;
  rating: number;
  colors: [string, string];
  agent: L;
}

export interface ListingSummary {
  id: string;
  ref: string;
  purpose: Purpose;
  type: PropertyType;
  title: L;
  city: string;
  district: string;
  districtName: L;
  location: Point;
  price: number;
  /** rent only: payments per year the landlord accepts */
  rentPayments: (1 | 2 | 4)[] | null;
  area: number;
  bedrooms: number;
  bathrooms: number;
  featured: boolean;
  status: 'active' | 'sold' | 'rented';
  palette: [string, string];
  /** % vs. district median price per m² (negative = below market) */
  marketDelta: number;
  createdAt: string;
  favorite: boolean;
}

export interface Listing extends ListingSummary {
  description: L;
  livingRooms: number;
  floor: number | null;
  floors: number | null;
  age: number;
  facing: Facing;
  streetWidth: number;
  landArea: number | null;
  features: Feature[];
  agency: Agency;
  /** REGA advertising licence */
  adLicense: string;
  views: number;
  nearby: { kind: 'mosque' | 'school' | 'mall' | 'hospital' | 'park'; name: L; meters: number }[];
  priceHistory: { at: string; price: number }[];
}

export interface ListingQuery {
  city?: string;
  purpose?: Purpose;
  type?: PropertyType[];
  district?: string[];
  minPrice?: number;
  maxPrice?: number;
  beds?: number;
  baths?: number;
  minArea?: number;
  maxArea?: number;
  features?: Feature[];
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'area_desc' | 'deal';
  /** map viewport: x0,y0,x1,y1 in map units (production: lat/lng bounds) */
  bbox?: [number, number, number, number];
  page?: number;
  limit?: number;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: ListingQuery;
  alerts: boolean;
  newCount: number;
  createdAt: string;
}

export type ViewingStatus = 'requested' | 'confirmed' | 'proposed' | 'declined' | 'cancelled' | 'done';

export interface Viewing {
  id: string;
  listing: Pick<ListingSummary, 'id' | 'ref' | 'title' | 'type' | 'palette' | 'districtName' | 'price' | 'purpose'>;
  agency: Pick<Agency, 'id' | 'name' | 'agent' | 'colors'>;
  seeker: { id: string; name: string; phone: string };
  /** YYYY-MM-DD and HH:MM (Riyadh time) */
  date: string;
  slot: string;
  proposed: { date: string; slot: string } | null;
  note: string;
  status: ViewingStatus;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  role: 'seeker' | 'agent';
  agencyId: string | null;
  /** masked, e.g. 10******21 */
  nationalId: string;
  createdAt: string;
}

export interface NafathStart {
  requestId: string;
  /** the number the user must tap in the identity app */
  number: number;
  expiresIn: number;
}

export interface NafathStatus {
  status: 'waiting' | 'approved' | 'rejected' | 'expired';
  token?: string;
  user?: User;
}

export interface ListingInput {
  purpose: Purpose;
  type: PropertyType;
  city: string;
  district: string;
  location: Point;
  price: number;
  rentPayments?: (1 | 2 | 4)[];
  area: number;
  landArea?: number | null;
  bedrooms: number;
  bathrooms: number;
  livingRooms: number;
  age: number;
  facing: Facing;
  streetWidth: number;
  features: Feature[];
  description: L;
  adLicense: string;
}

export interface AgentStats {
  active: number;
  views30d: number;
  leads30d: number;
  conversion: number;
  daily: { date: string; views: number; leads: number }[];
  /** the signed-in agent's brokerage (its city bounds where it may list) */
  agency: Agency;
  top: { id: string; title: L; views: number; leads: number }[];
}
