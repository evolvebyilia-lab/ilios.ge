interface BrandLogoProps {
  isStreaming?: boolean;
  altText?: string;
}

const ILIOS_LOGO_SRC = '/assets/aistudio/Gemini_Generated_Image_itt39itt39itt39i_33afe3cb.jpeg';

export function BrandLogo({ isStreaming = false, altText = 'ILIOS ლოგო' }: BrandLogoProps) {
  return (
    <div
      data-logo-variant="ilios"
      data-streaming={isStreaming ? 'true' : 'false'}
      className="ilios-brand-badge group inline-flex items-center gap-2 sm:gap-3 overflow-hidden px-2.5 py-1 pr-3.5 sm:px-3 sm:py-1.5 sm:pr-4.5 whitespace-nowrap shrink-0 select-none"
    >
      {/* Subtle top optical meniscus highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-amber-200/45 to-sky-300/30 opacity-80"
      />

      {/* Seamless blended emblem aperture (keeps original emblem intact without boxy square borders) */}
      <div className="relative h-8 w-8 sm:h-10 sm:w-10 shrink-0 flex items-center justify-center">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full blur-md transition-all duration-500 ${
            isStreaming
              ? 'bg-gradient-to-tr from-amber-400/45 via-amber-200/25 to-sky-400/40 scale-110'
              : 'bg-amber-400/22 group-hover:bg-amber-400/32'
          }`}
        />
        <div
          className={`relative h-full w-full overflow-hidden rounded-full transition-transform duration-300 ${
            isStreaming ? 'scale-[1.06]' : 'group-hover:scale-[1.04]'
          }`}
          style={{
            WebkitMaskImage:
              'radial-gradient(circle, rgba(0,0,0,1) 54%, rgba(0,0,0,0.65) 74%, rgba(0,0,0,0) 98%)',
            maskImage:
              'radial-gradient(circle, rgba(0,0,0,1) 54%, rgba(0,0,0,0.65) 74%, rgba(0,0,0,0) 98%)',
          }}
        >
          <img
            src={ILIOS_LOGO_SRC}
            alt={altText}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center scale-[1.14] mix-blend-lighten contrast-[1.06] saturate-[1.1]"
            draggable={false}
          />
        </div>
      </div>

      {/* Delicate architectural hairline divider */}
      <span
        aria-hidden="true"
        className="h-4 sm:h-4.5 w-px bg-gradient-to-b from-transparent via-white/22 to-transparent"
      />

      {/* Wordmark */}
      <div className="flex flex-col leading-none">
        <span
          style={{ fontFamily: 'var(--font-display)' }}
          className="bg-gradient-to-b from-white via-white to-amber-100/85 bg-clip-text text-[13px] sm:text-[15.5px] font-semibold tracking-[0.26em] sm:tracking-[0.32em] text-transparent drop-shadow-[0_1px_10px_rgba(245,158,11,0.18)]"
        >
          ILIOS
        </span>
      </div>
    </div>
  );
}
