import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Play, RotateCcw, X } from 'lucide-react';
import { motion } from 'motion/react';
import {
  extractPortfolioDirective,
  isPortfolioQuery,
  parseMessageBlocks,
  type ChatMessage,
  type FormattedSegment,
} from '../utils/chatHelpers';
import { getCopy, type Locale } from '../utils/i18n';
import { getPortfolioItems, type PortfolioVideoItem } from '../utils/portfolio';

interface ChatThreadProps {
  locale: Locale;
  messages: ChatMessage[];
  isStreaming: boolean;
  isKeyboardOpen?: boolean;
  onRetry: () => void;
  onClear: () => void;
  onSelectPortfolioItem?: (item: PortfolioVideoItem) => void;
}

function renderSegments(segments: FormattedSegment[]) {
  return segments.map((seg, segIdx) => {
    if (seg.href) {
      const isExternal = seg.href.startsWith('http');
      return (
        <a
          key={segIdx}
          href={seg.href}
          target={isExternal ? '_blank' : undefined}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          className="text-amber-300 underline decoration-amber-400/45 underline-offset-2 transition-colors hover:text-amber-200 hover:decoration-amber-300"
        >
          {seg.text}
        </a>
      );
    }
    if (seg.code) {
      return (
        <code
          key={segIdx}
          className="rounded-md border border-white/12 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[0.88em] text-sky-200"
        >
          {seg.text}
        </code>
      );
    }
    if (seg.bold) {
      return (
        <strong key={segIdx} className="font-semibold text-amber-200">
          {seg.text}
        </strong>
      );
    }
    return <span key={segIdx}>{seg.text}</span>;
  });
}

