import type { CoverPalette } from '../types/book';

interface LloydsLogoProps {
  palette: CoverPalette;
  title?: string;
  subtitle?: string;
  variant?: 'cover' | 'spine' | 'back';
}

/**
 * Tone-on-tone shiny foil emblem matching the book cover hue
 * with subtle metallic sheen contrast.
 */
export function LloydsLogo({
  palette,
  title = "LLOYD'S",
  subtitle = 'Book',
  variant = 'cover',
}: LloydsLogoProps) {
  const foilGradient = `linear-gradient(122deg, ${palette.foilBase} 0%, ${palette.foilBase} 34%, ${palette.foilBright} 50%, ${palette.foilBase} 66%, ${palette.foilBase} 100%)`;

  const embossShadow = `0 1px 0 ${palette.foilBright}40, 0 -1px 1px ${palette.foilShadow}B8, 0 2px 10px ${palette.foilShadow}66`;

  const displayTitle = title.trim();
  const displaySubtitle = subtitle.trim();
  const titleFontSize =
    displayTitle.length > 18
      ? 'clamp(1.25rem, 3vw, 2.05rem)'
      : displayTitle.length > 12
      ? 'clamp(1.55rem, 3.8vw, 2.65rem)'
      : 'clamp(1.95rem, 5vw, 3.6rem)';

  if (variant === 'back') {
    return (
      <div className="flex flex-col items-center gap-2 select-none px-6 sm:px-8 text-center">
        {displayTitle && (
          <span
            className="text-xs sm:text-sm font-bold tracking-[0.22em] uppercase animate-foil-sheen break-words max-w-full"
            style={{
              backgroundImage: foilGradient,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: `drop-shadow(0 -1px 0 ${palette.foilShadow}) drop-shadow(0 1px 0 ${palette.foilBright}33)`,
            }}
          >
            {displayTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center justify-center text-center select-none w-full pl-9 pr-5 sm:px-6">
      {/* Minimal top hairline (no logo) */}
      <div
        className="mb-4 sm:mb-6 w-16 sm:w-20 h-px opacity-75"
        style={{
          background: `linear-gradient(90deg, transparent, ${palette.foilBright}88, transparent)`,
        }}
      />

      {/* Main stacked foil wordmark */}
      <div className="relative flex flex-col items-center leading-[0.94] max-w-full">
        {displayTitle && (
          <div className="relative max-w-full">
            {/* Deep deboss base layer for physical tactile depth */}
            <span
              aria-hidden="true"
              className="absolute inset-0 font-display font-extrabold tracking-[-0.04em] pointer-events-none break-words"
              style={{
                fontSize: titleFontSize,
                color: palette.foilShadow,
                transform: 'translateY(-1.5px)',
                opacity: 0.55,
              }}
            >
              {displayTitle}
            </span>
            {/* Animated shiny tone-on-tone foil face */}
            <h1
              className="relative font-display font-extrabold tracking-[-0.04em] animate-foil-sheen m-0 break-words"
              style={{
                fontSize: titleFontSize,
                backgroundImage: foilGradient,
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                textShadow: embossShadow,
                filter: `drop-shadow(0 1px 0 ${palette.foilBright}38) drop-shadow(0 -1px 1px ${palette.foilShadow}CC)`,
              }}
            >
              {displayTitle}
            </h1>
          </div>
        )}

        {displaySubtitle && (
          <div className="relative mt-2 sm:mt-2.5 flex items-center justify-center max-w-full">
            <span
              className="font-display font-semibold tracking-[0.14em] animate-foil-sheen break-words"
              style={{
                fontSize: 'clamp(1.15rem, 2.8vw, 2.05rem)',
                backgroundImage: foilGradient,
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                filter: `drop-shadow(0 1px 0 ${palette.foilBright}33) drop-shadow(0 -1px 1px ${palette.foilShadow}BB)`,
              }}
            >
              {displaySubtitle}
            </span>
          </div>
        )}
      </div>

      {/* Sculpted geometric bottom hairline */}
      <div className="mt-4 sm:mt-6 w-16 sm:w-20 h-px opacity-75" style={{ background: `linear-gradient(90deg, transparent, ${palette.foilBright}88, transparent)` }} />
    </div>
  );
}
