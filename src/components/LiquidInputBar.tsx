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
  onTypingChange?: (isTyping: boolean) => void;
}

const TYPING_INACTIVITY_MS = 1800;

export function LiquidInputBar({
  locale,
  isStreaming,
  onSend,
  onStop,
  onInteract,
  onTypingChange,
}: LiquidInputBarProps) {
  const copy = getCopy(locale);
  const [value, setValue] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const typingActiveRef = useRef(false);
  const onTypingChangeRef = useRef(onTypingChange);
  onTypingChangeRef.current = onTypingChange;

  const setTypingState = (next: boolean) => {
    if (typingActiveRef.current === next) {
      return;
    }
    typingActiveRef.current = next;
    onTypingChangeRef.current?.(next);
  };

  const stopTypingImmediately = () => {
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    setTypingState(false);
  };

  const notifyTypingActivity = (nextValue: string) => {
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (nextValue.trim().length === 0) {
      setTypingState(false);
      return;
    }
    setTypingState(true);
    typingTimeoutRef.current = window.setTimeout(() => {
      typingTimeoutRef.current = null;
      setTypingState(false);
    }, TYPING_INACTIVITY_MS);
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) {
      return;
    }
    if (!value) {
      el.style.height = '';
      return;
    }
    el.style.height = 'auto';
    if (el.scrollHeight > 0) {
      el.style.height = `${Math.max(44, Math.min(el.scrollHeight, 132))}px`;
    }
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
      if (typingTimeoutRef.current !== null) {
        window.clearTimeout(typingTimeoutRef.current);
      }
      if (typingActiveRef.current) {
        typingActiveRef.current = false;
        onTypingChangeRef.current?.(false);
      }
    };
  }, []);

  const submitValue = () => {
    if (isStreaming) {
      return;
    }
    const check = validatePrompt(value, locale);
    if (!check.valid) {
      setValidationError(check.error ?? copy.promptEmptyError);
      return;
    }
    stopTypingImmediately();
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
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (!target?.closest('button')) {
            textareaRef.current?.focus();
          }
          if (!isStreaming) {
            onInteract?.();
          }
        }}
        onMouseMove={handlePointerMove}
        data-active={isStreaming || hasText ? 'true' : 'false'}
        data-streaming={isStreaming ? 'true' : 'false'}
        className="liquid-shell relative overflow-hidden px-2.5 py-1.5 sm:px-3.5 sm:py-2"
      >
        <div className="relative z-10 flex min-h-[46px] sm:min-h-[52px] items-end gap-2 sm:gap-3">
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
              const nextVal = e.target.value;
              setValue(nextVal);
              notifyTypingActivity(nextVal);
              if (validationError) {
                setValidationError(null);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder={copy.inputPlaceholder}
            autoComplete="off"
            enterKeyHint="send"
            className="chat-scroll ka-prose select-text min-w-0 flex-1 resize-none bg-transparent px-2 sm:px-3 py-2.5 sm:py-3 text-[16px] sm:text-[15px] font-medium tracking-normal text-white placeholder:truncate placeholder:text-[13.5px] min-[400px]:placeholder:text-[14.5px] sm:placeholder:text-[15px] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#94A3B8]/85 focus:outline-none max-h-[108px] sm:max-h-[132px]"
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
              className="mb-0.5 sm:mb-1 flex h-10 w-10 sm:h-10.5 sm:w-10.5 shrink-0 items-center justify-center rounded-[12px] sm:rounded-[14px] border border-amber-300/40 bg-amber-400/15 text-amber-200 transition-all duration-150 active:scale-[0.94] hover:bg-amber-400/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label={copy.sendAriaLabel}
              className={`liquid-send-orb mb-0.5 sm:mb-1 flex h-10 w-10 sm:h-10.5 sm:w-10.5 shrink-0 items-center justify-center rounded-[12px] sm:rounded-[14px] text-[#0A0F1A] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
                hasText ? 'scale-[1.02]' : ''
              }`}
            >
              <ArrowUp className="h-4.5 w-4.5 stroke-[2.5]" />
            </button>
          )}
        </div>
      </form>

      {validationError && (
        <p
          role="status"
          className="ka-prose mt-2 text-center text-xs font-medium text-amber-300 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]"
        >
          {validationError}
        </p>
      )}
    </div>
  );
}
