import { describe, expect, it } from 'vitest';
import { resolveServerBaseUrl } from './socketClient';

describe('resolveServerBaseUrl', () => {
  it('normalizes bare Render hostnames to https', () => {
    expect(resolveServerBaseUrl('move-tic-tac-server.onrender.com/')).toBe(
      'https://move-tic-tac-server.onrender.com',
    );
  });

  it('prefixes localhost hostnames with http', () => {
    expect(resolveServerBaseUrl('localhost:3000/')).toBe('http://localhost:3000');
    expect(resolveServerBaseUrl('127.0.0.1:3000')).toBe('http://127.0.0.1:3000');
  });

  it('preserves explicit https and http URLs without trailing slash', () => {
    expect(resolveServerBaseUrl('https://api.example.com/')).toBe(
      'https://api.example.com',
    );
    expect(resolveServerBaseUrl('http://10.0.0.2:4000/')).toBe(
      'http://10.0.0.2:4000',
    );
  });

  it('falls back cleanly when empty without window', () => {
    expect(resolveServerBaseUrl('')).toBe('');
  });
});
