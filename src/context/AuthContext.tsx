import React, { createContext, useContext } from 'react';

export const AuthTokenContext = createContext<string | null>(null);

export function useAuthToken(): string | null {
  return useContext(AuthTokenContext);
}

export function buildAuthHeaders(token: string | null, extra: Record<string, string> = {}): Record<string, string> {
  return token
    ? {
        ...extra,
        Authorization: `Bearer ${token}`
      }
    : { ...extra };
}