export function ChatThread({
  locale,
  messages,
  isStreaming,
  isKeyboardOpen = false,
  onRetry,
  onClear,
  onSelectPortfolioItem,
}: ChatThreadProps) {
  const copy = getCopy(locale);
  const portfolioItems = getPortfolioItems(locale);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isPinnedRef = useRef(true);
  const prevMessageCountRef = useRef(messages.length);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
    isPinnedRef.current = true;
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isPinnedRef.current = distanceFromBottom < 52;
  };

  useEffect(() => {
    const messageCountChanged = messages.length !== prevMessageCountRef.current;
    prevMessageCountRef.current = messages.length;

    if (messageCountChanged) {
      const last = messages[messages.length - 1];
      if (last?.role === 'user') {
        isPinnedRef.current = true;
      }
    }

    if (isPinnedRef.current) {
      scrollToBottom(false);
    }
  }, [messages, isStreaming, scrollToBottom]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API might be unavailable in restricted contexts
    }
  };

  if (messages.length === 0) {
    return null;
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 10, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      aria-label={copy.chatRegionLabel}
      className="liquid-chat-panel w-full max-w-[720px] mx-auto mb-2.5 sm:mb-3 rounded-[18px] sm:rounded-[20px] overflow-hidden"
    >
      {/* Minimal header */}
      <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2 sm:px-4.5">
        <span className="text-xs font-medium tracking-[0.01em] text-white/80">
          {copy.strategistName}
        </span>

        <button
          type="button"
          onClick={onClear}
          aria-label={copy.clearChatAriaLabel}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#94A3B8] transition-colors active:scale-[0.94] hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Thread */}
      <div className="relative">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className={`chat-scroll select-text overflow-y-auto px-3 py-2.5 sm:px-4.5 sm:py-3 space-y-2.5 ${
            isKeyboardOpen
              ? 'max-h-[max(84px,min(22dvh,calc(var(--app-height,100dvh)*0.44-108px)))] sm:max-h-[max(120px,min(26vh,calc(var(--app-height,100dvh)*0.45-128px)))]'
              : 'max-h-[max(110px,min(25dvh,calc(var(--app-height,100dvh)*0.45-115px)))] sm:max-h-[max(136px,min(27vh,calc(var(--app-height,100dvh)*0.45-128px)))]'
          }`}
        >
          {messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            const isLast = idx === messages.length - 1;
            const isThinking = !isUser && isStreaming && msg.text.length === 0;
            const isActivelyStreaming = !isUser && isStreaming && isLast && msg.text.length > 0;
            const prevUserMsg =
              idx > 0 && messages[idx - 1]?.role === 'user' ? messages[idx - 1].text : '';

            const { cleanText, hasDirective } = isUser
              ? { cleanText: msg.text, hasDirective: false }
              : extractPortfolioDirective(msg.text);

            const showInlinePortfolio =
              !isUser &&
              !msg.isError &&
              !isThinking &&
              Boolean(onSelectPortfolioItem) &&
              (hasDirective || isPortfolioQuery(prevUserMsg));

            const blocks = parseMessageBlocks(cleanText);
            const canCopy = !isUser && !msg.isError && !isThinking && cleanText.length > 0;
            const isCopied = copiedId === msg.id;

            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className={`group flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={
                    isUser
                      ? 'ka-prose max-w-[86%] sm:max-w-[82%] break-words rounded-2xl rounded-br-sm bg-white/[0.11] border border-white/[0.12] px-3.5 py-2 sm:px-4 sm:py-2.5 text-[14px] sm:text-[15px] text-white'
                      : msg.isError
                        ? 'ka-prose max-w-[92%] break-words rounded-2xl rounded-bl-sm bg-rose-950/65 border border-rose-300/25 px-3.5 py-2 sm:px-4 sm:py-2.5 text-[14px] sm:text-[14.5px] text-rose-100'
                        : 'ka-prose relative max-w-[92%] break-words rounded-2xl rounded-bl-sm bg-[#0B111E]/78 border border-white/[0.08] px-3.5 py-2.5 sm:px-4 sm:py-3 text-[14px] sm:text-[15px] text-white/95'
                  }
                >
                  {isThinking ? (
                    <div className="flex items-center gap-2 py-0.5">
                      <span className="inline-flex items-center gap-1" aria-hidden="true">
                        <span
                          className="ilios-typing-dot h-1.5 w-1.5 rounded-full bg-amber-300"
                          style={{ animationDelay: '0ms' }}
                        />
                        <span
                          className="ilios-typing-dot h-1.5 w-1.5 rounded-full bg-amber-200"
                          style={{ animationDelay: '160ms' }}
                        />
                        <span
                          className="ilios-typing-dot h-1.5 w-1.5 rounded-full bg-sky-300"
                          style={{ animationDelay: '320ms' }}
                        />
                      </span>
                      <span className="sr-only">{copy.thinking}</span>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        {blocks.map((block, bIdx) => {
                          const isLastBlock = bIdx === blocks.length - 1;
                          if (block.type === 'bullet') {
                            return (
                              <div key={bIdx} className="flex items-start gap-2.5 pl-0.5">
                                <span
                                  aria-hidden="true"
                                  className="mt-[0.58em] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300/80"
                                />
                                <p className="min-w-0 flex-1">
                                  {renderSegments(block.segments)}
                                  {isActivelyStreaming && isLastBlock && (
                                    <span className="ilios-stream-caret" aria-hidden="true" />
                                  )}
                                </p>
                              </div>
                            );
                          }
                          if (block.type === 'numbered') {
                            return (
                              <div key={bIdx} className="flex items-start gap-2 pl-0.5">
                                <span className="mt-0.5 shrink-0 text-xs font-semibold text-amber-300/85 tabular-nums">
                                  {block.index}.
                                </span>
                                <p className="min-w-0 flex-1">
                                  {renderSegments(block.segments)}
                                  {isActivelyStreaming && isLastBlock && (
                                    <span className="ilios-stream-caret" aria-hidden="true" />
                                  )}
                                </p>
                              </div>
                            );
                          }
                          return (
                            <p key={bIdx} className="whitespace-pre-wrap">
                              {renderSegments(block.segments)}
                              {isActivelyStreaming && isLastBlock && (
                                <span className="ilios-stream-caret" aria-hidden="true" />
                              )}
                            </p>
                          );
                        })}
                      </div>

                      {canCopy && !isActivelyStreaming && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, cleanText)}
                          aria-label={copy.copyAriaLabel}
                          className="hidden sm:inline-flex absolute right-2 top-2 h-6 w-6 items-center justify-center rounded-md text-[#94A3B8] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-white/10 hover:text-white focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-amber-400"
                        >
                          {isCopied ? (
                            <Check className="h-3 w-3 text-amber-300" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      )}

                      {showInlinePortfolio && onSelectPortfolioItem && (
                        <div
                          aria-label={copy.inlinePortfolioSectionLabel}
                          className="mt-3 border-t border-white/10 pt-3"
                        >
                          <p className="mb-2 text-[11px] font-medium text-[#94A3B8]">
                            {copy.inlinePortfolioHeading}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {portfolioItems.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => onSelectPortfolioItem(item)}
                                className="group/card flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-left transition-colors active:scale-[0.99] hover:border-amber-400/45 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-amber-400"
                              >
                                <div className="relative h-11 w-18 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0A0F1A]">
                                  <video
                                    src={item.videoSrc}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    aria-hidden="true"
                                    className="h-full w-full object-cover opacity-85 transition-opacity group-hover/card:opacity-100"
                                  />
                                  <span
                                    aria-hidden="true"
                                    className="absolute inset-0 flex items-center justify-center bg-[#0A0F1A]/35 text-amber-300"
                                  >
                                    <Play className="h-3 w-3 fill-current" />
                                  </span>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <span className="block text-[10.5px] font-medium text-amber-300/90 tabular-nums">
                                    {item.indexLabel} · {item.durationLabel}
                                  </span>
                                  <span className="mt-0.5 block line-clamp-2 sm:truncate text-xs font-semibold leading-snug text-white">
                                    {item.title}
                                  </span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {msg.isError && (
                    <button
                      type="button"
                      onClick={onRetry}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/25"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{copy.retry}</span>
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </motion.section>
  );
}
