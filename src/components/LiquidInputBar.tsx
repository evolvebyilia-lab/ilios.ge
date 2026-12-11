import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { ArrowUp, Square } from 'lucide-react';
import { MAX_PROMPT_LENGTH, validatePrompt } from '../utils/chatHelpers';
import { getCopy, type Locale } from '../utils/i18n';

interface LiquidInputBarProps {
  locale: Locale;
  isStreaming: boolean;
  onSend: (text: string) => void;
  onStop?: () => void;
  onInteract?: () => void;
}

export function LiquidInputBar({
  locale,
  isStreaming,
  onSend,
  onStop,
  onInteract,
}: LiquidInputBarProps) {
  const copy = getCopy(locale);
  const [value, setValue] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [keyPulse, setKeyPulse] = useState(false);

  const formRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pulseTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [value, locale]);

  useEffect(() => {
    setValidationError(null);
  }, [locale]);

  useEffect(() => {
    const handleGlobalShortcut = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'INPUT' ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        textareaRef.current?.focus();
        onInteract?.();
      } else if (e.key === '/' && !isEditing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        textareaRef.current?.focus();
        onInteract?.();
      }
    };

    window.addEventListener('keydown', handleGlobalShortcut);
    return () => window.removeEventListener('keydown', handleGlobalShortcut);
  }, [onInteract]);

  useEffect(() => {
    return () => {
      if (pulseTimeoutRef.current !== null) {
        window.clearTimeout(pulseTimeoutRef.current);
      }
    };
  }, []);

  const triggerPulse = () => {
    setKeyPulse(true);
    if (pulseTimeoutRef.current !== null) {
      window.clearTimeout(pulseTimeoutRef.current);
    }
    pulseTimeoutRef.current = window.setTimeout(() => {
      setKeyPulse(false);
    }, 220);
  };

  const submitValue = () => {
    if (isStreaming) {
      return;
    }
    const check = validatePrompt(value, locale);
    if (!check.valid) {
      setValidationError(check.error ?? copy.promptEmptyError);
      return;
    }
    setValidationError(null);
    setValue('');
    onSend(check.cleaned);
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isStreaming) {
      onStop?.();
      return;
    }
    submitValue();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!isStreaming) {
        submitValue();
      }
    }
  };

  const handlePointerMove = (e: MouseEvent<HTMLFormElement>) => {
    const el = formRef.current;
    if (!el) {
      return;
    }
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--mx', `${x.toFixed(1)}%`);
    el.style.setProperty('--my', `${y.toFixed(1)}%`);
  };

  const hasText = value.trim().length > 0;
  const nearLimit = value.length >= 650;
  const overLimit = value.length > MAX_PROMPT_LENGTH;

  return (
    <div className="w-full max-w-[720px] mx-auto">
      <div
        className="liquid-wrapper relative"
        data-active={isStreaming || hasText ? 'true' : 'false'}
      >
        <div className="liquid-glow-halo" aria-hidden="true" />

        <form
          ref={formRef}
          onSubmit={handleSubmit}
          onClick={() => {
            if (!isStreaming) {
              onInteract?.();
            }
          }}
          onMouseMove={handlePointerMove}
          data-active={isStreaming || hasText ? 'true' : 'false'}
          data-pulse={keyPulse ? 'true' : 'false'}
          data-streaming={isStreaming ? 'true' : 'false'}
          className="liquid-shell relative z-10 overflow-hidden px-2.5 py-1.5 sm:px-4 sm:py-2.5"
        >
          {/* Crisp top architectural meniscus highlight */}
          <div
            className="pointer-events-none absolute inset-x-8 sm:inset-x-10 top-0 h-px overflow-hidden opacity-90"
            aria-hidden="true"
          >
            <div className="liquid-meniscus-line h-full w-full" />
          </div>

          {/* Subtle ambient reflection caustics */}
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
            aria-hidden="true"
          >
            <div className="absolute -left-10 -top-12 h-28 w-52 rounded-full bg-amber-400/10 blur-2xl" />
            <div className="absolute -bottom-12 right-8 h-28 w-44 rounded-full bg-sky-400/8 blur-2xl" />
          </div>

          <div className="relative z-10 flex min-h-[46px] sm:min-h-[54px] items-end gap-2 sm:gap-3">
            <label htmlFor="agency-chat-input" className="sr-only">
              {copy.inputLabel}
            </label>
            <textarea
              ref={textareaRef}
              id="agency-chat-input"
              rows={1}
              value={value}
              onFocus={() => {
                if (typeof window !== 'undefined' && window.scrollY !== 0) {
                  window.scrollTo(0, 0);
                }
              }}
              onChange={(e) => {
                setValue(e.target.value);
                triggerPulse();
                if (validationError) {
                  setValidationError(null);
                }
              }}
              onKeyDown={handleKeyDown}
              placeholder={copy.inputPlaceholder}
              autoComplete="off"
              enterKeyHint="send"
              className="chat-scroll ka-prose min-w-0 flex-1 resize-none bg-transparent px-2 sm:px-3 py-2.5 sm:py-3 text-[16px] sm:text-[15.5px] font-medium tracking-normal text-white placeholder:truncate placeholder:font-normal placeholder:tracking-normal placeholder:text-[#94A3B8]/90 focus:outline-none max-h-[108px] sm:max-h-[132px]"
            />

            {nearLimit && (
              <span
                className={`mb-2.5 shrink-0 text-[11px] font-medium tabular-nums ${
                  overLimit ? 'text-rose-300' : 'text-[#94A3B8]'
                }`}
              >
                {value.length}/{MAX_PROMPT_LENGTH}
              </span>
            )}

            {isStreaming ? (
              <button
                type="submit"
                aria-label={copy.stopAriaLabel}
                className="mb-0.5 sm:mb-1 flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-[12px] sm:rounded-[14px] border border-amber-300/45 bg-amber-400/16 text-amber-200 shadow-[0_0_20px_-4px_rgba(245,158,11,0.45)] transition-all duration-180 hover:bg-amber-400/26 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                aria-label={copy.sendAriaLabel}
                className={`liquid-send-orb mb-0.5 sm:mb-1 flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-[12px] sm:rounded-[14px] text-[#0A0F1A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                  hasText ? 'scale-[1.03]' : ''
                }`}
              >
                <ArrowUp className="h-4.5 w-4.5 stroke-[2.5]" />
              </button>
            )}
          </div>
        </form>
      </div>

      {validationError && (
        <p
          role="status"
          className="ka-prose mt-2.5 text-center text-xs font-medium text-amber-300 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]"
        >
          {validationError}
        </p>
      )}
    </div>
  );
}
