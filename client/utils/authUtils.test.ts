import { describe, expect, it } from 'vitest';
import {
  canOfferRedirectRetry,
  extractAuthErrorCode,
  formatAuthErrorMessage,
  isSameOriginAuthDomain,
  shouldFallbackToRedirect,
  shouldOfferInlineGoogleFallback,
} from './authUtils';

describe('authUtils', () => {
  it('extracts Firebase auth error codes safely', () => {
    expect(extractAuthErrorCode({ code: 'auth/popup-blocked' })).toBe(
      'auth/popup-blocked',
    );
    expect(extractAuthErrorCode(new Error('boom'))).toBe('');
    expect(extractAuthErrorCode(null)).toBe('');
  });

  it('detects same-origin vs cross-origin authDomain accurately', () => {
    expect(
      isSameOriginAuthDomain('app.example.com', 'app.example.com'),
    ).toBe(true);
    expect(
      isSameOriginAuthDomain(
        'ais-dev-abc.run.app',
        'copper-facility-m5xj8.firebaseapp.com',
      ),
    ).toBe(false);
  });

  it('only falls back to redirect when top-level AND same-origin authDomain', () => {
    expect(shouldFallbackToRedirect('auth/popup-blocked', false, true)).toBe(true);
    expect(shouldFallbackToRedirect('auth/popup-blocked', false, false)).toBe(false);
    expect(
      shouldFallbackToRedirect(
        'auth/operation-not-supported-in-this-environment',
        false,
        true,
      ),
    ).toBe(true);
    expect(shouldFallbackToRedirect('auth/popup-blocked', true, true)).toBe(false);
    expect(shouldFallbackToRedirect('auth/unauthorized-domain', false, true)).toBe(false);
  });

  it('offers redirect retry only when top-level and same-origin, and inline GIS fallback on popup errors', () => {
    expect(canOfferRedirectRetry('auth/popup-closed-by-user', false, true)).toBe(true);
    expect(canOfferRedirectRetry('auth/popup-closed-by-user', false, false)).toBe(false);
    expect(canOfferRedirectRetry('auth/popup-closed-by-user', true, true)).toBe(false);
    expect(shouldOfferInlineGoogleFallback('auth/popup-blocked')).toBe(true);
    expect(shouldOfferInlineGoogleFallback('auth/network-request-failed')).toBe(false);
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
