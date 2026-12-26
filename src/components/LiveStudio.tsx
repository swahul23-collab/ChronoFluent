import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  Square,
} from "lucide-react";
import type {
  CoachMode,
  FeedbackLanguage,
  GrammarWeakSpot,
  Partner,
  PracticeSessionRecord,
  SavedSentenceNote,
  Scenario,
  SpeechFeedback,
  TranscriptEntry,
} from "../types.ts";
import {
  arrayBufferToBase64,
  computeRms,
  float32ToInt16,
  INPUT_SAMPLE_RATE,
  LiveAudioPlayer,
  resampleFloat32,
  stopAnyPlayback,
} from "../lib/audio.ts";
import { formatDuration, type StudioPrefs } from "../lib/storage.ts";
import { AcousticWave } from "./AcousticWave.tsx";
import { CoachPanel } from "./CoachPanel.tsx";
import { PartnerAvatar3D } from "./PartnerAvatar3D.tsx";

type ConnectionState = "idle" | "connecting" | "live" | "refreshing" | "paused" | "reconnecting" | "error";

const MAX_TRANSCRIPT_ITEMS = 300;
const MAX_FEEDBACK_CACHE = 250;
const REPORT_CHUNK_SIZE = 15;
const REPORT_CHUNK_GAP_MS = 1500;
const SPEECH_RMS_THRESHOLD = 0.016;
const SILENCE_FLUSH_MS = 1800;

interface SessionReportItem {
  id: string;
  grammarScore: number;
  correctedSentence: string;
  nativeRewrite: string;
  grammarIssues: SpeechFeedback["grammarIssues"];
  pronunciationTips: Array<{
    word: string;
    ipa: string;
    symbol: string;
    guidance: string;
  }>;
  coachingNote: string;
}

interface LiveStudioProps {
  partner: Partner;
  scenario: Scenario;
  prefs: StudioPrefs;
  weakSpots: GrammarWeakSpot[];
  onUpdatePrefs: (next: StudioPrefs) => void;
  onRecordWeakSpots: (spots: GrammarWeakSpot[]) => void;
  onSaveSentenceNote: (note: SavedSentenceNote) => void;
  onSaveHinglishNote: (id: string, hinglishText: string) => void;
  onSessionComplete: (record: PracticeSessionRecord) => void;
  onBack: () => void;
  autoStart?: boolean;
}

