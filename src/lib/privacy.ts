/**
 * Claude-Mem inspired `<private>...</private>` content guard.
 * Personal notes wrapped in <private> tags stay visible in personal editing,
 * while automatically being stripped from Manager Reports and Briefing Mode.
 */
const PRIVATE_BLOCK_RE = /<private>[\s\S]*?<\/private>/gi;

export function hasPrivateContent(text: string): boolean {
  if (!text) return false;
  PRIVATE_BLOCK_RE.lastIndex = 0;
  return PRIVATE_BLOCK_RE.test(text);
}

export function countPrivateSegments(text: string): number {
  if (!text) return 0;
  const matches = text.match(PRIVATE_BLOCK_RE);
  return matches ? matches.length : 0;
}

export function stripPrivateContent(text: string): string {
  if (!text) return '';
  return text
    .replace(PRIVATE_BLOCK_RE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
