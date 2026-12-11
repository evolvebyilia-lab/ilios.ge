interface BrandLogoProps {
  isStreaming?: boolean;
  altText?: string;
}

const ILIOS_LOGO_SRC = '/assets/aistudio/Gemini_Generated_Image_itt39itt39itt39i_33afe3cb.jpeg';

export function BrandLogo({ isStreaming = false, altText = 'ILIOS AI ლოგო' }: BrandLogoProps) {
  return (
    <div
      data-logo-variant="ilios-minimal"
      data-streaming={isStreaming ? 'true' : 'false'}
      className="group inline-flex items-center gap-2.5 sm:gap-3 whitespace-nowrap shrink-0 select-none"
    >
      {/* Seamless blended crystal emblem without any surrounding box or frame */}
      <div className="relative h-9 w-9 sm:h-11 sm:w-11 shrink-0 flex items-center justify-center">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-full blur-md transition-all duration-500 ${
            isStreaming
              ? 'bg-amber-400/40 scale-110'
              : 'bg-amber-400/18 group-hover:bg-amber-400/28'
          }`}
        />
        <div
          className={`relative h-full w-full overflow-hidden rounded-full transition-transform duration-300 ${
            isStreaming ? 'scale-[1.05]' : 'group-hover:scale-[1.03]'
          }`}
          style={{
            WebkitMaskImage:
              'radial-gradient(circle, rgba(0,0,0,1) 52%, rgba(0,0,0,0.6) 74%, rgba(0,0,0,0) 98%)',
            maskImage:
              'radial-gradient(circle, rgba(0,0,0,1) 52%, rgba(0,0,0,0.6) 74%, rgba(0,0,0,0) 98%)',
          }}
        >
          <img
            src={ILIOS_LOGO_SRC}
            alt={altText}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center scale-[1.15] mix-blend-lighten contrast-[1.06] saturate-[1.08]"
            draggable={false}
          />
        </div>
      </div>

      {/* Clean floating ILIOS AI wordmark */}
      <span
        style={{ fontFamily: 'var(--font-display)' }}
        className="inline-flex items-baseline gap-1.5 text-[14px] sm:text-[16px] font-semibold tracking-[0.22em] sm:tracking-[0.26em] text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)]"
      >
        <span>ILIOS</span>
        <span className="text-[12px] sm:text-[13.5px] font-medium tracking-[0.18em] text-amber-300/90">
          AI
        </span>
      </span>
    </div>
  );
}
