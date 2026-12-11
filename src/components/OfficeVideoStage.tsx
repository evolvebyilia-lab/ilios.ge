import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { type VideoPhase } from '../utils/chatHelpers';
import {
  computeCrossfadeAlpha,
  computeLoopTiming,
  DEFAULT_CROSSFADE_SECONDS,
  getStandbyIndex,
  resolveNextTypingTransition,
  resolvePlaylistSrc,
  type StageClipsConfig,
  type StageState,
  type StageTransitionPlan,
} from '../utils/videoLoop';

export interface OfficeVideoStageHandle {
  triggerGreetingSpeech: () => boolean;
}

interface OfficeVideoStageProps {
  autostart: boolean;
  altText: string;
  isTyping?: boolean;
  onPhaseChange: (phase: VideoPhase) => void;
}

const OFFICE_PHOTO_SRC =
  '/assets/aistudio/Gemini_Generated_Image_4y09gh4y09gh4y09_db7b8990.jpeg';

const CLIP_ENTRY_SIT =
  '/assets/aistudio/__________________________________86b95152_t1.2-3_8bc67045.mp4';
const CLIP_GREETING_SPEECH =
  '/assets/aistudio/Georgian_speech_synthesis_config__e1a80ce8_4f40b588.mp4';
const CLIP_BREATHING =
  '/assets/aistudio/Person_breathing_and_blinking_7da2ca90_93ebc8f7.mp4';
const CLIP_BLINKING_ALT =
  '/assets/aistudio/Creating_person_blinking_and_bre__8bd1e064_0c04fad6.mp4';

// Typing choreography clips (all frame-matched at start/end boundaries)
const CLIP_TYPING_IN =
  '/assets/aistudio/Subject_looking_at_laptop_video_5fb16a35__1__53924e88.mp4';
const CLIP_TYPING_LOOP =
  '/assets/aistudio/Seated_person_breathing_and_blin__d4a34530_98062ed9.mp4';
const CLIP_TYPING_OUT_PRIMARY =
  '/assets/aistudio/Seated_subject_breathing_and_bli__8b0ce223_98817960.mp4';
const CLIP_TYPING_OUT_ALT =
  '/assets/aistudio/Creating_seamless_looping_video_190b0300_ec37231d.mp4';

const GREETING_FADE_IN_SECONDS = 0.35;
const GREETING_FADE_OUT_SECONDS = 0.55;
const IDLE_TO_TYPING_CROSSFADE_SECONDS = 0.3;
const TYPING_BOUNDARY_CROSSFADE_SECONDS = 0.45;

type GreetingPlaybackState = 'idle' | 'starting' | 'playing' | 'fading_out';

// Varied idle sequence: 2x breathing then alt, then 1x breathing then alt
const IDLE_VIDEO_PLAYLIST = [
  CLIP_BREATHING,
  CLIP_BREATHING,
  CLIP_BLINKING_ALT,
  CLIP_BREATHING,
  CLIP_BLINKING_ALT,
] as const;

const STAGE_CLIPS: StageClipsConfig = {
  entrySrc: CLIP_ENTRY_SIT,
  idlePlaylist: IDLE_VIDEO_PLAYLIST,
  typingInSrc: CLIP_TYPING_IN,
  typingLoopSrc: CLIP_TYPING_LOOP,
  typingOutPrimarySrc: CLIP_TYPING_OUT_PRIMARY,
  typingOutAltSrc: CLIP_TYPING_OUT_ALT,
};

export const OfficeVideoStage = forwardRef<
  OfficeVideoStageHandle,
  OfficeVideoStageProps
