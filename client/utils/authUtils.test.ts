import { describe, expect, it } from 'vitest';
import {
  canOfferRedirectRetry,
  extractAuthErrorCode,
  formatAuthErrorMessage,
  shouldFallbackToRedirect,
} from './authUtils';

describe('authUtils', () => {
  it('extracts Firebase auth error codes safely', () => {
    expect(extractAuthErrorCode({ code: 'auth/popup-blocked' })).toBe(
      'auth/popup-blocked',
    );
    expect(extractAuthErrorCode(new Error('boom'))).toBe('');
    expect(extractAuthErrorCode(null)).toBe('');
  });

  it('only falls back to redirect when not inside an embedded iframe', () => {
    expect(shouldFallbackToRedirect('auth/popup-blocked', false)).toBe(true);
    expect(
      shouldFallbackToRedirect('auth/operation-not-supported-in-this-environment', false),
    ).toBe(true);
    expect(shouldFallbackToRedirect('auth/popup-blocked', true)).toBe(false);
    expect(shouldFallbackToRedirect('auth/unauthorized-domain', false)).toBe(false);
  });

  it('offers redirect retry on popup failures when top-level', () => {
    expect(canOfferRedirectRetry('auth/popup-closed-by-user', false)).toBe(true);
    expect(canOfferRedirectRetry('auth/popup-closed-by-user', true)).toBe(false);
    expect(canOfferRedirectRetry('auth/network-request-failed', false)).toBe(false);
  });

  it('formats unauthorized-domain and unknown errors with clear diagnostics', () => {
    const unauthMsg = formatAuthErrorMessage(
      { code: 'auth/unauthorized-domain' },
      'move-tic-tac.onrender.com',
      false,
    );
    expect(unauthMsg).toContain('move-tic-tac.onrender.com');
    expect(unauthMsg).toContain('Authorized domains');

    const unknownMsg = formatAuthErrorMessage(
      { code: 'auth/internal-error' },
      'example.com',
      false,
    );
    expect(unknownMsg).toContain('auth/internal-error');
  });
});
