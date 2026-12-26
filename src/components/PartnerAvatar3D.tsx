import { useEffect, useRef, useState } from "react";

export interface PartnerAvatar3DProps {
  partnerId: string;
  partnerName: string;
  fallbackImage?: string;
  getPartnerLevel?: () => number;
  getFrequencyBins?: () => number[];
  getUserLevel?: () => number;
  isLive?: boolean;
  isPaused?: boolean;
  /** Triggers a crisp multi-shape anime talking preview sequence. */
  previewBurstTrigger?: number;
  interactive?: boolean;
  className?: string;
}

type Viseme = "idle" | "o" | "open";

interface AnimeFrameSet {
  idle: string;
  o: string;
  open: string;
  blink: string;
}

const ANIME_FRAMES: Record<string, AnimeFrameSet> = {
  rahul: {
    idle: "/src/assets/images/anime_rahul_1798216492202.jpg",
    o: "/src/assets/images/anime_rahul_o_1798217033992.jpg",
    open: "/src/assets/images/anime_rahul_talk_1798216511230.jpg",
    blink: "/src/assets/images/anime_rahul_blink_1798216529069.jpg",
  },
  ananya: {
    idle: "/src/assets/images/anime_ananya_1798216491213.jpg",
    o: "/src/assets/images/anime_ananya_o_1798217036825.jpg",
    open: "/src/assets/images/anime_ananya_talk_1798216507801.jpg",
    blink: "/src/assets/images/anime_ananya_blink_1798216530091.jpg",
  },
  maya: {
    idle: "/src/assets/images/anime_maya_1798216492666.jpg",
    o: "/src/assets/images/anime_maya_o_1798217037337.jpg",
    open: "/src/assets/images/anime_maya_talk_1798216511898.jpg",
    blink: "/src/assets/images/anime_maya_blink_1798216529925.jpg",
  },
  oliver: {
    idle: "/src/assets/images/anime_oliver_1798216492826.jpg",
    o: "/src/assets/images/anime_oliver_o_1798217036531.jpg",
    open: "/src/assets/images/anime_oliver_talk_1798216510679.jpg",
    blink: "/src/assets/images/anime_oliver_blink_1798216528045.jpg",
  },
};

/**
 * Crisp Japanese anime viseme lip-sync stage (idle / O / open / blink).
 * Uses discrete frame switching (no muddy double-mouth crossfade) timed to
 * live audio energy and spectral bands, on a YPT neon-orange reactive stage.
 */
