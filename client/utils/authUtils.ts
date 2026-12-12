export function extractAuthErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const raw = (err as { code?: unknown }).code;
    if (typeof raw === 'string') return raw;
  }
  return '';
}

export function isSameOriginAuthDomain(
  currentHost: string,
  authDomain: string | undefined,
): boolean {
  if (!currentHost || !authDomain) return false;
  return currentHost.toLowerCase() === authDomain.toLowerCase();
}

export function shouldFallbackToRedirect(
  code: string,
  isEmbeddedIframe: boolean,
  isSameOriginAuth = false,
): boolean {
  if (isEmbeddedIframe || !isSameOriginAuth) return false;
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  );
}

export function canOfferRedirectRetry(
  code: string,
  isEmbeddedIframe: boolean,
  isSameOriginAuth = false,
): boolean {
  if (isEmbeddedIframe || !isSameOriginAuth) return false;
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/operation-not-supported-in-this-environment'
  );
}

export function shouldOfferInlineGoogleFallback(code: string): boolean {
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/operation-not-supported-in-this-environment'
  );
}

export function formatAuthErrorMessage(
  err: unknown,
  hostname: string,
  isEmbeddedIframe: boolean,
): string {
  const code = extractAuthErrorCode(err);

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return isEmbeddedIframe
      ? 'Google sign-in popup was closed before completing. Try again or use the direct Google button below.'
      : 'Google sign-in popup was closed before completing. Try again or use the direct Google button below.';
  }

  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the sign-in popup. Use the direct Google Sign-In button below or allow popups for this site.';
  }

  if (code === 'auth/operation-not-supported-in-this-environment') {
    return 'Popup sign-in is restricted in this browser view. Use the direct Google Sign-In button below or play as Guest.';
  }

  if (code === 'auth/unauthorized-domain') {
    const safeHost = hostname || 'this domain';
    return `Domain "${safeHost}" is not authorized for Google Sign-In yet. Add "${safeHost}" in Firebase Console -> Authentication -> Settings -> Authorized domains, or play as Guest.`;
  }

  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is disabled in Firebase Authentication. Enable the Google provider in Firebase Console or play as Guest.';
  }

  if (code === 'auth/network-request-failed') {
    return 'Network error reaching Google sign-in. Check your internet connection or play as Guest.';
  }

  if (code === 'auth/user-disabled') {
    return 'This Google account has been disabled in Firebase Authentication.';
  }

  return code
    ? `Could not complete Google sign-in (${code}). Try again or continue as Guest.`
    : 'Could not complete Google sign-in. Try again or continue as Guest.';
}
