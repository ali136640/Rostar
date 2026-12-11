// Strictly in-memory session token store for Admin and Customer Bearer authentication.
// Never persisted in localStorage or sessionStorage so XSS cannot harvest active tokens at rest.

let adminSessionToken = '';
let customerSessionToken = '';

export function setAdminSessionToken(token: string): void {
  adminSessionToken = String(token || '').trim();
}

export function getAdminSessionToken(): string {
  return adminSessionToken;
}

export function clearAdminSessionToken(): void {
  adminSessionToken = '';
}

export function getAdminAuthHeaders(): Record<string, string> {
  return adminSessionToken
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${adminSessionToken}` }
    : { 'Content-Type': 'application/json' };
}

export function setCustomerSessionToken(token: string): void {
  customerSessionToken = String(token || '').trim();
}

export function getCustomerSessionToken(): string {
  return customerSessionToken;
}

export function clearCustomerSessionToken(): void {
  customerSessionToken = '';
}

export function getCustomerAuthHeaders(): Record<string, string> {
  return customerSessionToken
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${customerSessionToken}` }
    : { 'Content-Type': 'application/json' };
}

export function getBestAvailableAuthHeaders(): Record<string, string> {
  const token = adminSessionToken || customerSessionToken;
  return token
    ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    : { 'Content-Type': 'application/json' };
}
