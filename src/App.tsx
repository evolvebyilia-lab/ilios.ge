import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  OfficeVideoStage,
  type OfficeVideoStageHandle,
} from './components/OfficeVideoStage';
import { LiquidInputBar } from './components/LiquidInputBar';
import { ChatThread } from './components/ChatThread';
import { BrandLogo } from './components/BrandLogo';
import { PortfolioModal } from './components/PortfolioModal';
import {
  buildChatHistory,
  parseSseChunk,
  type ChatMessage,
  type VideoPhase,
} from './utils/chatHelpers';
import {
  getCopy,
  LOCALE_OPTIONS,
  LOCALE_STORAGE_KEY,
  resolveLocale,
  type Locale,
} from './utils/i18n';
import { type PortfolioVideoItem } from './utils/portfolio';

export default function App() {
  const autostart = useMemo(() => {
    if (typeof window === 'undefined') {
      return false;
    }
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [locale, setLocale] = useState<Locale>(() => {
    if (typeof window === 'undefined') {
      return 'ka';
    }
    try {
      return resolveLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY));
    } catch {
      return 'ka';
    }
  });

  const [phase, setPhase] = useState<VideoPhase>(autostart ? 'ready' : 'entering');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [portfolioItem, setPortfolioItem] = useState<PortfolioVideoItem | null>(null);

  const lastUserPromptRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const videoStageRef = useRef<OfficeVideoStageHandle | null>(null);
  const greetingSpokenRef = useRef(false);

  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number | null;
    offsetTop: number;
    keyboardOpen: boolean;
  }>({
    height: null,
    offsetTop: 0,
    keyboardOpen: false,
  });

  const copy = getCopy(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage access restrictions
    }
  }, [locale]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) {
      return;
    }

    const vv = window.visualViewport;
    let baselineHeight = window.innerHeight;

    const syncViewport = () => {
      const isCompactTouch =
        window.innerWidth < 768 ||
        window.matchMedia?.('(pointer: coarse)').matches;
      if (!isCompactTouch) {
        setViewportMetrics((prev) =>
          prev.height === null && prev.offsetTop === 0 && !prev.keyboardOpen
            ? prev
            : { height: null, offsetTop: 0, keyboardOpen: false }
        );
        return;
      }

      if (vv.height > baselineHeight) {
        baselineHeight = vv.height;
      }
      const heightDiff = Math.max(window.innerHeight, baselineHeight) - vv.height;
      const keyboardOpen = heightDiff > 120;

      if (keyboardOpen) {
        setViewportMetrics({
          height: Math.round(vv.height),
          offsetTop: Math.max(0, Math.round(vv.offsetTop)),
          keyboardOpen: true,
        });
      } else {
        baselineHeight = Math.max(window.innerHeight, vv.height);
        setViewportMetrics((prev) =>
          prev.height === null && prev.offsetTop === 0 && !prev.keyboardOpen
            ? prev
            : { height: null, offsetTop: 0, keyboardOpen: false }
        );
      }
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    window.addEventListener('orientationchange', syncViewport);

    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  const streamAnswer = useCallback(
    async (updatedMessages: ChatMessage[], assistantId: string, activeLocale: Locale) => {
      const activeCopy = getCopy(activeLocale);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsStreaming(true);

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: buildChatHistory(updatedMessages),
            locale: activeLocale,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let errMessage = activeCopy.connectionError;
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson?.error) {
              errMessage = errJson.error;
            }
          } catch {
            // Keep localized default error message
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, text: errMessage, isError: true } : m
            )
          );
          return;
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error(activeCopy.streamUnavailableError);
        }

        const decoder = new TextDecoder();
        let carry = '';
        let receivedDelta = false;
        let receivedError = false;

        const processEvents = (
          events: ReturnType<typeof parseSseChunk>['events']
        ) => {
          for (const evt of events) {
            if (evt.type === 'delta' && evt.text) {
              receivedDelta = true;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, text: m.text + evt.text } : m
                )
              );
            } else if (evt.type === 'error') {
              receivedError = true;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        text: evt.error || activeCopy.responseFailedError,
                        isError: true,
                      }
                    : m
                )
              );
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          const chunkText = decoder.decode(value, { stream: true });
          const parsed = parseSseChunk(chunkText, carry);
          carry = parsed.remainder;
          processEvents(parsed.events);
        }

        const trailing = decoder.decode();
        if (trailing || carry) {
          const finalParsed = parseSseChunk(`${trailing}\n`, carry);
          processEvents(finalParsed.events);
        }

        if (!receivedDelta && !receivedError) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, text: activeCopy.responseFailedError, isError: true }
                : m
            )
          );
        }
      } catch (error) {
        if ((error as Error)?.name === 'AbortError') {
          return;
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: activeCopy.networkError,
                  isError: true,
                }
              : m
          )
        );
      } finally {
        setIsStreaming(false);
      }
    },
    []
  );

  const handleSend = useCallback(
    (promptText: string) => {
      const userId = `u-${Date.now()}`;
      const assistantId = `a-${Date.now() + 1}`;
      lastUserPromptRef.current = promptText;

      const cleanExisting = messages.filter((m) => !m.isError);
      const nextHistory: ChatMessage[] = [
        ...cleanExisting,
        { id: userId, role: 'user', text: promptText },
      ];
      const withPlaceholder: ChatMessage[] = [
        ...nextHistory,
        { id: assistantId, role: 'model', text: '' },
      ];

      setMessages(withPlaceholder);
      void streamAnswer(nextHistory, assistantId, locale);
    },
    [locale, messages, streamAnswer]
  );

  const handleRetry = useCallback(() => {
    if (isStreaming || !lastUserPromptRef.current) {
      return;
    }
    const cleanWithoutLastError = messages.filter((m) => !m.isError);
    const assistantId = `a-${Date.now()}`;
    setMessages([
      ...cleanWithoutLastError,
      { id: assistantId, role: 'model', text: '' },
    ]);
    void streamAnswer(cleanWithoutLastError, assistantId, locale);
  }, [isStreaming, locale, messages, streamAnswer]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setMessages((prev) =>
      prev.filter((m, idx) => {
        const isLastEmptyAssistant =
          idx === prev.length - 1 && m.role === 'model' && m.text.trim().length === 0;
        return !isLastEmptyAssistant;
      })
    );
  }, []);

  const handleChatInteract = useCallback(() => {
    if (phase === 'entering' || greetingSpokenRef.current) {
      return;
    }
    const didTrigger = videoStageRef.current?.triggerGreetingSpeech() ?? false;
    if (didTrigger) {
      greetingSpokenRef.current = true;
    }
  }, [phase]);

  const handleClear = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setMessages([]);
  }, []);

  const handleDiscussProject = useCallback(
    (promptText: string) => {
      setPortfolioItem(null);
      handleSend(promptText);
    },
    [handleSend]
  );

  const showGreeting =
    messages.length === 0 &&
    !viewportMetrics.keyboardOpen &&
    (phase === 'greeting' || phase === 'ready');

  const appShellStyle: CSSProperties = {
    '--app-height':
      viewportMetrics.height !== null ? `${viewportMetrics.height}px` : '100dvh',
    height: 'var(--app-height)',
    transform:
      viewportMetrics.offsetTop > 0
        ? `translate3d(0, ${viewportMetrics.offsetTop}px, 0)`
        : undefined,
  } as CSSProperties;

  return (
    <main
      data-phase={phase}
      data-locale={locale}
      data-keyboard-open={viewportMetrics.keyboardOpen ? 'true' : 'false'}
      style={appShellStyle}
      className="relative w-full overflow-hidden"
    >
      <OfficeVideoStage
        ref={videoStageRef}
        autostart={autostart}
        altText={copy.officeAlt}
        isTyping={isTyping}
        onPhaseChange={setPhase}
      />

      {/* Top architectural bar: unboxed ILIOS AI emblem left, quiet 3-language switcher right */}
      <header className="pointer-events-none relative z-30 flex items-center justify-between gap-2 px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-2.5 sm:px-8 sm:py-5">
        <div className="pointer-events-auto min-w-0">
          <BrandLogo isStreaming={isStreaming} altText={copy.logoAlt} />
        </div>

        <div
          role="group"
          aria-label={copy.languageSwitchLabel}
          className="pointer-events-auto inline-flex h-9 sm:h-auto shrink-0 items-center gap-0.5 rounded-xl border border-white/10 bg-[#0A0F1A]/48 p-0.5 sm:p-1 backdrop-blur-xl"
        >
          {LOCALE_OPTIONS.map((option) => {
            const isSelected = option.id === locale;
            return (
              <button
                key={option.id}
                type="button"
                aria-label={option.ariaLabel}
                aria-pressed={isSelected}
                data-locale-option={option.id}
                onClick={() => setLocale(option.id)}
                className={`h-7.5 min-w-[30px] sm:min-w-[34px] rounded-lg px-2 text-[11px] sm:text-[11.5px] font-semibold tracking-[0.06em] transition-all duration-200 active:scale-[0.95] focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  isSelected
                    ? 'bg-white/14 text-amber-200'
                    : 'text-[#94A3B8] hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Bottom focal stage: greeting / glassmorphic chat + frosted-glass input dock */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-3 sm:px-6 ${
          viewportMetrics.keyboardOpen
            ? 'pb-2 sm:pb-4'
            : messages.length > 0
              ? 'pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-5'
              : 'pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-8'
        }`}
      >
        <div className="pointer-events-auto w-full max-w-[720px]">
          <AnimatePresence mode="wait">
            {showGreeting && (
              <motion.div
                key={`greeting-${locale}`}
                initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                onClick={handleChatInteract}
                className="mb-3 sm:mb-4 px-2 text-center cursor-pointer"
              >
                <h1 className="greeting-title text-[1.32rem] min-[390px]:text-[1.48rem] sm:text-[2.1rem] md:text-[2.35rem] font-semibold text-white">
                  {copy.greeting}
                </h1>
              </motion.div>
            )}
          </AnimatePresence>

          <ChatThread
            locale={locale}
            messages={messages}
            isStreaming={isStreaming}
            isKeyboardOpen={viewportMetrics.keyboardOpen}
            onRetry={handleRetry}
            onClear={handleClear}
            onSelectPortfolioItem={setPortfolioItem}
          />

          <LiquidInputBar
            locale={locale}
            isStreaming={isStreaming}
            onSend={handleSend}
            onStop={handleStop}
            onInteract={handleChatInteract}
            onTypingChange={setIsTyping}
          />
        </div>
      </div>

      <AnimatePresence>
        {portfolioItem && (
          <PortfolioModal
            locale={locale}
            activeItem={portfolioItem}
            onSelectItem={setPortfolioItem}
            onClose={() => setPortfolioItem(null)}
            onDiscussProject={handleDiscussProject}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
