/**
 * Saudi real-estate math shared by the UI and the mock server.
 * Mortgage: standard annuity on a fixed annual rate (Saudi banks quote APR; SAMA caps
 * financing at 90% of value for a first home, 70% otherwise). Rent: yearly price split
 * into the payments the landlord accepts (1, 2 or 4 per year, as on Ejar contracts).
 */
export interface MortgageInput {
  price: number;
  /** fraction 0..1 */
  down: number;
  /** annual rate in % */
  rate: number;
  years: number;
}

export function mortgage({ price, down, rate, years }: MortgageInput) {
  const principal = Math.max(0, price * (1 - down));
  const n = years * 12;
  const r = rate / 100 / 12;
  const monthly = r === 0 ? principal / n : (principal * r) / (1 - Math.pow(1 + r, -n));
  const total = monthly * n;
  // remaining balance at the end of each year, for the chart
  const balance: number[] = [];
  let b = principal;
  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) b = b * (1 + r) - monthly;
    balance.push(Math.max(0, b));
  }
  return { principal, monthly, total, interest: total - principal, downPayment: price * down, balance };
}

/** SAMA loan-to-value: first home up to 90% (10% down), otherwise 70% (30% down). */
export const minDown = (firstHome: boolean) => (firstHome ? 0.1 : 0.3);

/** Monthly payment must stay under 65% of salary for this to be bankable (typical Saudi DBR for mortgages). */
export const affordableSalary = (monthly: number) => Math.ceil(monthly / 0.65 / 100) * 100;

export function rentSplit(yearly: number, payments: 1 | 2 | 4) {
  return Math.round(yearly / payments);
}

/** Real-estate transaction tax: 5% of the sale price (first-home exemption up to SAR 1M applies). */
export const RETT = 0.05;
/** Brokerage fee cap: 2.5% of the price for sales, per FAL rules. */
export const BROKERAGE = 0.025;
