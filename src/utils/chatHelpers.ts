import { getCopy, type Locale } from './i18n';

export type VideoPhase = 'entering' | 'greeting' | 'ready';

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isError?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  cleaned: string;
  error?: string;
}

export const MAX_PROMPT_LENGTH = 800;

export function validatePrompt(raw: string, locale: Locale = 'ka'): ValidationResult {
  const copy = getCopy(locale);
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return {
      valid: false,
      cleaned: '',
      error: copy.promptEmptyError,
    };
  }
  if (cleaned.length > MAX_PROMPT_LENGTH) {
    return {
      valid: false,
      cleaned: cleaned.slice(0, MAX_PROMPT_LENGTH),
      error: copy.promptMaxLengthError(MAX_PROMPT_LENGTH),
    };
  }
  return { valid: true, cleaned };
}

export function resolveExperiencePhase(
  currentTime: number,
  duration: number,
  autostart: boolean,
  hasEnded = false
): VideoPhase {
  if (autostart || hasEnded) {
    return 'ready';
  }
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 7.5;
  const readyThreshold = Math.min(4.8, safeDuration * 0.65);
  const greetingThreshold = Math.min(2.6, safeDuration * 0.35);

  if (currentTime >= readyThreshold) {
    return 'ready';
  }
  if (currentTime >= greetingThreshold) {
    return 'greeting';
  }
  return 'entering';
}

export interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

export function normalizeConversationTurns(turns: readonly ChatTurn[]): ChatTurn[] {
  const normalized: ChatTurn[] = [];
  for (const turn of turns) {
    const cleaned = turn.text.trim();
    if (!cleaned) {
      continue;
    }
    if (normalized.length === 0 && turn.role !== 'user') {
      continue;
    }
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === turn.role) {
      prev.text = `${prev.text}\n${cleaned}`;
    } else {
      normalized.push({ role: turn.role, text: cleaned });
    }
  }
  return normalized;
}

export function buildChatHistory(
  messages: ChatMessage[],
  maxItems = 16
): ChatTurn[] {
  const filtered = messages
    .filter((m) => !m.isError && m.text.trim().length > 0)
    .slice(-maxItems)
    .map((m) => ({
      role: m.role,
      text: m.text.trim(),
    }));
  return normalizeConversationTurns(filtered);
}

export interface ParsedSseResult {
  events: Array<{ type: 'delta' | 'done' | 'error'; text?: string; error?: string }>;
  remainder: string;
}

export function parseSseChunk(chunk: string, carry = ''): ParsedSseResult {
  const combined = carry + chunk;
  const lines = combined.split('\n');
  const remainder = lines.pop() ?? '';
  const events: ParsedSseResult['events'] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) {
      continue;
    }
    const jsonPayload = trimmed.slice(5).trim();
    if (!jsonPayload) {
      continue;
    }
    try {
      const parsed = JSON.parse(jsonPayload) as {
        type?: string;
        text?: string;
        error?: string;
      };
      if (parsed.type === 'delta' && typeof parsed.text === 'string') {
        events.push({ type: 'delta', text: parsed.text });
      } else if (parsed.type === 'done') {
        events.push({ type: 'done' });
      } else if (parsed.type === 'error') {
        events.push({ type: 'error', error: parsed.error || 'დაფიქსირდა შეცდომა.' });
      }
    } catch {
      // Ignore malformed partial frames
    }
  }

  return { events, remainder };
}

export function extractReadableError(err: unknown): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : '';

  const lower = raw.toLowerCase();
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return 'სერვერი ამ წუთას დატვირთულია. გთხოვთ, სცადოთ ხელახლა რამდენიმე წამში.';
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return 'დროებითი ლიმიტი ამოიწურა. სცადეთ ხელახლა მალე.';
  }
  if (
    lower.includes('api_key') ||
    lower.includes('permission_denied') ||
    lower.includes('403') ||
    lower.includes('401')
  ) {
    return 'AI სერვისის გასაღები არასწორია ან არ არის აქტიური.';
  }
  return 'პასუხის მიღება დროებით ვერ მოხერხდა. გთხოვთ, სცადოთ ხელახლა.';
}

export type LogoVariantId = 'liquid-k' | 'eclipse' | 'threshold';

export interface LogoVariantMeta {
  id: LogoVariantId;
  label: string;
  subtitle: string;
}