>(function OfficeVideoStage(
  { autostart, altText, isTyping = false, onPhaseChange },
  ref
) {
  const initialState: StageState = autostart ? 'idle' : 'entry';
  const initialVideoASrc = autostart ? CLIP_BREATHING : CLIP_ENTRY_SIT;

  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);
  const videoGreetingRef = useRef<HTMLVideoElement | null>(null);

  const activeIndexRef = useRef<0 | 1>(0);
  const stageStateRef = useRef<StageState>(initialState);
  const idleStepRef = useRef<number>(0);
  const typingOutCountRef = useRef<number>(0);
  const isTypingRef = useRef<boolean>(isTyping);
  const pendingTransitionRef = useRef<StageTransitionPlan | null>(null);
  const syncStandbyRef = useRef<() => void>(() => {});

  const crossfadingRef = useRef(false);
  const crossfadeDurationRef = useRef(DEFAULT_CROSSFADE_SECONDS);
  const rafRef = useRef<number | null>(null);
  const standbyPreloadedRef = useRef(false);
  const typingClipsWarmedRef = useRef(false);
  const hasPlayedGreetingRef = useRef(false);
  const greetingStateRef = useRef<GreetingPlaybackState>('idle');
  const phaseRef = useRef<VideoPhase>(autostart ? 'ready' : 'entering');
  const onPhaseChangeRef = useRef(onPhaseChange);
  onPhaseChangeRef.current = onPhaseChange;

  const [isVideoReady, setIsVideoReady] = useState(false);
  const [activeDeck, setActiveDeck] = useState<0 | 1>(0);
  const [stageState, setStageState] = useState<StageState>(initialState);
  const [activeClipSrc, setActiveClipSrc] = useState<string>(initialVideoASrc);
  const [loopCount, setLoopCount] = useState(0);
  const [greetingActive, setGreetingActive] = useState(false);

  const setPhase = (nextPhase: VideoPhase) => {
    if (phaseRef.current === nextPhase) {
      return;
    }
    phaseRef.current = nextPhase;
    onPhaseChangeRef.current(nextPhase);
  };

  useEffect(() => {
    isTypingRef.current = isTyping;
    syncStandbyRef.current();
  }, [isTyping]);

  useImperativeHandle(ref, () => ({
    triggerGreetingSpeech: () => {
      const greetingVideo = videoGreetingRef.current;
      if (
        !greetingVideo ||
        hasPlayedGreetingRef.current ||
        stageStateRef.current === 'entry' ||
        phaseRef.current === 'entering' ||
        greetingStateRef.current !== 'idle'
      ) {
        return false;
      }

      hasPlayedGreetingRef.current = true;

      if (greetingVideo.dataset.playlistSrc !== CLIP_GREETING_SPEECH) {
        greetingVideo.dataset.playlistSrc = CLIP_GREETING_SPEECH;
        greetingVideo.src = CLIP_GREETING_SPEECH;
        greetingVideo.load();
      }

      greetingStateRef.current = 'starting';
      setGreetingActive(true);
      setPhase('greeting');

      greetingVideo.style.zIndex = '3';
      greetingVideo.style.opacity = '0';
      greetingVideo.muted = false;
      greetingVideo.volume = 1;

      if (greetingVideo.readyState >= 1) {
        greetingVideo.currentTime = 0;
      }

      const playPromise = greetingVideo.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (greetingStateRef.current === 'idle') {
            return;
          }
          greetingVideo.muted = true;
          const retry = greetingVideo.play();
          if (retry && typeof retry.catch === 'function') {
            retry.catch(() => {
              greetingStateRef.current = 'idle';
              setGreetingActive(false);
              setPhase('ready');
            });
          }
        });
      }

      return true;
    },
  }));

  useEffect(() => {
    if (autostart) {
      phaseRef.current = 'ready';
      onPhaseChangeRef.current('ready');
      return;
    }

    phaseRef.current = 'entering';
    onPhaseChangeRef.current('entering');

    const readyFallbackTimer = window.setTimeout(() => {
      if (phaseRef.current === 'entering') {
        setPhase('ready');
      }
    }, 3200);

    return () => {
      window.clearTimeout(readyFallbackTimer);
    };
  }, [autostart]);

  useEffect(() => {
    const videoA = videoARef.current;
    const videoB = videoBRef.current;
    const videoGreeting = videoGreetingRef.current;
    if (!videoA || !videoB || !videoGreeting) {
      return;
    }

    const decks: [HTMLVideoElement, HTMLVideoElement] = [videoA, videoB];
    let disposed = false;

    const assignDeckSrc = (video: HTMLVideoElement, src: string) => {
      if (video.dataset.playlistSrc === src) {
        return false;
      }
      video.dataset.playlistSrc = src;
      video.src = src;
      video.load();
      return true;
    };

    const startState: StageState = autostart ? 'idle' : 'entry';
    const firstSrc = autostart
      ? resolvePlaylistSrc(IDLE_VIDEO_PLAYLIST, 0)
      : CLIP_ENTRY_SIT;

    const computeNextPlan = (): StageTransitionPlan =>
      resolveNextTypingTransition(
        stageStateRef.current,
        idleStepRef.current,
        greetingStateRef.current === 'idle' ? isTypingRef.current : false,
        typingOutCountRef.current,
        STAGE_CLIPS
      );

    const syncStandby = () => {
      if (
        disposed ||
        !standbyPreloadedRef.current ||
        crossfadingRef.current
      ) {
        return;
      }
      const standby = decks[getStandbyIndex(activeIndexRef.current)];
      const plan = computeNextPlan();
      const changed = assignDeckSrc(standby, plan.src);
      if (!changed && standby.paused && standby.readyState >= 1) {
        standby.currentTime = 0;
      }
    };
    syncStandbyRef.current = syncStandby;

    const warmTypingClips = () => {
      if (typingClipsWarmedRef.current) {
        return;
      }
      typingClipsWarmedRef.current = true;
      for (const src of [
        CLIP_TYPING_IN,
        CLIP_TYPING_LOOP,
        CLIP_TYPING_OUT_PRIMARY,
        CLIP_TYPING_OUT_ALT,
      ]) {
        void fetch(src).catch(() => {
          // Ignore background prefetch errors
        });
      }
    };

    const preloadStandbyIfNeeded = () => {
      if (standbyPreloadedRef.current) {
        return;
      }
      standbyPreloadedRef.current = true;
      const plan = computeNextPlan();
      assignDeckSrc(videoB, plan.src);
      assignDeckSrc(videoGreeting, CLIP_GREETING_SPEECH);
    };

    // Keep initial download focused strictly on Video 1 so it starts immediately without lag
    assignDeckSrc(videoA, firstSrc);
    videoA.muted = true;
    videoB.muted = true;
    videoGreeting.muted = true;
    videoA.volume = 1;
    videoB.volume = 1;
    videoGreeting.volume = 1;

    videoA.style.opacity = '1';
    videoA.style.zIndex = '1';
    videoB.style.opacity = '0';
    videoB.style.zIndex = '2';
    videoGreeting.style.opacity = '0';
    videoGreeting.style.zIndex = '3';

    activeIndexRef.current = 0;
    stageStateRef.current = startState;
    idleStepRef.current = 0;
    typingOutCountRef.current = 0;
    pendingTransitionRef.current = null;
    crossfadingRef.current = false;
    standbyPreloadedRef.current = false;
    greetingStateRef.current = 'idle';
    setStageState(startState);
    setActiveClipSrc(firstSrc);

    const safePlay = (video: HTMLVideoElement) => {
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Autoplay might be deferred until first user gesture
        });
      }
    };

    const finishGreeting = () => {
      if (greetingStateRef.current === 'idle') {
        return;
      }
      videoGreeting.style.opacity = '0';
      videoGreeting.pause();
      videoGreeting.muted = true;
      greetingStateRef.current = 'idle';
      setGreetingActive(false);
      setPhase('ready');
      syncStandby();
    };

    const completeSwap = (fromIndex: 0 | 1, toIndex: 0 | 1) => {
      const outgoing = decks[fromIndex];
      const incoming = decks[toIndex];

      const committedPlan = pendingTransitionRef.current ?? computeNextPlan();
      pendingTransitionRef.current = null;

      stageStateRef.current = committedPlan.nextState;
      idleStepRef.current = committedPlan.nextIdleStep;
      typingOutCountRef.current = committedPlan.nextTypingOutCount;

      incoming.style.opacity = '1';
      outgoing.style.opacity = '0';
      outgoing.style.zIndex = '2';
      incoming.style.zIndex = '1';

      outgoing.muted = true;
      outgoing.pause();

      activeIndexRef.current = toIndex;
      crossfadingRef.current = false;
      setActiveDeck(toIndex);
      setStageState(committedPlan.nextState);
      setActiveClipSrc(committedPlan.src);
      setLoopCount((c) => c + 1);

      if (committedPlan.nextState !== 'entry') {
        warmTypingClips();
        if (greetingStateRef.current === 'idle') {
          setPhase('ready');
        }
      }

      // Immediately prepare the next clip on the outgoing deck based on latest typing state
      const upcomingPlan = computeNextPlan();
      const srcChanged = assignDeckSrc(outgoing, upcomingPlan.src);
      if (!srcChanged && outgoing.readyState >= 1) {
        outgoing.currentTime = 0;
      }
    };

    const startCrossfade = (
      fromIndex: 0 | 1,
      toIndex: 0 | 1,
      plan: StageTransitionPlan,
      effectiveFade: number
    ) => {
      const outgoing = decks[fromIndex];
      const incoming = decks[toIndex];

      pendingTransitionRef.current = plan;
      crossfadeDurationRef.current = effectiveFade;
      crossfadingRef.current = true;

      outgoing.style.zIndex = '1';
      outgoing.style.opacity = '1';
      incoming.style.zIndex = '2';
      incoming.style.opacity = '0';
      incoming.muted = true;

      if (incoming.readyState >= 1 && Math.abs(incoming.currentTime) > 0.04) {
        incoming.currentTime = 0;
      }
      safePlay(incoming);
    };

    const tick = () => {
      if (disposed) {
        return;
      }

      const activeIdx = activeIndexRef.current;
      const standbyIdx = getStandbyIndex(activeIdx);
      const active = decks[activeIdx];
      const standby = decks[standbyIdx];

      if (!crossfadingRef.current) {
        const plan = computeNextPlan();
        if (standbyPreloadedRef.current && standby.dataset.playlistSrc !== plan.src) {
          assignDeckSrc(standby, plan.src);
        }

        const shouldStartTypingImmediately =
          stageStateRef.current === 'idle' &&
          plan.nextState === 'typing_in' &&
          greetingStateRef.current === 'idle';

        const isTypingBoundary =
          stageStateRef.current !== 'idle' || plan.nextState !== 'idle';
        const requestedFade = shouldStartTypingImmediately
          ? IDLE_TO_TYPING_CROSSFADE_SECONDS
          : isTypingBoundary
            ? TYPING_BOUNDARY_CROSSFADE_SECONDS
            : DEFAULT_CROSSFADE_SECONDS;

        const duration = active.duration;
        const { effectiveFade, triggerTime } = computeLoopTiming(
          duration,
          requestedFade
        );

        const readyToTransition = shouldStartTypingImmediately
          ? standby.dataset.playlistSrc === plan.src && standby.readyState >= 2
          : Number.isFinite(duration) &&
            duration > 0 &&
            active.currentTime >= triggerTime &&
            standby.dataset.playlistSrc === plan.src &&
            standby.readyState >= 2;

        if (readyToTransition) {
          startCrossfade(activeIdx, standbyIdx, plan, effectiveFade);
        }
      } else {
        const alpha = computeCrossfadeAlpha(
          standby.currentTime,
          crossfadeDurationRef.current
        );
        standby.style.opacity = alpha.toFixed(4);

        if (
          standby.currentTime >= crossfadeDurationRef.current ||
          alpha >= 0.999
        ) {
          completeSwap(activeIdx, standbyIdx);
        }
      }

      // Smooth overlay crossfade for on-tap greeting speech clip
      const gState = greetingStateRef.current;
      if (gState !== 'idle') {
        const gDuration =
          Number.isFinite(videoGreeting.duration) && videoGreeting.duration > 0
            ? videoGreeting.duration
            : 3.02;

        if (gState === 'starting') {
          if (!videoGreeting.paused && videoGreeting.readyState >= 2) {
            greetingStateRef.current = 'playing';
            setIsVideoReady(true);
            const alpha = computeCrossfadeAlpha(
              videoGreeting.currentTime,
              GREETING_FADE_IN_SECONDS
            );
            videoGreeting.style.opacity = alpha.toFixed(4);
          }
        } else if (gState === 'playing') {
          const fadeOutStart = Math.max(
            GREETING_FADE_IN_SECONDS,
            gDuration - GREETING_FADE_OUT_SECONDS
          );
          if (videoGreeting.ended) {
            finishGreeting();
          } else if (videoGreeting.currentTime >= fadeOutStart) {
            if (active.paused) {
              safePlay(active);
            }
            greetingStateRef.current = 'fading_out';
            const remaining = Math.max(0, gDuration - videoGreeting.currentTime);
            const alpha = computeCrossfadeAlpha(
              remaining,
              GREETING_FADE_OUT_SECONDS
            );
            videoGreeting.style.opacity = alpha.toFixed(4);
          } else {
            const alpha = computeCrossfadeAlpha(
              videoGreeting.currentTime,
              GREETING_FADE_IN_SECONDS
            );
            videoGreeting.style.opacity = alpha.toFixed(4);
          }
        } else if (gState === 'fading_out') {
          const remaining = Math.max(0, gDuration - videoGreeting.currentTime);
          if (videoGreeting.ended || remaining <= 0.03) {
            finishGreeting();
          } else {
            const alpha = computeCrossfadeAlpha(
              remaining,
              GREETING_FADE_OUT_SECONDS
            );
            videoGreeting.style.opacity = alpha.toFixed(4);
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    const handleDeckCanPlay = (index: 0 | 1) => {
      if (disposed) {
        return;
      }
      if (index === activeIndexRef.current && decks[index].paused) {
        safePlay(decks[index]);
      }
    };

    const handleDeckPlaying = (index: 0 | 1) => {
      if (disposed) {
        return;
      }
      if (index === activeIndexRef.current) {
        setIsVideoReady(true);
        preloadStandbyIfNeeded();
      }
    };

    const handleDeckEnded = (index: 0 | 1) => {
      if (disposed || index !== activeIndexRef.current) {
        return;
      }
      preloadStandbyIfNeeded();
      const standbyIdx = getStandbyIndex(index);
      const standby = decks[standbyIdx];
      if (!crossfadingRef.current) {
        const plan = computeNextPlan();
        pendingTransitionRef.current = plan;
        assignDeckSrc(standby, plan.src);
        standby.muted = true;
        if (standby.readyState >= 1) {
          standby.currentTime = 0;
        }
        safePlay(standby);
        completeSwap(index, standbyIdx);
      }
    };

    const handleGreetingEnded = () => {
      if (disposed) {
        return;
      }
      finishGreeting();
    };

    const handleVisibilityChange = () => {
      if (disposed || document.visibilityState !== 'visible') {
        return;
      }
      const activeIdx = activeIndexRef.current;
      const active = decks[activeIdx];
      if (active.ended) {
        handleDeckEnded(activeIdx);
      } else if (active.paused) {
        safePlay(active);
      }

      if (greetingStateRef.current !== 'idle' && videoGreeting.ended) {
        finishGreeting();
      }
    };

    const handleUserGestureUnlock = () => {
      const active = decks[activeIndexRef.current];
      if (active.paused) {
        safePlay(active);
      }
    };

    const onCanPlayA = () => handleDeckCanPlay(0);
    const onCanPlayB = () => handleDeckCanPlay(1);
    const onPlayingA = () => handleDeckPlaying(0);
    const onPlayingB = () => handleDeckPlaying(1);
    const onEndedA = () => handleDeckEnded(0);
    const onEndedB = () => handleDeckEnded(1);

    videoA.addEventListener('canplay', onCanPlayA);
    videoB.addEventListener('canplay', onCanPlayB);
    videoA.addEventListener('playing', onPlayingA);
    videoB.addEventListener('playing', onPlayingB);
    videoA.addEventListener('ended', onEndedA);
    videoB.addEventListener('ended', onEndedB);
    videoGreeting.addEventListener('ended', handleGreetingEnded);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pointerdown', handleUserGestureUnlock, { passive: true });
    window.addEventListener('keydown', handleUserGestureUnlock, { passive: true });

    safePlay(videoA);
    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      syncStandbyRef.current = () => {};
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      videoA.removeEventListener('canplay', onCanPlayA);
      videoB.removeEventListener('canplay', onCanPlayB);
      videoA.removeEventListener('playing', onPlayingA);
      videoB.removeEventListener('playing', onPlayingB);
      videoA.removeEventListener('ended', onEndedA);
      videoB.removeEventListener('ended', onEndedB);
      videoGreeting.removeEventListener('ended', handleGreetingEnded);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointerdown', handleUserGestureUnlock);
      window.removeEventListener('keydown', handleUserGestureUnlock);
      videoA.pause();
      videoB.pause();
      videoGreeting.pause();
    };
  }, [autostart]);

  const activeSrc = greetingActive ? CLIP_GREETING_SPEECH : activeClipSrc;

  return (
    <div
      data-testid="office-video-stage"
      data-video-ready={isVideoReady ? 'true' : 'false'}
      data-active-deck={activeDeck}
      data-stage-state={stageState}
      data-typing={isTyping ? 'true' : 'false'}
      data-greeting-active={greetingActive ? 'true' : 'false'}
      data-active-src={activeSrc}
      data-loop-count={loopCount}
      className="fixed inset-0 z-0 overflow-hidden bg-[#0A0F1A]"
    >
      <img
        src={OFFICE_PHOTO_SRC}
        alt={altText}
        referrerPolicy="no-referrer"
        draggable={false}
        className="h-full w-full object-cover object-[48.5%_24%] sm:object-[50%_26%]"
      />

      <div
        className={`pointer-events-none absolute inset-0 ${
          isVideoReady ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <video
          ref={videoARef}
          src={initialVideoASrc}
          data-playlist-src={initialVideoASrc}
          playsInline
          preload="auto"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[48.5%_24%] sm:object-[50%_26%]"
        />
        <video
          ref={videoBRef}
          playsInline
          preload="auto"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[48.5%_24%] sm:object-[50%_26%]"
        />
        <video
          ref={videoGreetingRef}
          playsInline
          preload="auto"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[48.5%_24%] sm:object-[50%_26%]"
        />
      </div>

      {/* Subtle architectural edge vignette & warm studio floor glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            'radial-gradient(115% 95% at 50% 42%, transparent 46%, rgba(10, 15, 26, 0.56) 100%), radial-gradient(52% 36% at 50% 94%, rgba(245, 158, 11, 0.14) 0%, rgba(56, 189, 248, 0.05) 46%, transparent 76%)',
        }}
      />

      {/* Top whisper-quiet vignette for ILIOS emblem & language switcher contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-20 sm:h-24 bg-gradient-to-b from-[#0A0F1A]/75 via-[#0A0F1A]/25 to-transparent"
      />

      {/* Measured lower frosted-glass scrim keeping chat crisp below Ilia's face */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[48%] sm:h-[44%] bg-gradient-to-t from-[#0A0F1A]/94 via-[#0A0F1A]/56 to-transparent"
      />
    </div>
  );
});
