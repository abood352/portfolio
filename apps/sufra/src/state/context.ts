/**
 * A tab opened on #/partner is a restaurant tablet: it keeps its own session, so one browser
 * can be the customer in one tab and the restaurant in another (the live demo needs both).
 */
export const PARTNER_TAB = typeof location !== 'undefined' && location.hash.startsWith('#/partner');
export const sessionKey = (base: string) => (PARTNER_TAB ? `${base}-partner` : base);