export function LiveStudio({
  partner,
  scenario,
  prefs,
  weakSpots,
  onUpdatePrefs,
  onRecordWeakSpots,
  onSaveSentenceNote,
  onSaveHinglishNote,
  onSessionComplete,
  onBack,
  autoStart = false,
}: LiveStudioProps) {
  const [connState, setConnState] = useState<ConnectionState>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [livePartnerDraft, setLivePartnerDraft] = useState("");
  const [liveUserDraft, setLiveUserDraft] = useState("");
  const [feedbackMap, setFeedbackMap] = useState<Record<string, SpeechFeedback>>({});
  const [activeFeedbackId, setActiveFeedbackId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [reportProgress, setReportProgress] = useState<string | null>(null);
  const [reportSummary, setReportSummary] = useState<string | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [textInput, setTextInput] = useState("");
  const [sidePanelTab, setSidePanelTab] = useState<"chat" | "coach">("chat");
  const [hinglishLines, setHinglishLines] = useState<Record<string, string>>({});
  const [convertingLineId, setConvertingLineId] = useState<string | null>(null);

  // Refs for stable long-running callbacks (no stale closures across 5+ hours)
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<LiveAudioPlayer | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const userLevelRef = useRef(0);
  const mutedRef = useRef(false);
  const pausedRef = useRef(false);
  const shouldStayConnectedRef = useRef(false);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isUserSpeakingRef = useRef(false);
  const autoStartedRef = useRef(false);
  const runningReportRef = useRef(false);
  const mountedRef = useRef(true);

  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const weakSpotsRef = useRef<GrammarWeakSpot[]>(weakSpots);
  const prefsRef = useRef<StudioPrefs>(prefs);
  const userDraftRef = useRef("");
  const partnerDraftRef = useRef("");
  const grammarScoresRef = useRef<number[]>([]);
  const phonemesSeenRef = useRef<Record<string, number>>({});
  const sessionStartMsRef = useRef<number>(0);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  mutedRef.current = muted;
  transcriptRef.current = transcript;
  weakSpotsRef.current = weakSpots;
  prefsRef.current = prefs;

  const activeFeedback = activeFeedbackId ? feedbackMap[activeFeedbackId] ?? null : null;

  // Auto-scroll transcript gently
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript.length, livePartnerDraft]);

  // Keep screen awake during active multi-hour sessions
  const requestWakeLock = async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
      };
      if (nav.wakeLock && !wakeLockRef.current) {
        wakeLockRef.current = await nav.wakeLock.request("screen");
      }
    } catch {
      // wake lock unavailable or declined; continue normally
    }
  };

  const releaseWakeLock = () => {
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  // Recover suspended AudioContexts when returning to the tab during a long session
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible" && shouldStayConnectedRef.current && !pausedRef.current) {
        if (inputCtxRef.current?.state === "suspended") {
          void inputCtxRef.current.resume();
        }
        playerRef.current?.ensureContext();
        void requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Session timer (counts active non-paused time across 5+ hours)
  useEffect(() => {
    if (connState !== "live" && connState !== "refreshing" && connState !== "reconnecting") {
      return;
    }
    const id = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [connState]);

  const appendTranscript = useCallback((entry: TranscriptEntry) => {
    setTranscript((prev) => {
      const next = [...prev, entry];
      return next.length > MAX_TRANSCRIPT_ITEMS ? next.slice(-MAX_TRANSCRIPT_ITEMS) : next;
    });
  }, []);

  const flushUserTurnForAnalysis = useCallback((): TranscriptEntry | null => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    isUserSpeakingRef.current = false;

    const hint = userDraftRef.current.trim();
    if (!hint) return null;

    const entry: TranscriptEntry = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      speaker: "user",
      text: hint,
      timestamp: Date.now(),
    };
    userDraftRef.current = "";
    setLiveUserDraft("");
    appendTranscript(entry);
    transcriptRef.current = [...transcriptRef.current, entry].slice(-MAX_TRANSCRIPT_ITEMS);
    return entry;
  }, [appendTranscript]);

  const runChunkedReport = useCallback(
    async (options?: { onDone?: () => void }) => {
      if (runningReportRef.current) return;
      flushUserTurnForAnalysis();

      const unchecked = transcriptRef.current.filter(
        (t) => t.speaker === "user" && !t.feedbackId && t.text.trim().length >= 3,
      );

      if (unchecked.length === 0) {
        options?.onDone?.();
        return;
      }

      runningReportRef.current = true;
      setAnalyzing(true);
      setAnalyzeError(null);

      // Build lookup of the partner line immediately before each learner sentence
      const partnerBeforeMap = new Map<string, string>();
      let lastPartnerText = "";
      for (const item of transcriptRef.current) {
        if (item.speaker === "partner") {
          lastPartnerText = item.text;
        } else if (lastPartnerText) {
          partnerBeforeMap.set(item.id, lastPartnerText);
        }
      }

      // Split into safe groups of 15 sentences
      const groups: TranscriptEntry[][] = [];
      for (let i = 0; i < unchecked.length; i += REPORT_CHUNK_SIZE) {
        groups.push(unchecked.slice(i, i + REPORT_CHUNK_SIZE));
      }

      let failedCount = 0;
      let lastErrorMessage: string | null = null;
      let firstCreatedId: string | null = null;

      try {
        for (let g = 0; g < groups.length; g++) {
          if (!mountedRef.current) break;
          if (g > 0) {
            await new Promise((resolve) => setTimeout(resolve, REPORT_CHUNK_GAP_MS));
          }
          if (!mountedRef.current) break;

          const group = groups[g];
          const groupIds = new Set(group.map((s) => s.id));

          setReportProgress(
            `Checking group ${g + 1} of ${groups.length} (${group.length} ${
              group.length === 1 ? "sentence" : "sentences"
            })…`,
          );

          setTranscript((prev) =>
            prev.map((t) =>
              groupIds.has(t.id)
                ? { ...t, analysisStatus: "analyzing", analysisError: undefined }
                : t,
            ),
          );

          let data: { chunkSummary?: string; results?: SessionReportItem[] } | null = null;
          let groupErr: string | null = null;

          for (let attempt = 0; attempt < 2; attempt++) {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 35_000);
            try {
              const res = await fetch("/api/analyze-session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: controller.signal,
                body: JSON.stringify({
                  sentences: group.map((s) => ({
                    id: s.id,
                    text: s.text,
                    partnerContext: partnerBeforeMap.get(s.id) || "",
                  })),
                  targetAccent: partner.accent,
                  feedbackLanguage: prefsRef.current.feedbackLanguage,
                }),
              });
              const json = await res.json();
              const isDailyLimit =
                typeof json?.error === "string" &&
                (json.error.toLowerCase().includes("daily") ||
                  json.error.toLowerCase().includes("per day"));
              if (res.status === 429 && !isDailyLimit && attempt === 0) {
                clearTimeout(timeoutId);
                await new Promise((resolve) => setTimeout(resolve, 3500));
                continue;
              }
              if (!res.ok) {
                throw new Error(json.error || "Could not analyze this group of sentences.");
              }
              data = json;
              groupErr = null;
              break;
            } catch (err) {
              groupErr =
                err instanceof Error && err.name === "AbortError"
                  ? "This group took too long. Tap Retry to check it again."
                  : err instanceof Error
                    ? err.message
                    : "Could not analyze this group.";
              const lowerErr = groupErr.toLowerCase();
              if (
                attempt === 0 &&
                !lowerErr.includes("api key") &&
                !lowerErr.includes("daily") &&
                !lowerErr.includes("per day")
              ) {
                await new Promise((resolve) => setTimeout(resolve, 1500));
                continue;
              }
              break;
            } finally {
              clearTimeout(timeoutId);
            }
          }

          if (!mountedRef.current) break;

          if (!data || !Array.isArray(data.results)) {
            failedCount += group.length;
            lastErrorMessage = groupErr || "Report failed for one group.";
            setTranscript((prev) =>
              prev.map((t) =>
                groupIds.has(t.id)
                  ? { ...t, analysisStatus: "error", analysisError: lastErrorMessage || undefined }
                  : t,
              ),
            );
            continue;
          }

          if (data.chunkSummary) {
            setReportSummary(data.chunkSummary);
          }

          const byId = new Map<string, SessionReportItem>();
          for (const item of data.results) {
            if (item && typeof item.id === "string") {
              byId.set(item.id, item);
            }
          }

          const newFeedbacks: Record<string, SpeechFeedback> = {};
          const turnUpdates = new Map<
            string,
            { feedbackId: string; grammarScore: number; issueCount: number }
          >();
          const nextSpots = [...weakSpotsRef.current];
          let spotsChanged = false;

          for (const sentence of group) {
            const item = byId.get(sentence.id);
            if (!item) continue;

            const feedbackId = `fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const tips = Array.isArray(item.pronunciationTips) ? item.pronunciationTips : [];
            const issues = Array.isArray(item.grammarIssues) ? item.grammarIssues : [];
            const score = Math.max(0, Math.min(100, Math.round(Number(item.grammarScore) || 0)));

            const entry: SpeechFeedback = {
              id: feedbackId,
              timestamp: Date.now(),
              transcript: sentence.text,
              overallScore: score,
              grammarScore: score,
              correctedSentence: item.correctedSentence || sentence.text,
              grammarIssues: issues,
              nativeRewrite: item.nativeRewrite || item.correctedSentence || sentence.text,
              clarity: 0,
              rhythm: 0,
              intonation: 0,
              naturalness: 0,
              pacingWpm: 0,
              detectedWords: tips.map((tip) => ({
                word: tip.word,
                status: "check" as const,
                ipa: tip.ipa,
                tip: tip.guidance,
              })),
              phonemeFocus: tips.map((tip) => ({
                symbol: tip.symbol || "stress",
                exampleWord: tip.word,
                guidance: tip.guidance,
              })),
              coachingNote: item.coachingNote || "",
            };

            newFeedbacks[feedbackId] = entry;
            if (!firstCreatedId) firstCreatedId = feedbackId;
            grammarScoresRef.current.push(score);

            for (const ph of entry.phonemeFocus) {
              phonemesSeenRef.current[ph.symbol] = (phonemesSeenRef.current[ph.symbol] || 0) + 1;
            }

            onSaveSentenceNote({
              ...entry,
              source: "conversation",
              partnerName: partner.name,
              accent: partner.accent,
              scenarioTitle: scenario.title,
              voiceName: partner.voiceName,
            });

            if (issues.length > 0) {
              spotsChanged = true;
              for (const issue of issues) {
                const existing = nextSpots.find((s) => s.category === issue.category);
                if (existing) {
                  existing.count += 1;
                  existing.example = `${issue.original} → ${issue.corrected}`;
                  existing.lastRule = issue.rule;
                } else {
                  nextSpots.push({
                    category: issue.category,
                    count: 1,
                    example: `${issue.original} → ${issue.corrected}`,
                    lastRule: issue.rule,
                  });
                }
              }
            }

            turnUpdates.set(sentence.id, {
              feedbackId,
              grammarScore: score,
              issueCount: issues.length,
            });
          }

          if (spotsChanged) {
            nextSpots.sort((a, b) => b.count - a.count);
            onRecordWeakSpots(nextSpots);
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: "updateContext",
                  grammarWeakSpots: nextSpots.slice(0, 5),
                }),
              );
            }
          }

          setFeedbackMap((prev) => {
            const merged = { ...prev, ...newFeedbacks };
            const keys = Object.keys(merged);
            if (keys.length > MAX_FEEDBACK_CACHE) {
              for (const oldKey of keys.slice(0, keys.length - MAX_FEEDBACK_CACHE)) {
                delete merged[oldKey];
              }
            }
            return merged;
          });

          setTranscript((prev) =>
            prev.map((t) => {
              const upd = turnUpdates.get(t.id);
              if (upd) {
                return {
                  ...t,
                  feedbackId: upd.feedbackId,
                  grammarScore: upd.grammarScore,
                  issueCount: upd.issueCount,
                  analysisStatus: "done",
                  analysisError: undefined,
                };
              }
              if (groupIds.has(t.id)) {
                return { ...t, analysisStatus: undefined, analysisError: undefined };
              }
              return t;
            }),
          );
        }

        if (mountedRef.current) {
          if (firstCreatedId) {
            setActiveFeedbackId(firstCreatedId);
          }
          if (failedCount > 0 && lastErrorMessage) {
            setAnalyzeError(lastErrorMessage);
          }
        }
      } finally {
        runningReportRef.current = false;
        if (mountedRef.current) {
          setAnalyzing(false);
          setReportProgress(null);
        }
        options?.onDone?.();
      }
    },
    [flushUserTurnForAnalysis, onRecordWeakSpots, onSaveSentenceNote, partner.accent, partner.name, partner.voiceName, scenario.title],
  );

  const stopMicrophone = () => {
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    userLevelRef.current = 0;
  };

  const startMicrophone = async () => {
    if (streamRef.current) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    streamRef.current = stream;

    if (!inputCtxRef.current || inputCtxRef.current.state === "closed") {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      inputCtxRef.current = new Ctx({ sampleRate: INPUT_SAMPLE_RATE });
    }
    const ctx = inputCtxRef.current;
    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    processor.onaudioprocess = (e) => {
      const rawFloat = e.inputBuffer.getChannelData(0);
      const resampled = resampleFloat32(rawFloat, ctx.sampleRate, INPUT_SAMPLE_RATE);
      const rms = computeRms(resampled);

      if (mutedRef.current || pausedRef.current) {
        userLevelRef.current = 0;
        return;
      }

      userLevelRef.current = Math.min(1, rms * 8.5);
      const isSpeech = rms >= SPEECH_RMS_THRESHOLD;

      // Stream live audio directly to the partner — zero extra per-sentence upload requests while talking
      if (isSpeech || isUserSpeakingRef.current) {
        const pcm16 = float32ToInt16(resampled);

        if (isSpeech) {
          isUserSpeakingRef.current = true;
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
          }
        } else if (isUserSpeakingRef.current && !silenceTimerRef.current) {
          silenceTimerRef.current = setTimeout(() => {
            flushUserTurnForAnalysis();
          }, SILENCE_FLUSH_MS);
        }

        // Stream live audio to Gemini Live WebSocket (respecting silence gate to save quota over 5 hours)
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: "audio",
              data: arrayBufferToBase64(pcm16.buffer),
            }),
          );
        }
      } else if (!prefsRef.current.silenceGate && wsRef.current?.readyState === WebSocket.OPEN) {
        const pcm16 = float32ToInt16(resampled);
        wsRef.current.send(
          JSON.stringify({
            type: "audio",
            data: arrayBufferToBase64(pcm16.buffer),
          }),
        );
      }
    };

    source.connect(processor);
    processor.connect(ctx.destination);
  };

  const clearPing = () => {
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
  };

  const connectWebSocket = useCallback(
    (isResume: boolean) => {
      if (!shouldStayConnectedRef.current) return;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }

      setConnState(isResume ? "reconnecting" : "connecting");
      setErrorMsg(null);

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttemptRef.current = 0;
        clearPing();
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
          }
        }, 25_000);

        ws.send(
          JSON.stringify({
            type: "start",
            partnerName: partner.name,
            partnerRole: partner.role,
            accent: partner.accent,
            voiceName: partner.voiceName,
            scenarioTitle: scenario.title,
            scenarioBrief: scenario.brief,
            openingLine: scenario.openingLine,
            level: prefsRef.current.level,
            coachMode: prefsRef.current.coachMode,
            feedbackLanguage: prefsRef.current.feedbackLanguage,
            recentTurns: transcriptRef.current.slice(-12).map((t) => ({
              speaker: t.speaker,
              text: t.text,
            })),
            grammarWeakSpots: weakSpotsRef.current.slice(0, 6),
            isResume,
          }),
        );
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === "pong") return;

        if (msg.type === "ready") {
          setConnState(pausedRef.current ? "paused" : "live");
          setErrorMsg(null);
          return;
        }

        if (msg.type === "rotating") {
          if (!pausedRef.current) {
            setConnState("refreshing");
          }
          return;
        }

        if (msg.type === "audio" && typeof msg.data === "string") {
          if (!pausedRef.current) {
            playerRef.current?.enqueuePcmBase64(msg.data);
          }
          return;
        }

        if (msg.type === "interrupted") {
          playerRef.current?.interrupt();
          return;
        }

        if (msg.type === "inputTranscript" && typeof msg.text === "string") {
          userDraftRef.current += msg.text;
          setLiveUserDraft(userDraftRef.current);
          return;
        }

        if (msg.type === "outputTranscript" && typeof msg.text === "string") {
          if (userDraftRef.current.trim()) {
            flushUserTurnForAnalysis();
          }
          partnerDraftRef.current += msg.text;
          setLivePartnerDraft(partnerDraftRef.current);
          return;
        }

        if (msg.type === "turnComplete") {
          if (userDraftRef.current.trim()) {
            flushUserTurnForAnalysis();
          }
          if (partnerDraftRef.current.trim()) {
            appendTranscript({
              id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              speaker: "partner",
              text: partnerDraftRef.current.trim(),
              timestamp: Date.now(),
            });
            partnerDraftRef.current = "";
            setLivePartnerDraft("");
          }
          return;
        }

        if (msg.type === "error" && typeof msg.message === "string") {
          setErrorMsg(msg.message);
          setConnState("error");
          return;
        }
      };

      ws.onclose = () => {
        clearPing();
        if (!shouldStayConnectedRef.current || pausedRef.current) return;
        const attempt = reconnectAttemptRef.current++;
        const delayMs = Math.min(10_000, 1000 * Math.pow(2, attempt));
        setConnState("reconnecting");
        reconnectTimerRef.current = setTimeout(() => {
          connectWebSocket(true);
        }, delayMs);
      };

      ws.onerror = () => {
        // onclose handles reconnect gracefully
      };
    },
    [partner, scenario, appendTranscript, flushUserTurnForAnalysis],
  );

  const handleStart = useCallback(async () => {
    setErrorMsg(null);
    stopAnyPlayback();
    shouldStayConnectedRef.current = true;
    pausedRef.current = false;
    sessionStartMsRef.current = sessionStartMsRef.current || Date.now();

    if (!playerRef.current) {
      playerRef.current = new LiveAudioPlayer();
    }
    playerRef.current.ensureContext();

    try {
      await startMicrophone();
      void requestWakeLock();
      connectWebSocket(transcriptRef.current.length > 0);
    } catch (err) {
      shouldStayConnectedRef.current = false;
      setConnState("error");
      setErrorMsg(
        err instanceof Error
          ? `Microphone access failed: ${err.message}`
          : "Could not access your microphone.",
      );
    }
  }, [connectWebSocket]);

  const handleTogglePause = () => {
    if (pausedRef.current) {
      pausedRef.current = false;
      setConnState("live");
      void startMicrophone().catch(() => {});
      void requestWakeLock();
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "resume" }));
      } else {
        connectWebSocket(true);
      }
    } else {
      pausedRef.current = true;
      flushUserTurnForAnalysis();
      playerRef.current?.interrupt();
      stopMicrophone();
      releaseWakeLock();
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "pause" }));
      }
      setConnState("paused");
    }
  };

  const saveCompletedSession = useCallback(() => {
    if (elapsedSeconds >= 5 || grammarScoresRef.current.length > 0) {
      const avg = (arr: number[]) =>
        arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
      const topPhonemes = Object.entries(phonemesSeenRef.current)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([sym]) => sym);

      const avgGrammar = avg(grammarScoresRef.current);
      onSessionComplete({
        id: `sess-${Date.now()}`,
        date: new Date().toISOString(),
        partnerId: partner.id,
        partnerName: partner.name,
        accent: partner.accent,
        scenarioTitle: scenario.title,
        durationSeconds: elapsedSeconds,
        turns: grammarScoresRef.current.length,
        avgGrammar,
        avgPronunciation: avgGrammar,
        avgOverall: avgGrammar,
        topGrammarIssue: weakSpotsRef.current[0]?.category || "",
        topPhonemes,
      });
    }
  }, [elapsedSeconds, partner, scenario, onSessionComplete]);

  const handleEndSession = useCallback(() => {
    shouldStayConnectedRef.current = false;
    pausedRef.current = false;
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    clearPing();
    stopMicrophone();
    releaseWakeLock();
    playerRef.current?.interrupt();

    if (wsRef.current) {
      try {
        wsRef.current.onclose = null;
        wsRef.current.send(JSON.stringify({ type: "stop" }));
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setConnState("idle");

    // Generate the full grammar report in groups of 15 sentences, then save the session summary
    void runChunkedReport({
      onDone: () => {
        saveCompletedSession();
      },
    });
  }, [runChunkedReport, saveCompletedSession]);

  useEffect(() => {
    if (autoStart && !autoStartedRef.current) {
      autoStartedRef.current = true;
      void handleStart();
    }
  }, [autoStart, handleStart]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      shouldStayConnectedRef.current = false;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      clearPing();
      stopMicrophone();
      releaseWakeLock();
      playerRef.current?.destroy();
      if (inputCtxRef.current && inputCtxRef.current.state !== "closed") {
        void inputCtxRef.current.close();
      }
      if (wsRef.current) {
        try {
          wsRef.current.onclose = null;
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || wsRef.current?.readyState !== WebSocket.OPEN) return;
    const entry: TranscriptEntry = {
      id: `u-txt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      speaker: "user",
      text: clean,
      timestamp: Date.now(),
    };
    appendTranscript(entry);
    transcriptRef.current = [...transcriptRef.current, entry].slice(-MAX_TRANSCRIPT_ITEMS);
    wsRef.current.send(JSON.stringify({ type: "text", text: clean }));
    setTextInput("");
  };

  const handleCoachModeChange = (mode: CoachMode) => {
    onUpdatePrefs({ ...prefs, coachMode: mode });
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "updateContext", coachMode: mode }));
    }
  };

  const handleFeedbackLanguageChange = (lang: FeedbackLanguage) => {
    onUpdatePrefs({ ...prefs, feedbackLanguage: lang });
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "updateContext", feedbackLanguage: lang }));
    }
  };

  const handleSaveHinglishNote = useCallback(
    (id: string, hinglishText: string) => {
      setFeedbackMap((prev) =>
        prev[id] ? { ...prev, [id]: { ...prev[id], hinglishNote: hinglishText } } : prev,
      );
      onSaveHinglishNote(id, hinglishText);
    },
    [onSaveHinglishNote],
  );

  const handleTranslatePartnerLine = async (entryId: string, text: string) => {
    if (hinglishLines[entryId]) return;
    setConvertingLineId(entryId);
    try {
      const res = await fetch("/api/hinglish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, mode: "explain" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Conversion failed.");
      setHinglishLines((prev) => ({ ...prev, [entryId]: json.resultText }));
    } catch {
      setHinglishLines((prev) => ({
        ...prev,
        [entryId]: "Hinglish conversion failed. Please try again.",
      }));
    } finally {
      setConvertingLineId((prev) => (prev === entryId ? null : prev));
    }
  };

  const statusText =
    connState === "live"
      ? muted
        ? "Mic muted"
        : "Connected"
      : connState === "refreshing"
        ? "Refreshing link…"
        : connState === "reconnecting"
          ? "Reconnecting…"
          : connState === "connecting"
            ? "Connecting…"
            : connState === "paused"
              ? "Paused"
              : connState === "error"
                ? "Disconnected"
                : "Ready";

  const getUserLevel = useCallback(() => userLevelRef.current, []);
  const getPartnerLevel = useCallback(() => playerRef.current?.getOutputLevel() ?? 0, []);
  const getFrequencyBins = useCallback(() => playerRef.current?.getFrequencyBins() ?? [], []);

  return (
    <div className="space-y-4 pb-8">
      {/* Compact Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#27272F] pb-4">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (connState !== "idle") handleEndSession();
              onBack();
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Partners
          </button>
          <span className="text-[#D6D3CB]" aria-hidden="true">
            /
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#F4F4F5] truncate">
              {partner.name} · {scenario.title}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Coaching Priority Mode */}
          <div
            role="radiogroup"
            aria-label="Feedback focus"
            className="inline-flex items-center gap-0.5 rounded-lg bg-[#1C1C22] p-1"
          >
            {(
              [
                ["grammar-first", "Grammar first"],
                ["gentle", "Gentle"],
                ["natural", "Natural"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={prefs.coachMode === mode}
                onClick={() => handleCoachModeChange(mode)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  prefs.coachMode === mode
                    ? "bg-[#FF6B00] text-[#0B0B0D] font-semibold"
                    : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2.5 whitespace-nowrap">
            <span className="text-xs text-[#A1A1AA]">{statusText}</span>
            <span className="rounded-md border border-[#FF6B00]/40 bg-[#FF6B00]/12 px-2.5 py-1 font-mono text-sm font-semibold text-[#FF851B] tabular-nums shadow-[0_0_16px_-6px_rgba(255,107,0,0.65)]">
              {formatDuration(elapsedSeconds)}
            </span>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/12 px-4 py-3 text-sm text-[#FCA5A5]"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleStart()}
            className="text-xs font-semibold underline underline-offset-2 whitespace-nowrap cursor-pointer"
          >
            Reconnect
          </button>
        </div>
      )}

      {/* Main Half-and-Half Studio Grid: Full 3D Stage (left) + Large Side Panel (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:h-[calc(100vh-215px)] lg:min-h-[600px]">
        {/* Left Half: Dedicated Full-Height 3D Centerpiece Stage */}
        <section className="lg:col-span-6 flex flex-col overflow-hidden rounded-2xl border border-[#27272F] bg-[#0B0B0D] shadow-[0_20px_50px_-24px_rgba(15,23,42,0.4)]">
          {/* Clean header bar above WebGL canvas (no backdrop-filter over canvas) */}
          <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#101014] px-5 py-3 text-white shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-medium leading-tight truncate">
                {partner.name}
              </h2>
              <p className="text-xs text-slate-300 truncate mt-0.5">
                {partner.role} · {partner.accent} · {scenario.level}
              </p>
            </div>
            <span className="rounded-md border border-white/15 bg-[#141418]/5 px-2.5 py-1 text-[11px] font-medium text-[#FF851B] whitespace-nowrap shrink-0">
              {statusText}
            </span>
          </div>

          {/* Full-Size 3D Stage Viewport */}
          <div className="relative flex-1 min-h-[340px] sm:min-h-[400px] w-full">
            <PartnerAvatar3D
              partnerId={partner.id}
              partnerName={partner.name}
              fallbackImage={partner.image}
              getPartnerLevel={getPartnerLevel}
              getFrequencyBins={getFrequencyBins}
              getUserLevel={getUserLevel}
              isLive={connState === "live" || connState === "refreshing"}
              isPaused={connState === "paused"}
              interactive
              className="h-full w-full"
            />
          </div>

          {/* Acoustic Waveform + Primary Voice Controls Dock */}
          <div className="border-t border-[#27272F] bg-[#101014] px-5 py-3.5 shrink-0 space-y-3">
            <div className="rounded-lg border border-[#27272F] bg-[#141418] px-3 py-2">
              <AcousticWave
                getUserLevel={getUserLevel}
                getPartnerLevel={getPartnerLevel}
                isLive={connState === "live" || connState === "refreshing"}
                isPaused={connState === "paused"}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {connState === "idle" || connState === "error" ? (
                  <button
                    type="button"
                    onClick={() => void handleStart()}
                    className="chrono-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    {transcript.length > 0 ? "Resume speaking" : "Start speaking"}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        muted
                          ? "bg-[#EF4444]/12 text-[#F87171] border border-[#EF4444]/35"
                          : "bg-[#141418]/10 text-white border border-white/20 hover:bg-[#141418]/20"
                      }`}
                    >
                      {muted ? (
                        <MicOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Mic className="h-4 w-4" aria-hidden="true" />
                      )}
                      {muted ? "Unmute" : "Mute"}
                    </button>

                    <button
                      type="button"
                      onClick={handleTogglePause}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#141418]/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-[#141418]/20 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {connState === "paused" ? (
                        <>
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Resume
                        </>
                      ) : (
                        <>
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                          Pause
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleEndSession();
                        setSidePanelTab("coach");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FF6B00] px-4 py-2.5 text-sm font-medium text-[#0B0B0D] font-semibold hover:bg-[#FF851B] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                      End &amp; save
                    </button>
                  </>
                )}
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={prefs.silenceGate}
                  onChange={(e) => onUpdatePrefs({ ...prefs, silenceGate: e.target.checked })}
                  className="accent-[#FF6B00] rounded"
                />
                Pause mic during silence
              </label>
            </div>
          </div>
        </section>

        {/* Right Half: Large Tabbed Side Panel (Chat + Grammar & Tips) */}
        <section className="lg:col-span-6 flex flex-col overflow-hidden rounded-2xl border border-[#27272F] bg-[#141418] shadow-[0_12px_36px_-22px_rgba(15,23,42,0.18)] lg:h-full min-h-[520px]">
          {/* Spacious Side Panel Tabs */}
          <div
            role="tablist"
            aria-label="Studio side panel"
            className="flex items-center justify-between gap-3 border-b border-[#27272F] bg-[#18181D] px-5 py-3 shrink-0"
          >
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#1C1C22] p-1">
              <button
                type="button"
                role="tab"
                aria-selected={sidePanelTab === "chat"}
                onClick={() => setSidePanelTab("chat")}
                className={`rounded-md px-4 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  sidePanelTab === "chat"
                    ? "bg-[#141418] text-[#FFFFFF] shadow-sm"
                    : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                }`}
              >
                Chat{transcript.length > 0 ? ` (${transcript.length})` : ""}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sidePanelTab === "coach"}
                onClick={() => setSidePanelTab("coach")}
                className={`rounded-md px-4 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  sidePanelTab === "coach"
                    ? "bg-[#141418] text-[#FF851B] shadow-sm"
                    : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                }`}
              >
                Grammar &amp; Tips
                {Object.keys(feedbackMap).length > 0
                  ? ` (${Object.keys(feedbackMap).length})`
                  : transcript.filter((t) => t.speaker === "user" && !t.feedbackId && t.text.trim().length >= 3).length > 0
                    ? ` (${transcript.filter((t) => t.speaker === "user" && !t.feedbackId && t.text.trim().length >= 3).length} waiting)`
                    : ""}
              </button>
            </div>

            {sidePanelTab === "chat" && transcript.some((t) => t.speaker === "user") && (
              <button
                type="button"
                onClick={() => {
                  setSidePanelTab("coach");
                  void runChunkedReport();
                }}
                disabled={analyzing}
                className="text-xs font-semibold text-[#FF851B] hover:underline underline-offset-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {analyzing ? "Checking…" : "Check grammar"}
              </button>
            )}
          </div>

          {sidePanelTab === "chat" ? (
            <>
              {/* Large Rolling Chat Transcript */}
              <div className="flex-1 overflow-y-auto studio-scroll px-6 py-5 space-y-5">
                {transcript.length === 0 && !livePartnerDraft && !liveUserDraft && (
                  <div className="space-y-4 py-4">
                    <p className="font-display text-xl text-[#FFFFFF]">{scenario.title}</p>
                    <p className="text-sm text-[#A1A1AA] leading-relaxed max-w-[58ch]">
                      {scenario.brief}
                    </p>
                    <div className="space-y-2 rounded-xl border border-[#27272F] bg-[#18181D] p-4">
                      <p className="text-xs font-semibold text-[#FF851B]">Try starting with</p>
                      {scenario.suggestedPrompts.map((prompt) => (
                        <p key={prompt} className="text-sm text-[#F4F4F5]">
                          &ldquo;{prompt}&rdquo;
                        </p>
                      ))}
                    </div>
                    <p className="text-xs text-[#8E8E98]">
                      Press <strong>Start speaking</strong> under your partner, or type directly below once connected. Every sentence stays saved in <strong>Grammar &amp; Tips</strong> and your Progress notebook.
                    </p>
                  </div>
                )}

                {transcript.map((entry) => {
                  const isUser = entry.speaker === "user";
                  const isSelected = Boolean(entry.feedbackId && entry.feedbackId === activeFeedbackId);
                  const entryFeedback = entry.feedbackId ? feedbackMap[entry.feedbackId] : undefined;
                  return (
                    <div
                      key={entry.id}
                      className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
                    >
                      <div className="flex items-center gap-2 mb-1 text-xs text-[#8E8E98]">
                        <span>{isUser ? "You" : partner.name}</span>
                        {isUser && typeof entry.grammarScore === "number" && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-[#A1A1AA]">
                              Grammar {entry.grammarScore}
                            </span>
                          </>
                        )}
                        {isUser && typeof entry.issueCount === "number" && entry.issueCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#F87171]">
                              {entry.issueCount} {entry.issueCount === 1 ? "fix" : "fixes"}
                            </span>
                          </>
                        )}
                      </div>
                      {isUser && entry.feedbackId ? (
                        <div className="max-w-[90%] flex flex-col items-end space-y-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveFeedbackId(entry.feedbackId!);
                              setSidePanelTab("coach");
                            }}
                            className={`rounded-xl px-4 py-2.5 text-left text-sm leading-relaxed transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-[#FF6B00] text-[#0B0B0D] font-semibold"
                                : "bg-[#1C1C22] text-[#F4F4F5] hover:bg-[#23232B]"
                            }`}
                          >
                            {entry.text}
                          </button>
                          {entryFeedback && (
                            <div className="w-full rounded-lg border border-[#27272F] bg-[#18181D] px-3 py-2 text-left space-y-1.5">
                              {entryFeedback.grammarIssues.length === 0 ? (
                                <p className="text-xs font-medium text-[#4ADE80]">Grammar clean</p>
                              ) : (
                                <div className="space-y-1">
                                  {entryFeedback.grammarIssues.map((issue, idx) => (
                                    <div key={`${entry.id}-gi-${idx}`} className="text-xs leading-snug">
                                      <p className="text-[#F4F4F5]">
                                        <span className="line-through text-[#F87171] decoration-[#F87171]/70">
                                          {issue.original}
                                        </span>
                                        <span className="mx-1.5 text-[#71717A]">→</span>
                                        <span className="font-semibold text-[#4ADE80]">
                                          {issue.corrected}
                                        </span>
                                      </p>
                                      <p className="text-[11px] text-[#8E8E98]">
                                        {issue.category} · {issue.explanation}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {entryFeedback.coachingNote && (
                                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                                  {entryFeedback.coachingNote}
                                </p>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveFeedbackId(entry.feedbackId!);
                                  setSidePanelTab("coach");
                                }}
                                className="text-[11px] font-medium text-[#FF851B] hover:underline underline-offset-2 cursor-pointer"
                              >
                                Open full tips
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className={`max-w-[88%] space-y-1 ${isUser ? "flex flex-col items-end" : ""}`}>
                          <div
                            className={`rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                              isUser ? "bg-[#1C1C22] text-[#F4F4F5]" : "bg-[#18181D] border border-[#27272F] text-[#F4F4F5]"
                            }`}
                          >
                            {entry.text}
                          </div>
                          {isUser && entry.analysisStatus === "analyzing" && (
                            <p className="text-[11px] text-[#FF851B] px-1">Checking grammar…</p>
                          )}
                          {isUser && entry.analysisStatus === "error" && (
                            <div className="flex items-center gap-2 px-1 text-[11px] text-[#F87171]">
                              <span>{entry.analysisError || "Check failed."}</span>
                              <button
                                type="button"
                                onClick={() => void runChunkedReport()}
                                className="font-medium underline underline-offset-2 cursor-pointer shrink-0"
                              >
                                Retry
                              </button>
                            </div>
                          )}
                          {!isUser && (
                            <div className="px-1">
                              {hinglishLines[entry.id] ? (
                                <p className="text-xs text-[#A1A1AA] leading-relaxed">
                                  Hinglish: {hinglishLines[entry.id]}
                                </p>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleTranslatePartnerLine(entry.id, entry.text)}
                                  className="text-xs text-[#8E8E98] hover:text-[#FF851B] transition-colors cursor-pointer"
                                >
                                  {convertingLineId === entry.id
                                    ? "Converting…"
                                    : "Convert to Hinglish"}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {liveUserDraft && (
                  <div className="flex flex-col items-end">
                    <span className="text-xs text-[#8E8E98] mb-1">You</span>
                    <div className="max-w-[88%] rounded-xl bg-[#1C1C22]/85 px-4 py-2.5 text-sm text-[#A1A1AA] leading-relaxed">
                      {liveUserDraft}
                    </div>
                  </div>
                )}

                {livePartnerDraft && (
                  <div className="flex flex-col items-start">
                    <span className="text-xs text-[#8E8E98] mb-1">{partner.name}</span>
                    <div className="max-w-[88%] rounded-xl bg-[#18181D] px-4 py-2.5 text-sm text-[#F4F4F5] leading-relaxed">
                      {livePartnerDraft}
                    </div>
                  </div>
                )}

                <div ref={scrollEndRef} />
              </div>

              {/* Message Composer at bottom of Right Chat Panel */}
              <div className="border-t border-[#27272F] bg-[#18181D] px-5 py-3.5 shrink-0">
                <form onSubmit={handleSendText} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    disabled={connState !== "live"}
                    placeholder={
                      connState === "live"
                        ? "Type a reply anytime…"
                        : "Click Start speaking to connect and chat…"
                    }
                    className="flex-1 rounded-lg border border-[#27272F] bg-[#141418] px-3.5 py-2.5 text-sm text-[#F4F4F5] placeholder:text-[#71717A] focus:border-[#FF6B00] focus:outline-none disabled:bg-[#16161B] disabled:text-[#71717A]"
                  />
                  <button
                    type="submit"
                    disabled={connState !== "live" || !textInput.trim()}
                    className="inline-flex items-center justify-center rounded-lg bg-[#FF6B00] px-3.5 py-2.5 text-[#0B0B0D] font-semibold hover:bg-[#FF851B] disabled:opacity-40 cursor-pointer transition-colors"
                    aria-label="Send message"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 min-h-0 overflow-hidden">
              <CoachPanel
                feedback={activeFeedback}
                allFeedbacks={Object.values(feedbackMap)
                  .filter((f) => Boolean(f.transcript))
                  .sort((a, b) => b.timestamp - a.timestamp)}
                onSelectFeedback={(id) => setActiveFeedbackId(id)}
                analyzing={analyzing}
                pendingSentenceCount={
                  transcript.filter(
                    (t) => t.speaker === "user" && !t.feedbackId && t.text.trim().length >= 3,
                  ).length
                }
                reportProgress={reportProgress}
                reportSummary={reportSummary}
                onGenerateReport={() => void runChunkedReport()}
                analyzeError={analyzeError}
                accent={partner.accent}
                voiceName={partner.voiceName}
                feedbackLanguage={prefs.feedbackLanguage}
                onToggleFeedbackLanguage={handleFeedbackLanguageChange}
                onSaveHinglishNote={handleSaveHinglishNote}
                weakSpots={weakSpots}
                onPracticeCorrected={(sentence) => {
                  if (wsRef.current?.readyState === WebSocket.OPEN) {
                    wsRef.current.send(
                      JSON.stringify({
                        type: "text",
                        text: `Let me repeat that correctly: "${sentence}"`,
                      }),
                    );
                    setSidePanelTab("chat");
                  }
                }}
                onRetryAnalyze={() => void runChunkedReport()}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