export const LOGO_VARIANTS: LogoVariantMeta[] = [
  {
    id: 'liquid-k',
    label: 'ლიქუიდ K',
    subtitle: 'მყარი ღერძი და მინის რკალი',
  },
  {
    id: 'eclipse',
    label: 'შუქის წრე',
    subtitle: 'დაბნელების ოპტიკური რგოლი',
  },
  {
    id: 'threshold',
    label: 'ღია კარი',
    subtitle: 'შემოსასვლელი შუქის კუთხე',
  },
];

export function resolveLogoVariantId(raw: string | null | undefined): LogoVariantId {
  if (raw === 'eclipse' || raw === 'threshold' || raw === 'liquid-k') {
    return raw;
  }
  return 'threshold';
}

export interface FormattedSegment {
  text: string;
  bold: boolean;
  code?: boolean;
  href?: string;
}

export function parseFormattedSegments(input: string): FormattedSegment[] {
  if (!input) {
    return [];
  }
  const parts = input.split(/(\*\*[^*]+\*\*)/g);
  const segments: FormattedSegment[] = [];
  for (const part of parts) {
    if (!part) {
      continue;
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      segments.push({ text: part.slice(2, -2), bold: true });
    } else {
      segments.push({ text: part, bold: false });
    }
  }
  return segments;
}

const INLINE_TOKEN_RE =
  /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)>,]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

export function parseInlineSegments(input: string): FormattedSegment[] {
  if (!input) {
    return [];
  }
  const segments: FormattedSegment[] = [];
  let lastIndex = 0;

  for (const match of input.matchAll(INLINE_TOKEN_RE)) {
    const token = match[0];
    const start = match.index ?? 0;
    if (start > lastIndex) {
      segments.push({ text: input.slice(lastIndex, start), bold: false });
    }

    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      segments.push({ text: token.slice(2, -2), bold: true });
    } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      segments.push({ text: token.slice(1, -1), bold: false, code: true });
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      const cleanedUrl = token.replace(/[.,;!?]+$/, '');
      const trailing = token.slice(cleanedUrl.length);
      segments.push({ text: cleanedUrl, bold: false, href: cleanedUrl });
      if (trailing) {
        segments.push({ text: trailing, bold: false });
      }
    } else if (token.includes('@')) {
      segments.push({ text: token, bold: false, href: `mailto:${token}` });
    } else {
      segments.push({ text: token, bold: false });
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < input.length) {
    segments.push({ text: input.slice(lastIndex), bold: false });
  }

  return segments;
}

export type MessageBlock =
  | { type: 'paragraph'; segments: FormattedSegment[] }
  | { type: 'bullet'; segments: FormattedSegment[] }
  | { type: 'numbered'; index: string; segments: FormattedSegment[] };

export function parseMessageBlocks(input: string): MessageBlock[] {
  if (!input) {
    return [];
  }
  const lines = input.split('\n');
  const blocks: MessageBlock[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•])\s+(.+)$/);
    if (bulletMatch) {
      blocks.push({
        type: 'bullet',
        segments: parseInlineSegments(bulletMatch[1]),
      });
      continue;
    }

    const numberedMatch = trimmed.match(/^(\d{1,2})\.\s+(.+)$/);
    if (numberedMatch) {
      blocks.push({
        type: 'numbered',
        index: numberedMatch[1],
        segments: parseInlineSegments(numberedMatch[2]),
      });
      continue;
    }

    blocks.push({
      type: 'paragraph',
      segments: parseInlineSegments(trimmed),
    });
  }

  return blocks;
}

const PORTFOLIO_TOKEN = '[[PORTFOLIO]]';

export function extractPortfolioDirective(raw: string): {
  cleanText: string;
  hasDirective: boolean;
} {
  if (!raw) {
    return { cleanText: '', hasDirective: false };
  }
  const hasDirective = raw.includes(PORTFOLIO_TOKEN);
  const cleanText = raw
    .replace(/\[\[PORTFOLIO\]\]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
  return { cleanText, hasDirective };
}

export function isPortfolioQuery(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('პორტფოლიო') ||
    lower.includes('პორთფოლიო') ||
    lower.includes('ნამუშევ') ||
    lower.includes('პროექტებ') ||
    lower.includes('მაგალით') ||
    lower.includes('ვიდეოებ') ||
    lower.includes('portfolio') ||
    lower.includes('case stud') ||
    lower.includes('showreel') ||
    lower.includes('портфолио') ||
    lower.includes('работ') ||
    lower.includes('проект') ||
    lower.includes('кейс') ||
    lower.includes('шоурил')
  );
}



