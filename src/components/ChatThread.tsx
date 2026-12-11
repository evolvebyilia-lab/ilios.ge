import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, Check, Copy, Play, RotateCcw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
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
  onRetry,
  onClear,
  onSelectPortfolioItem,
}: ChatThreadProps) {
  const copy = getCopy(locale);
  const portfolioItems = getPortfolioItems(locale);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isPinnedRef = useRef(true);
  const prevMessageCountRef = useRef(messages.length);

  const [showScrollButton, setShowScrollButton] = useState(false);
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
    setShowScrollButton(false);
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const pinned = distanceFromBottom < 52;
    isPinnedRef.current = pinned;
    setShowScrollButton(!pinned);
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
      initial={{ opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      aria-label={copy.chatRegionLabel}
      className="liquid-chat-panel w-full max-w-[720px] mx-auto mb-2.5 sm:mb-3.5 rounded-[18px] sm:rounded-[22px] overflow-hidden"
    >
      {/* Top architectural meniscus highlight */}
      <div
        className="pointer-events-none absolute inset-x-8 sm:inset-x-10 top-0 h-px overflow-hidden opacity-85"
        aria-hidden="true"
      >
        <div className="liquid-meniscus-line h-full w-full" />
      </div>

      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2 sm:px-5 sm:py-2.5">
        <div className="inline-flex items-center gap-2.5">
          <div className="relative">
            <img
              src="/assets/aistudio/Gemini_Generated_Image_itt39itt39itt39i_33afe3cb.jpeg"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="h-5 w-5 rounded-[6px] object-cover scale-110 ring-1 ring-white/20"
            />
            <span
              aria-hidden="true"
              className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[#0D1322] ${
                isStreaming
                  ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)]'
                  : 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.7)]'
              }`}
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold tracking-[0.01em] text-white">
              {copy.strategistName}
            </span>
            {isStreaming && (
              <span
                aria-label={copy.streamingAriaLabel}
                className="text-[11px] font-medium text-sky-300/90"
              >
                · {copy.typingStatus}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClear}
          aria-label={copy.clearChatAriaLabel}
          className="inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-[#94A3B8] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
        >
          <X className="h-3.5 w-3.5" />
          <span>{copy.clearChat}</span>
        </button>
      </div>

      {/* Scrollable Thread */}
      <div className="relative">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="chat-scroll max-h-[min(32dvh,calc(100dvh-185px))] sm:max-h-[min(42vh,calc(100dvh-230px))] overflow-y-auto px-3 py-2.5 sm:px-5 sm:py-3.5 space-y-2.5 sm:space-y-3"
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
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className={`group flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={
                    isUser
                      ? 'ka-prose max-w-[88%] sm:max-w-[85%] break-words rounded-2xl rounded-br-sm bg-gradient-to-br from-amber-400/14 via-sky-400/10 to-[#111827]/85 border border-amber-300/22 px-3.5 py-2 sm:px-4 sm:py-2.5 text-[14px] sm:text-[15px] text-white shadow-[0_6px_22px_-12px_rgba(245,158,11,0.35)]'
                      : msg.isError
                        ? 'ka-prose max-w-[94%] sm:max-w-[92%] break-words rounded-2xl rounded-bl-sm bg-rose-950/65 border border-rose-300/30 px-3.5 py-2 sm:px-4 sm:py-2.5 text-[14px] sm:text-[14.5px] text-rose-100'
                        : 'ka-prose relative max-w-[94%] sm:max-w-[92%] break-words rounded-2xl rounded-bl-sm bg-[#0A0F1A]/82 border border-white/12 border-l-2 border-l-amber-400/55 px-3.5 py-2.5 sm:px-4 sm:py-3 text-[14px] sm:text-[15px] text-white/95 shadow-[0_8px_24px_-14px_rgba(2,5,12,0.85)]'
                  }
                >
                  {isThinking ? (
                    <div className="flex items-center gap-2.5 py-0.5">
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
                      <span className="text-xs font-medium text-[#94A3B8]">
                        {copy.thinking}
                      </span>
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
                                  className="mt-[0.58em] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300/85"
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
                                <span className="mt-0.5 shrink-0 text-xs font-semibold text-amber-300/90 tabular-nums">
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
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, cleanText)}
                            aria-label={copy.copyAriaLabel}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#94A3B8] opacity-75 transition-all hover:bg-white/[0.08] hover:text-white focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-amber-400 sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3 w-3 text-amber-300" />
                                <span className="text-amber-200">{copy.copiedLabel}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {showInlinePortfolio && onSelectPortfolioItem && (
                        <div
                          aria-label={copy.inlinePortfolioSectionLabel}
                          className="mt-3 border-t border-white/10 pt-3"
                        >
                          <p className="mb-2 text-[11px] font-medium text-[#94A3B8]">
                            {copy.inlinePortfolioHeading}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {portfolioItems.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => onSelectPortfolioItem(item)}
                                className="group/card flex items-center gap-3 rounded-xl border border-white/12 bg-[#111827]/75 p-2 text-left transition-all duration-200 hover:border-amber-400/50 hover:bg-[#111827] focus-visible:outline-2 focus-visible:outline-amber-400"
                              >
                                <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-white/12 bg-[#0A0F1A]">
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
                                    <Play className="h-3.5 w-3.5 fill-current" />
                                  </span>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <span className="block text-[10.5px] font-medium text-amber-300/90 tabular-nums">
                                    {item.indexLabel} · {item.durationLabel}
                                  </span>
                                  <span className="mt-0.5 block truncate text-xs font-semibold text-white">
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

        <AnimatePresence>
          {showScrollButton && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.16 }}
              onClick={() => scrollToBottom(true)}
              aria-label={copy.scrollToBottomAriaLabel}
              className="absolute bottom-2.5 right-3 sm:bottom-3 sm:right-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/18 bg-[#0A0F1A]/90 text-amber-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-300/50 hover:text-white focus-visible:outline-2 focus-visible:outline-amber-300"
            >
              <ArrowDown className="h-4 w-4" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}