export function PartnerAvatar3D({
  partnerId,
  partnerName,
  fallbackImage,
  getPartnerLevel,
  getFrequencyBins,
  getUserLevel,
  isLive = false,
  isPaused = false,
  previewBurstTrigger = 0,
  interactive = true,
  className = "",
}: PartnerAvatar3DProps) {
  const frames = ANIME_FRAMES[partnerId] ?? ANIME_FRAMES.rahul;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);
  const oImgRef = useRef<HTMLImageElement | null>(null);
  const openImgRef = useRef<HTMLImageElement | null>(null);
  const blinkImgRef = useRef<HTMLImageElement | null>(null);

  const [imgError, setImgError] = useState(false);

  const getPartnerLevelRef = useRef(getPartnerLevel);
  const getFrequencyBinsRef = useRef(getFrequencyBins);
  const getUserLevelRef = useRef(getUserLevel);
  const isLiveRef = useRef(isLive);
  const isPausedRef = useRef(isPaused);
  const interactiveRef = useRef(interactive);
  const previewEndTimeRef = useRef(0);

  useEffect(() => {
    getPartnerLevelRef.current = getPartnerLevel;
  }, [getPartnerLevel]);
  useEffect(() => {
    getFrequencyBinsRef.current = getFrequencyBins;
  }, [getFrequencyBins]);
  useEffect(() => {
    getUserLevelRef.current = getUserLevel;
  }, [getUserLevel]);
  useEffect(() => {
    isLiveRef.current = isLive;
  }, [isLive]);
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);
  useEffect(() => {
    interactiveRef.current = interactive;
  }, [interactive]);

  useEffect(() => {
    setImgError(false);
  }, [partnerId]);

  useEffect(() => {
    if (previewBurstTrigger > 0) {
      previewEndTimeRef.current = performance.now() + 3000;
    }
  }, [previewBurstTrigger]);

  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    let currentViseme: Viseme = "idle";
    let visemeHold = 0;
    let smoothEnergy = 0;
    let smoothUser = 0;
    let smoothTiltX = 0;
    let smoothTiltY = 0;

    // Realistic randomized anime blinking
    let blinkTimer = 2.0 + Math.random() * 1.9;
    let blinkRemaining = 0;

    // Preview syllable pattern cycling crisply through idle -> o -> open -> o -> idle
    const PREVIEW_SEQ: Array<{ v: Viseme; dur: number }> = [
      { v: "open", dur: 0.14 },
      { v: "o", dur: 0.11 },
      { v: "idle", dur: 0.08 },
      { v: "o", dur: 0.12 },
      { v: "open", dur: 0.16 },
      { v: "o", dur: 0.1 },
      { v: "open", dur: 0.13 },
      { v: "idle", dur: 0.16 },
      { v: "o", dur: 0.11 },
      { v: "open", dur: 0.15 },
      { v: "idle", dur: 0.09 },
    ];
    let previewCursor = 0;
    let previewStepTimer = 0;

    const pointer = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      if (!interactiveRef.current) return;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      pointer.x = Math.max(-1, Math.min(1, nx));
      pointer.y = Math.max(-1, Math.min(1, ny));
    };

    const handlePointerLeave = () => {
      pointer.x = 0;
      pointer.y = 0;
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    const el = containerRef.current;
    el?.addEventListener("pointerleave", handlePointerLeave);

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;
      elapsed += dt;

      const paused = isPausedRef.current;
      const rawLevel = !paused ? (getPartnerLevelRef.current?.() ?? 0) : 0;
      const bins = !paused ? getFrequencyBinsRef.current?.() : undefined;
      const rawUser = !paused ? (getUserLevelRef.current?.() ?? 0) : 0;

      // Compute speech energy + low vs mid/high spectral balance for real vowel shape selection
      let lowBand = 0;
      let midBand = 0;
      let highBand = 0;
      let energy = rawLevel;

      if (bins && bins.length >= 16) {
        lowBand = (bins[1] + bins[2] + bins[3] + bins[4]) / 4;
        midBand = (bins[5] + bins[6] + bins[7] + bins[8] + bins[9] + bins[10]) / 6;
        highBand = (bins[11] + bins[12] + bins[13] + bins[14] + bins[15]) / 5;
        energy = Math.max(rawLevel, lowBand * 0.42 + midBand * 0.44 + highBand * 0.14);
      }

      const inPreview = !paused && now < previewEndTimeRef.current && energy < 0.035;

      // Pick discrete viseme shape using authentic anime cadence ("on twos/threes")
      let desiredViseme: Viseme = "idle";

      if (inPreview) {
        previewStepTimer -= dt;
        if (previewStepTimer <= 0) {
          previewCursor = (previewCursor + 1) % PREVIEW_SEQ.length;
          previewStepTimer = PREVIEW_SEQ[previewCursor].dur;
        }
        desiredViseme = PREVIEW_SEQ[previewCursor].v;
        energy = desiredViseme === "open" ? 0.42 : desiredViseme === "o" ? 0.22 : 0.02;
      } else if (!paused) {
        if (energy < 0.035) {
          desiredViseme = "idle";
        } else {
          // Vowel heuristic: rounded/low-dominant or softer syllables -> "o", bright/loud vowels -> "open"
          const isRounded = lowBand > midBand * 1.18 && highBand < 0.14;
          if (energy >= 0.125 && !isRounded) {
            desiredViseme = "open";
          } else {
            desiredViseme = "o";
          }
        }
      }

      visemeHold = Math.max(0, visemeHold - dt);
      if (desiredViseme !== currentViseme && (visemeHold <= 0 || inPreview)) {
        // Closing to idle snaps slightly faster; switching between vowels holds ~75ms so it reads cleanly
        currentViseme = desiredViseme;
        visemeHold = desiredViseme === "idle" ? 0.055 : 0.075;
      }

      const targetSmoothE = currentViseme === "open" ? Math.max(0.55, energy * 2) : currentViseme === "o" ? 0.35 : 0;
      smoothEnergy += (targetSmoothE - smoothEnergy) * Math.min(1, dt * 14);

      const targetUser = rawUser > 0.05 && currentViseme === "idle" ? Math.min(1, rawUser * 3.0) : 0;
      smoothUser += (targetUser - smoothUser) * Math.min(1, dt * 6);

      // Organic blinking (never blocks wide-open exclamation mid-syllable)
      if (blinkRemaining > 0) {
        blinkRemaining -= dt;
      } else {
        blinkTimer -= dt;
        if (blinkTimer <= 0) {
          blinkRemaining = 0.135;
          blinkTimer = Math.random() < 0.16 ? 0.26 : 2.5 + Math.random() * 3.0;
        }
      }
      const isBlinking = blinkRemaining > 0 && currentViseme !== "open";

      // Instant crisp cel-frame switching (ZERO muddy semi-transparent double-mouth!)
      if (blinkImgRef.current) {
        blinkImgRef.current.style.opacity = isBlinking ? "1" : "0";
      }
      if (oImgRef.current) {
        oImgRef.current.style.opacity = !isBlinking && currentViseme === "o" ? "1" : "0";
      }
      if (openImgRef.current) {
        openImgRef.current.style.opacity = !isBlinking && currentViseme === "open" ? "1" : "0";
      }

      // Subtle living motion: breathing, gentle speaking nod, attentive listening lean, cursor tilt
      const breathY = Math.sin(elapsed * 1.65) * 3.5;
      const speakBob =
        currentViseme === "open" ? -1.8 : currentViseme === "o" ? -0.8 : 0;
      const listenNod = smoothUser * Math.sin(elapsed * 3.8) * 3.0;
      const scale = 1.032 + Math.sin(elapsed * 1.65) * 0.004 + smoothEnergy * 0.007;

      smoothTiltX += (pointer.y * -2.2 - smoothTiltX) * Math.min(1, dt * 5);
      smoothTiltY += (pointer.x * 2.8 - smoothTiltY) * Math.min(1, dt * 5);

      if (stageRef.current) {
        stageRef.current.style.transform = `perspective(1200px) translate3d(0, ${(breathY + speakBob + listenNod).toFixed(2)}px, 0) rotateX(${smoothTiltX.toFixed(2)}deg) rotateY(${smoothTiltY.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
      }

      // YPT neon-orange reactive edge glow
      if (glowRef.current) {
        const glowAmt = isLiveRef.current
          ? Math.min(0.75, 0.16 + smoothEnergy * 0.45 + smoothUser * 0.25)
          : Math.min(0.55, 0.1 + smoothEnergy * 0.38);
        glowRef.current.style.opacity = glowAmt.toFixed(3);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      el?.removeEventListener("pointerleave", handlePointerLeave);
    };
  }, [partnerId]);

  if (imgError) {
    return (
      <div
        className={`relative overflow-hidden bg-[#141418] flex items-center justify-center ${className}`}
      >
        {fallbackImage ? (
          <img
            src={fallbackImage}
            alt={partnerName}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <span className="font-display text-4xl text-white/90">
            {partnerName[0]}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-label={`Conversation partner: ${partnerName}`}
      className={`relative overflow-hidden bg-[#0B0B0D] select-none ${className}`}
    >
      <div
        ref={stageRef}
        className="relative h-full w-full will-change-transform"
        style={{ transformOrigin: "50% 40%" }}
      >
        {/* Base closed smile (M/B/P & silence) */}
        <img
          src={frames.idle}
          alt={partnerName}
          decoding="sync"
          draggable={false}
          onError={() => setImgError(true)}
          className="absolute inset-0 h-full w-full object-cover object-[50%_22%]"
        />

        {/* Rounded half-open vowel frame (O/U & light syllables) */}
        <img
          ref={oImgRef}
          src={frames.o}
          alt=""
          aria-hidden="true"
          decoding="sync"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover object-[50%_22%] pointer-events-none"
          style={{ opacity: 0 }}
        />

        {/* Wide open vowel frame (A/E & strong peaks) */}
        <img
          ref={openImgRef}
          src={frames.open}
          alt=""
          aria-hidden="true"
          decoding="sync"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover object-[50%_22%] pointer-events-none"
          style={{ opacity: 0 }}
        />

        {/* Blink frame (crisp curved closed eyes) */}
        <img
          ref={blinkImgRef}
          src={frames.blink}
          alt=""
          aria-hidden="true"
          decoding="sync"
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover object-[50%_22%] pointer-events-none"
          style={{ opacity: 0 }}
        />
      </div>

      {/* YPT Neon Orange voice-reactive edge aura */}
      <div
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: 0.14,
          boxShadow:
            "inset 0 0 0 2px rgba(255, 107, 0, 0.72), inset 0 -56px 80px -32px rgba(255, 107, 0, 0.45)",
        }}
      />
    </div>
  );
}
