'use client';

import { useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { HERO_POSTER_SRC, HERO_VIDEO_CLASS_NAME, HERO_VIDEO_FRAME_CLASS_NAME } from './heroVideoFrame';

const FORWARD_VIDEO_SRC = '/hero-background.mp4';
const REVERSE_VIDEO_SRC = '/hero-background-reverse.mp4';
const IDLE_VIDEO_SRC = '/hero-idle.mp4';
const EDGE_EPSILON = 0.04;
const CROSSFADE_MS = 260;
/** Swap forward/reverse anyway if the incoming video reports no painted frame in this time. */
const SWAP_FALLBACK_MS = 150;
const HERO_ORBIT_EXTRA_VIEWPORTS = 0.35;
/**
 * The scroll story stops here and holds this frame: the crest is still whole and lit. The clip goes on
 * to shatter the crest and ends on near-black ripples, which left the page dark below the hero.
 */
const STORY_END_SECONDS = 3.5;

type ScrollDirection = 'down' | 'up';
type VideoLayer = 'forward' | 'reverse';
type PlaybackPhase = 'idle-start' | 'playing-forward' | 'idle-end' | 'playing-reverse';

const SCROLL_TRIGGER_KEYS = new Map<string, ScrollDirection>([
  [' ', 'down'],
  ['ArrowDown', 'down'],
  ['PageDown', 'down'],
  ['End', 'down'],
  ['Spacebar', 'down'],
  ['ArrowUp', 'up'],
  ['PageUp', 'up'],
  ['Home', 'up'],
]);

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function seekVideo(video: HTMLVideoElement, time: number) {
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const maxTime = duration > EDGE_EPSILON ? Math.max(0, duration - EDGE_EPSILON) : 0;
  const nextTime = clamp(time, 0, maxTime);

  if (Math.abs(video.currentTime - nextTime) < 0.01) return;

  const seekableVideo = video as HTMLVideoElement & { fastSeek?: (time: number) => void };
  if (typeof seekableVideo.fastSeek === 'function') {
    try {
      seekableVideo.fastSeek(nextTime);
      return;
    } catch {
      // Fall back to assigning currentTime directly.
    }
  }

  video.currentTime = nextTime;
}

function getPlayableDuration(forward: HTMLVideoElement, reverse: HTMLVideoElement) {
  const forwardDuration = Number.isFinite(forward.duration) ? forward.duration : 0;
  const reverseDuration = Number.isFinite(reverse.duration) ? reverse.duration : 0;
  const duration = Math.min(forwardDuration || 0, reverseDuration || 0);

  return duration > EDGE_EPSILON ? duration : 0;
}

/** Last story frame: the hold point, or the clip's end if the clip is shorter. */
function getStoryEnd(duration: number) {
  return Math.min(duration, STORY_END_SECONDS);
}

function getHomeMetrics(homeEl: HTMLElement) {
  return {
    height: Math.max(homeEl.offsetHeight, window.innerHeight, 1),
    top: homeEl.offsetTop,
  };
}

function getLayerTime(layer: VideoLayer, storyTime: number, duration: number) {
  if (layer === 'forward') {
    return clamp(storyTime, 0, Math.max(0, duration - EDGE_EPSILON));
  }

  return clamp(duration - storyTime, 0, Math.max(0, duration - EDGE_EPSILON));
}

export default function HomeHeroVideoBackground() {
  const reduceMotion = useReducedMotion() ?? false;
  const idleRef = useRef<HTMLVideoElement>(null);
  const forwardRef = useRef<HTMLVideoElement>(null);
  const reverseRef = useRef<HTMLVideoElement>(null);
  const activeLayerRef = useRef<VideoLayer>('forward');
  const visibleLayerRef = useRef<VideoLayer>('forward');
  const playbackPhaseRef = useRef<PlaybackPhase>('idle-start');
  const lastIntentRef = useRef<ScrollDirection | null>(null);
  const lastScrollYRef = useRef(0);
  const lastTouchYRef = useRef<number | null>(null);
  const pauseHiddenLayerTimerRef = useRef<number | null>(null);
  /** Identifies the latest pending forward/reverse swap; older swaps see a stale token and do nothing. */
  const swapTokenRef = useRef(0);
  const [isAtTop, setIsAtTop] = useState(true);
  const [idleGateReady, setIdleGateReady] = useState(true);
  const [idleReady, setIdleReady] = useState(false);
  const [idleError, setIdleError] = useState(false);
  const [visibleLayer, setVisibleLayer] = useState<VideoLayer>('forward');
  const [forwardReady, setForwardReady] = useState(false);
  const [reverseReady, setReverseReady] = useState(false);
  const [forwardError, setForwardError] = useState(false);
  const [reverseError, setReverseError] = useState(false);

  useEffect(() => {
    visibleLayerRef.current = visibleLayer;
  }, [visibleLayer]);

  useEffect(() => {
    const idle = idleRef.current;
    const forward = forwardRef.current;
    const reverse = reverseRef.current;
    if (!idle || !forward || !reverse) return;

    const clearPauseTimer = () => {
      if (pauseHiddenLayerTimerRef.current != null) {
        window.clearTimeout(pauseHiddenLayerTimerRef.current);
        pauseHiddenLayerTimerRef.current = null;
      }
    };

    const pauseBoth = () => {
      forward.pause();
      reverse.pause();
    };

    const getStoryTime = () => {
      const duration = getPlayableDuration(forward, reverse);
      if (duration <= 0) return 0;
      const end = getStoryEnd(duration);

      if (activeLayerRef.current === 'reverse') {
        return clamp(duration - reverse.currentTime, 0, end);
      }

      return clamp(forward.currentTime, 0, end);
    };

    // While playing forward, stop exactly at the story's hold frame.
    let holdWatch = 0;
    const stopHoldWatch = () => {
      if (holdWatch) cancelAnimationFrame(holdWatch);
      holdWatch = 0;
    };

    const syncBothLayers = (storyTime: number) => {
      const duration = getPlayableDuration(forward, reverse);
      if (duration <= 0) return;

      seekVideo(forward, getLayerTime('forward', storyTime, duration));
      seekVideo(reverse, getLayerTime('reverse', storyTime, duration));
    };

    const setVisible = (layer: VideoLayer) => {
      const previouslyVisible = visibleLayerRef.current;
      if (previouslyVisible === layer) return;

      clearPauseTimer();
      visibleLayerRef.current = layer;
      setVisibleLayer(layer);

      pauseHiddenLayerTimerRef.current = window.setTimeout(() => {
        const hiddenVideo = layer === 'forward' ? reverse : forward;
        hiddenVideo.pause();
        pauseHiddenLayerTimerRef.current = null;
      }, CROSSFADE_MS);
    };

    /** Forward and reverse show the same story frame at the hand-off, so cut between them instead of fading. */
    const swapInstantly = (layer: VideoLayer) => {
      forward.style.transitionDuration = '0ms';
      reverse.style.transitionDuration = '0ms';
      setVisible(layer);
      // Restore the class's fade (still used for idle <-> forward) once the opacity change has been applied.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          forward.style.transitionDuration = '';
          reverse.style.transitionDuration = '';
        }),
      );
    };

    /** Shows `layer` as soon as it has painted a frame, so the old frame never freezes while the new one fades in. */
    const swapWhenPainted = (layer: VideoLayer) => {
      if (visibleLayerRef.current === layer) return;

      const incoming = layer === 'forward' ? forward : reverse;
      swapTokenRef.current += 1;
      const token = swapTokenRef.current;
      let done = false;
      const run = () => {
        if (done || token !== swapTokenRef.current) return;
        done = true;
        swapInstantly(layer);
      };

      if ('requestVideoFrameCallback' in incoming) {
        incoming.requestVideoFrameCallback(run);
      }
      window.setTimeout(run, SWAP_FALLBACK_MS);
    };

    const resetToStart = () => {
      stopHoldWatch();
      swapTokenRef.current += 1;
      clearPauseTimer();
      pauseBoth();
      syncBothLayers(0);
      activeLayerRef.current = 'forward';
      visibleLayerRef.current = 'forward';
      setVisibleLayer('forward');
      playbackPhaseRef.current = 'idle-start';
    };

    const settleAtEnd = () => {
      const duration = getPlayableDuration(forward, reverse);
      if (duration <= 0) return;

      stopHoldWatch();
      swapTokenRef.current += 1;
      clearPauseTimer();
      pauseBoth();
      syncBothLayers(getStoryEnd(duration));
      activeLayerRef.current = 'forward';
      visibleLayerRef.current = 'forward';
      setVisibleLayer('forward');
      playbackPhaseRef.current = 'idle-end';
    };

    const playLayer = async (layer: VideoLayer) => {
      const target = layer === 'forward' ? forward : reverse;

      try {
        await target.play();
      } catch {
        playbackPhaseRef.current = getStoryTime() <= EDGE_EPSILON ? 'idle-start' : 'idle-end';
      }
    };

    const activateLayer = (layer: VideoLayer) => {
      const duration = getPlayableDuration(forward, reverse);
      if (duration <= 0) return;

      const storyTime = getStoryTime();
      if (layer === 'forward' && storyTime >= getStoryEnd(duration) - EDGE_EPSILON) {
        settleAtEnd();
        return;
      }

      if (layer === 'reverse' && storyTime <= EDGE_EPSILON) {
        resetToStart();
        return;
      }

      clearPauseTimer();
      pauseBoth();
      syncBothLayers(storyTime);
      activeLayerRef.current = layer;
      playbackPhaseRef.current = layer === 'forward' ? 'playing-forward' : 'playing-reverse';
      swapWhenPainted(layer);
      void playLayer(layer);

      stopHoldWatch();
      if (layer === 'forward') {
        const end = getStoryEnd(duration);
        const watch = () => {
          if (activeLayerRef.current !== 'forward' || playbackPhaseRef.current !== 'playing-forward') {
            holdWatch = 0;
            return;
          }
          if (forward.currentTime >= end - EDGE_EPSILON) {
            settleAtEnd();
            return;
          }
          holdWatch = requestAnimationFrame(watch);
        };
        holdWatch = requestAnimationFrame(watch);
      }
    };

    const updateScrollDrivenPlayback = () => {
      const homeEl = document.getElementById('home');
      if (!homeEl) return;

      const scrollY = window.scrollY;
      const { height, top } = getHomeMetrics(homeEl);
      const orbitBottom = top + height + (window.innerHeight * HERO_ORBIT_EXTRA_VIEWPORTS);
      const isInHeroOrbit = scrollY >= top - 2 && scrollY <= orbitBottom;
      const atTop = scrollY <= top + 2;
      setIsAtTop(atTop);
      if (!atTop) {
        setIdleGateReady(false);
      } else if (!idleGateReady && playbackPhaseRef.current === 'idle-start') {
        setIdleGateReady(true);
      }

      if (!isInHeroOrbit) {
        lastScrollYRef.current = scrollY;
        return;
      }

      const storyTime = getStoryTime();
      if (lastIntentRef.current === 'up' && reverseReady && !reverseError && storyTime > EDGE_EPSILON) {
        activateLayer('reverse');
      } else if (lastIntentRef.current === 'down' && scrollY > top + 2) {
        activateLayer('forward');
      }

      lastScrollYRef.current = scrollY;
    };

    const handleMetadata = () => {
      if (getPlayableDuration(forward, reverse) <= 0) return;

      if (playbackPhaseRef.current === 'idle-start') {
        syncBothLayers(0);
        return;
      }

      if (playbackPhaseRef.current === 'idle-end') {
        syncBothLayers(getStoryEnd(getPlayableDuration(forward, reverse)));
      }
    };

    const handleWheel = (event: WheelEvent) => {
      const dominantDelta = Math.abs(event.deltaY) >= Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX;

      if (Math.abs(dominantDelta) < 1) return;
      lastIntentRef.current = dominantDelta > 0 ? 'down' : 'up';
    };

    const handleTouchStart = (event: TouchEvent) => {
      lastTouchYRef.current = event.touches[0]?.clientY ?? null;
    };

    const handleTouchMove = (event: TouchEvent) => {
      const nextY = event.touches[0]?.clientY;
      const prevY = lastTouchYRef.current;
      if (nextY == null || prevY == null) return;

      const delta = prevY - nextY;
      lastTouchYRef.current = nextY;
      if (Math.abs(delta) < 2) return;

      lastIntentRef.current = delta > 0 ? 'down' : 'up';
    };

    const handleTouchEnd = () => {
      lastTouchYRef.current = null;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const direction = SCROLL_TRIGGER_KEYS.get(event.key);
      if (!direction) return;
      lastIntentRef.current = direction;
    };

    const handleScroll = () => {
      const nextScrollY = window.scrollY;
      if (nextScrollY > lastScrollYRef.current + 1) {
        lastIntentRef.current = 'down';
      } else if (nextScrollY < lastScrollYRef.current - 1) {
        lastIntentRef.current = 'up';
      }

      updateScrollDrivenPlayback();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        pauseBoth();
        clearPauseTimer();
        return;
      }

      if (
        playbackPhaseRef.current === 'playing-forward' ||
        playbackPhaseRef.current === 'playing-reverse'
      ) {
        void playLayer(activeLayerRef.current);
      }
    };

    const handleForwardEnded = () => {
      settleAtEnd();
    };

    const handleReverseEnded = () => {
      resetToStart();
      setIdleGateReady(true);
    };

    idle.defaultMuted = true;
    idle.muted = true;
    idle.playsInline = true;
    idle.loop = true;
    forward.defaultMuted = true;
    forward.muted = true;
    forward.playsInline = true;
    reverse.defaultMuted = true;
    reverse.muted = true;
    reverse.playsInline = true;

    if (idle.readyState === HTMLMediaElement.HAVE_NOTHING) {
      idle.load();
    }

    if (forward.readyState === HTMLMediaElement.HAVE_NOTHING) {
      forward.load();
    }

    if (reverse.readyState === HTMLMediaElement.HAVE_NOTHING) {
      reverse.load();
    }

    lastScrollYRef.current = window.scrollY;

    if (reduceMotion) {
      resetToStart();
      return () => {
        clearPauseTimer();
        pauseBoth();
      };
    }

    forward.addEventListener('loadedmetadata', handleMetadata);
    reverse.addEventListener('loadedmetadata', handleMetadata);
    forward.addEventListener('ended', handleForwardEnded);
    reverse.addEventListener('ended', handleReverseEnded);
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    handleMetadata();
    updateScrollDrivenPlayback();

    return () => {
      stopHoldWatch();
      forward.removeEventListener('loadedmetadata', handleMetadata);
      reverse.removeEventListener('loadedmetadata', handleMetadata);
      forward.removeEventListener('ended', handleForwardEnded);
      reverse.removeEventListener('ended', handleReverseEnded);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      swapTokenRef.current += 1;
      clearPauseTimer();
      pauseBoth();
    };
  }, [idleGateReady, reduceMotion, reverseError, reverseReady]);


  useEffect(() => {
    const idle = idleRef.current;
    if (!idle || reduceMotion) return;

    if (isAtTop && idleGateReady && idleReady && !idleError) {
      idle.play().catch(() => {});
      return;
    }

    idle.pause();
  }, [idleError, idleGateReady, idleReady, isAtTop, reduceMotion]);


  const showForward = !reduceMotion && forwardReady && !forwardError;
  const showReverse = !reduceMotion && reverseReady && !reverseError;
  const showIdle = !reduceMotion && idleReady && !idleError && isAtTop && idleGateReady;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 w-full overflow-hidden"
      aria-hidden
    >
      <div className="absolute inset-0 bg-black" />
      {/* Poster only until the idle video can play; after that the layers behave exactly as before. */}
      {!idleReady ? (
        // eslint-disable-next-line @next/next/no-img-element -- static public file, must match the video framing
        <img src={HERO_POSTER_SRC} alt="" className={HERO_VIDEO_CLASS_NAME} fetchPriority="high" />
      ) : null}

      <video
        ref={idleRef}
        muted
        playsInline
        poster={HERO_POSTER_SRC}
        preload="auto"
        loop
        disablePictureInPicture
        disableRemotePlayback
        tabIndex={-1}
        className={HERO_VIDEO_CLASS_NAME}
        style={{ opacity: showIdle ? 1 : 0 }}
        onLoadStart={() => {
          setIdleError(false);
          setIdleReady(false);
        }}
        onLoadedData={() => {
          setIdleError(false);
          setIdleReady(true);
        }}
        onCanPlay={() => {
          setIdleError(false);
          setIdleReady(true);
        }}
        onError={() => {
          setIdleError(true);
          setIdleReady(false);
        }}
      >
        <source src={IDLE_VIDEO_SRC} type="video/mp4" />
      </video>

      <video
        ref={forwardRef}
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        tabIndex={-1}
        className={HERO_VIDEO_CLASS_NAME}
        style={{ opacity: showForward && visibleLayer === 'forward' && !showIdle ? 1 : 0 }}
        onLoadStart={() => {
          setForwardError(false);
          setForwardReady(false);
        }}
        onLoadedData={() => {
          setForwardError(false);
          setForwardReady(true);
        }}
        onCanPlay={() => {
          setForwardError(false);
          setForwardReady(true);
        }}
        onError={() => {
          setForwardError(true);
          setForwardReady(false);
        }}
      >
        <source src={FORWARD_VIDEO_SRC} type="video/mp4" />
      </video>

      <video
        ref={reverseRef}
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        disableRemotePlayback
        tabIndex={-1}
        className={HERO_VIDEO_CLASS_NAME}
        style={{ opacity: showReverse && visibleLayer === 'reverse' && !showIdle ? 1 : 0 }}
        onLoadStart={() => {
          setReverseError(false);
          setReverseReady(false);
        }}
        onLoadedData={() => {
          setReverseError(false);
          setReverseReady(true);
        }}
        onCanPlay={() => {
          setReverseError(false);
          setReverseReady(true);
        }}
        onError={() => {
          setReverseError(true);
          setReverseReady(false);
        }}
      >
        <source src={REVERSE_VIDEO_SRC} type="video/mp4" />
      </video>

      <div
        className={HERO_VIDEO_FRAME_CLASS_NAME}
        style={{
          background: `
            radial-gradient(circle at center, transparent 48%, rgba(0, 0, 0, 0.14) 62%, rgba(0, 0, 0, 0.46) 78%, rgba(0, 0, 0, 0.94) 100%),
            linear-gradient(90deg, rgba(0, 0, 0, 0.98) 0%, rgba(0, 0, 0, 0.62) 13%, rgba(0, 0, 0, 0.12) 26%, transparent 50%, rgba(0, 0, 0, 0.12) 74%, rgba(0, 0, 0, 0.62) 87%, rgba(0, 0, 0, 0.98) 100%),
            linear-gradient(180deg, rgba(0, 0, 0, 0.98) 0%, rgba(0, 0, 0, 0.42) 14%, rgba(0, 0, 0, 0.08) 28%, transparent 50%, rgba(0, 0, 0, 0.12) 72%, rgba(0, 0, 0, 0.48) 88%, rgba(0, 0, 0, 0.99) 100%)`,
        }}
      />

    </div>
  );
}
