import { describe, expect, it } from 'vitest';
import { normalizeAllowedOrigins } from './cors';

describe('normalizeAllowedOrigins', () => {
  it('returns wildcard when unset or *', () => {
    expect(normalizeAllowedOrigins(undefined)).toBe('*');
    expect(normalizeAllowedOrigins('')).toBe('*');
    expect(normalizeAllowedOrigins('*')).toBe('*');
  });

  it('expands bare Render hostnames to https and http origins', () => {
    expect(normalizeAllowedOrigins('move-tic-tac-client.onrender.com')).toEqual([
      'https://move-tic-tac-client.onrender.com',
      'http://move-tic-tac-client.onrender.com',
    ]);
  });

  it('preserves explicit schemes and strips trailing slashes', () => {
    expect(
      normalizeAllowedOrigins('https://example.com/, http://localhost:5173/'),
    ).toEqual(['https://example.com', 'http://localhost:5173']);
  });

  it('prefixes localhost without scheme as http', () => {
    expect(normalizeAllowedOrigins('localhost:3000')).toEqual([
      'http://localhost:3000',
    ]);
  });
});
