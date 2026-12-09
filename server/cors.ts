export function normalizeAllowedOrigins(rawOrigin?: string): '*' | string[] {
  const trimmed = (rawOrigin ?? '*').trim();
  if (!trimmed || trimmed === '*') {
    return '*';
  }

  const origins = new Set<string>();
  for (const part of trimmed.split(',')) {
    const entry = part.trim().replace(/\/+$/, '');
    if (!entry) continue;
    if (entry === '*') {
      return '*';
    }
    if (entry.startsWith('http://') || entry.startsWith('https://')) {
      origins.add(entry);
    } else if (entry.startsWith('localhost') || entry.startsWith('127.0.0.1')) {
      origins.add(`http://${entry}`);
    } else {
      // Render's `property: host` omits the URL scheme; accept https (and http for local proxies)
      origins.add(`https://${entry}`);
      origins.add(`http://${entry}`);
    }
  }

  return origins.size > 0 ? Array.from(origins) : '*';
}
