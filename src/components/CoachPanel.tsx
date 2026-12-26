import { useState } from "react";
import { AlertCircle, CheckCircle2, Languages, Play, Repeat, Volume2 } from "lucide-react";
import type {
  FeedbackLanguage,
  GrammarWeakSpot,
  SpeechFeedback,
  WordFeedback,
} from "../types.ts";
import { playDataUrl, playModelTts, stopAnyPlayback } from "../lib/audio.ts";

interface CoachPanelProps {
  feedback: SpeechFeedback | null;
  allFeedbacks?: SpeechFeedback[];
  onSelectFeedback?: (id: string) => void;
  analyzing: boolean;
  pendingSentenceCount?: number;
  reportProgress?: string | null;
  reportSummary?: string | null;
  onGenerateReport?: () => void;
  analyzeError: string | null;
  accent: string;
  voiceName: string;
  feedbackLanguage: FeedbackLanguage;
  onToggleFeedbackLanguage: (lang: FeedbackLanguage) => void;
  onSaveHinglishNote?: (feedbackId: string, hinglishText: string) => void;
  weakSpots: GrammarWeakSpot[];
  onPracticeCorrected?: (sentence: string) => void;
  onRetryAnalyze?: () => void;
}

function statusMeta(status: WordFeedback["status"]): {
  label: string;
  textClass: string;
  borderClass: string;
  bgClass: string;
} {
  if (status === "focus") {
    return {
      label: "Focus",
      textClass: "text-[#F87171]",
      borderClass: "border-[#B91C1C]/35",
      bgClass: "bg-[#EF4444]/12",
    };
  }
  if (status === "check") {
    return {
      label: "Refine",
      textClass: "text-[#FBBF24]",
      borderClass: "border-[#B45309]/35",
      bgClass: "bg-[#F59E0B]/12",
    };
  }
  return {
    label: "Clear",
    textClass: "text-[#4ADE80]",
    borderClass: "border-transparent",
    bgClass: "hover:bg-[#1C1C22]",
  };
}

function scoreLabel(score: number): { label: string; colorClass: string } {
  if (score >= 86) return { label: "Strong", colorClass: "text-[#4ADE80]" };
  if (score >= 70) return { label: "Good", colorClass: "text-[#FF851B]" };
  if (score >= 52) return { label: "Developing", colorClass: "text-[#FBBF24]" };
  return { label: "Needs work", colorClass: "text-[#F87171]" };
}

export function CoachPanel({
  feedback,
  allFeedbacks = [],
  onSelectFeedback,
  analyzing,
  pendingSentenceCount = 0,
  reportProgress = null,
  reportSummary = null,
  onGenerateReport,
  analyzeError,
  accent,
  voiceName,
  feedbackLanguage,
  onToggleFeedbackLanguage,
  onSaveHinglishNote,
  weakSpots,
  onPracticeCorrected,
  onRetryAnalyze,
}: CoachPanelProps) {
  const [selectedWord, setSelectedWord] = useState<WordFeedback | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [playingPhase, setPlayingPhase] = useState<"loading" | "playing" | null>(null);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [hinglishNote, setHinglishNote] = useState<Record<string, string>>({});
  const [convertingNote, setConvertingNote] = useState(false);
  const [viewMode, setViewMode] = useState<"selected" | "all">("selected");

  const handleConvertNoteToHinglish = async () => {
    if (!feedback) return;
    if (hinglishNote[feedback.id] || feedback.hinglishNote) return;
    setConvertingNote(true);
    setTtsError(null);
    try {
      const sourceText = [
        feedback.coachingNote,
        feedback.grammarIssues
          .map((i) => `Instead of "${i.original}", say "${i.corrected}" (${i.explanation}).`)
          .join(" "),
      ]
        .filter(Boolean)
        .join(" ");
      const res = await fetch("/api/hinglish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sourceText || feedback.correctedSentence,
          mode: "explain",
          context: feedback.transcript,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not convert to Hinglish.");
      const text = json.resultText + (json.hinglishTip ? ` ${json.hinglishTip}` : "");
      setHinglishNote((prev) => ({
        ...prev,
        [feedback.id]: text,
      }));
      onSaveHinglishNote?.(feedback.id, text);
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : "Could not convert to Hinglish.");
    } finally {
      setConvertingNote(false);
    }
  };

  const handlePlay = async (key: string, text: string, slow = false) => {
    if (playingKey === key) {
      stopAnyPlayback();
      setPlayingKey(null);
      setPlayingPhase(null);
      return;
    }
    setTtsError(null);
    setPlayingKey(key);
    setPlayingPhase("loading");
    try {
      await playModelTts({
        text,
        voice: voiceName,
        accent,
        slow,
        onStatus: (phase) => setPlayingPhase(phase),
      });
    } catch (err) {
      setTtsError(err instanceof Error ? err.message : "Could not play audio.");
    } finally {
      setPlayingKey((prev) => {
        if (prev === key) {
          setPlayingPhase(null);
          return null;
        }
        return prev;
      });
    }
  };

  const playLabel = (key: string, idle: string) => {
    if (playingKey !== key) return idle;
    return playingPhase === "loading" ? "Loading…" : "Stop";
  };

  const handlePlayUserClip = async (dataUrl: string) => {
    if (playingKey === "user-clip") {
      stopAnyPlayback();
      setPlayingKey(null);
      setPlayingPhase(null);
      return;
    }
    setTtsError(null);
    setPlayingKey("user-clip");
    setPlayingPhase("playing");
    try {
      await playDataUrl(dataUrl);
    } catch {
      setTtsError("Could not replay your recording.");
    } finally {
      setPlayingKey((prev) => {
        if (prev === "user-clip") {
          setPlayingPhase(null);
          return null;
        }
        return prev;
      });
    }
  };

  const activeHinglish = feedback
    ? hinglishNote[feedback.id] || feedback.hinglishNote
    : undefined;

  return (
    <aside className="flex h-full flex-col bg-[#141418] border border-[#27272F] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="border-b border-[#27272F] px-6 py-4 shrink-0 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-medium tracking-tight text-[#F4F4F5]">
              Live Coach
            </h2>
            <p className="text-xs text-[#8E8E98] mt-0.5">
              {analyzing
                ? reportProgress || "Building your grammar report…"
                : pendingSentenceCount > 0
                  ? `${pendingSentenceCount} ${pendingSentenceCount === 1 ? "sentence" : "sentences"} ready · Live voice coaching`
                  : "Live voice coaching · Report at session end"}
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label="Explanation language"
            className="inline-flex items-center gap-0.5 rounded-lg bg-[#1C1C22] p-0.5 shrink-0"
          >
            {(["english", "hinglish"] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                role="radio"
                aria-checked={feedbackLanguage === lang}
                onClick={() => onToggleFeedbackLanguage(lang)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  feedbackLanguage === lang
                    ? "bg-[#141418] text-[#F4F4F5] shadow-sm"
                    : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                }`}
              >
                {lang === "hinglish" ? "Hinglish" : "English"}
              </button>
            ))}
          </div>
        </div>

        {(allFeedbacks.length > 0 || (pendingSentenceCount > 0 && onGenerateReport && !analyzing)) && (
          <div className="flex items-center justify-between gap-3 text-xs border-t border-[#27272F] pt-2.5">
            <div className="flex items-center gap-4">
              {allFeedbacks.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setViewMode("selected")}
                    className={`font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      viewMode === "selected"
                        ? "text-[#F4F4F5] underline underline-offset-4"
                        : "text-[#8E8E98] hover:text-[#F4F4F5]"
                    }`}
                  >
                    Selected sentence
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("all")}
                    className={`font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      viewMode === "all"
                        ? "text-[#F4F4F5] underline underline-offset-4"
                        : "text-[#8E8E98] hover:text-[#F4F4F5]"
                    }`}
                  >
                    Full report ({allFeedbacks.length})
                  </button>
                </>
              )}
            </div>
            {pendingSentenceCount > 0 && onGenerateReport && !analyzing && (
              <button
                type="button"
                onClick={onGenerateReport}
                className="font-medium text-[#FF851B] hover:underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
              >
                Check {pendingSentenceCount} new
              </button>
            )}
          </div>
        )}
      </div>

      {/* Scrollable analysis body */}
      <div className="flex-1 overflow-y-auto studio-scroll px-6 py-5 space-y-6">
        {viewMode === "all" && allFeedbacks.length > 0 && (
          <div className="space-y-4">
            {reportSummary && (
              <div className="rounded-lg bg-[#0B0B0D] px-4 py-3 text-xs text-[#A1A1AA] leading-relaxed">
                <span className="font-medium text-[#F4F4F5] block mb-0.5">Session takeaway</span>
                {reportSummary}
              </div>
            )}
            <div className="divide-y divide-[#27272F]">
            {[...allFeedbacks].reverse().map((item) => (
              <div key={item.id} className="py-4 first:pt-0 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#8E8E98]">
                  <span className="font-mono tabular-nums text-[#F4F4F5] font-medium">
                    Grammar {item.grammarScore}
                    {item.clarity > 0 ? ` · Clarity ${item.clarity}` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFeedback?.(item.id);
                      setViewMode("selected");
                    }}
                    className="text-[#FF851B] hover:underline underline-offset-2 font-medium cursor-pointer whitespace-nowrap"
                  >
                    Open full card
                  </button>
                </div>

                <p className="text-sm text-[#A1A1AA] leading-relaxed">
                  You said: &ldquo;{item.transcript}&rdquo;
                </p>

                {item.grammarIssues.length === 0 ? (
                  <p className="text-xs font-medium text-[#4ADE80]">Grammar clean</p>
                ) : (
                  <div className="space-y-1.5">
                    {item.grammarIssues.map((iss, idx) => (
                      <p key={idx} className="text-sm leading-snug">
                        <span className="line-through text-[#F87171]">{iss.original}</span>
                        <span className="mx-1.5 text-[#71717A]">→</span>
                        <span className="font-semibold text-[#4ADE80]">{iss.corrected}</span>
                        <span className="block text-xs text-[#8E8E98] mt-0.5">
                          {iss.category} · {iss.explanation}
                        </span>
                      </p>
                    ))}
                  </div>
                )}

                {item.coachingNote && (
                  <p className="text-xs text-[#F4F4F5] leading-relaxed bg-[#0B0B0D] rounded-md px-3 py-2">
                    Advice: {item.coachingNote}
                  </p>
                )}

                {item.phonemeFocus.length > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
                    {item.phonemeFocus.map((ph, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => void handlePlay(`all-ph-${item.id}-${idx}`, ph.exampleWord, true)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#FF851B] hover:underline underline-offset-2 cursor-pointer"
                      >
                        <Volume2 className="h-3 w-3" aria-hidden="true" />
                        {playLabel(`all-ph-${item.id}-${idx}`, `${ph.exampleWord} (${ph.symbol})`)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            </div>
          </div>
        )}

        {viewMode === "selected" && (
          <>
        {analyzeError && (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/12 px-4 py-3 text-xs text-[#FCA5A5]">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{analyzeError}</span>
            </div>
            {onRetryAnalyze && (
              <button
                type="button"
                onClick={onRetryAnalyze}
                className="font-medium underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {ttsError && (
          <p className="text-xs text-[#F87171]" role="alert">
            {ttsError}
          </p>
        )}

        {analyzing && (
          <div className="rounded-lg bg-[#0B0B0D] px-4 py-4 space-y-1.5">
            <p className="text-sm font-medium text-[#F4F4F5]">
              {reportProgress || "Reviewing your session sentences…"}
            </p>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Checking grammar in neat groups so nothing hits rate limits or gets skipped.
            </p>
          </div>
        )}

        {!feedback && !analyzing && (
          <div className="py-10 space-y-4">
            <p className="font-display text-xl text-[#F4F4F5] leading-snug">
              Talk freely — your full grammar report builds at the end.
            </p>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">
              While you speak, your partner corrects you live in voice with zero extra requests or
              waiting queues. Tap <span className="font-medium text-[#F4F4F5]">End &amp; save</span>{" "}
              anytime to get a complete sentence-by-sentence report in small groups, complete with
              grammar fixes, pronunciation tips, and audio playback.
            </p>
            {pendingSentenceCount > 0 && onGenerateReport && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onGenerateReport}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#27272F] bg-[#18181D] px-4 py-2 text-xs font-medium text-[#F4F4F5] hover:bg-[#1C1C22] transition-colors cursor-pointer"
                >
                  Review {pendingSentenceCount}{" "}
                  {pendingSentenceCount === 1 ? "sentence" : "sentences"} now
                </button>
              </div>
            )}
            {weakSpots.length > 0 && (
              <div className="pt-4 border-t border-[#27272F]">
                <p className="text-xs font-medium text-[#A1A1AA] mb-2">
                  Focus areas carried from earlier sessions
                </p>
                <div className="text-sm text-[#F4F4F5] flex flex-wrap gap-x-2 gap-y-1">
                  {weakSpots.slice(0, 5).map((spot, idx) => (
                    <span key={spot.category} className="inline-flex items-center gap-1.5">
                      {idx > 0 && (
                        <span className="text-[#71717A]" aria-hidden="true">
                          ·
                        </span>
                      )}
                      <span>{spot.category}</span>
                      <span className="font-mono text-xs text-[#8E8E98] tabular-nums">
                        {spot.count}×
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {feedback && feedback.transcript && (
          <>
            {/* Priority 1: Grammar & Overall Score Row */}
            <div className="grid grid-cols-2 gap-4 pb-5 border-b border-[#27272F]">
              <div>
                <p className="text-xs text-[#A1A1AA] font-medium">Grammar accuracy</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="font-mono text-3xl font-medium tracking-tight text-[#F4F4F5] tabular-nums">
                    {feedback.grammarScore}
                  </span>
                  <span className="text-xs text-[#8E8E98] tabular-nums">/ 100</span>
                </div>
                <p
                  className={`text-xs font-medium mt-1 ${scoreLabel(feedback.grammarScore).colorClass}`}
                >
                  {scoreLabel(feedback.grammarScore).label}
                </p>
              </div>
              <div className="border-l border-[#27272F] pl-4">
                <p className="text-xs text-[#A1A1AA] font-medium">Pronunciation</p>
                {feedback.clarity > 0 ? (
                  <>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="font-mono text-3xl font-medium tracking-tight text-[#F4F4F5] tabular-nums">
                        {feedback.clarity}
                      </span>
                      <span className="text-xs text-[#8E8E98] tabular-nums">/ 100</span>
                    </div>
                    <p className="text-xs text-[#8E8E98] mt-1 tabular-nums">
                      {feedback.pacingWpm > 0 ? `${feedback.pacingWpm} wpm` : "Clarity"} · Rhythm{" "}
                      {feedback.rhythm}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="font-mono text-2xl font-medium tracking-tight text-[#F4F4F5] tabular-nums">
                        {feedback.phonemeFocus.length}
                      </span>
                      <span className="text-xs text-[#8E8E98]">
                        {feedback.phonemeFocus.length === 1 ? "word tip" : "word tips"}
                      </span>
                    </div>
                    <p className="text-xs text-[#8E8E98] mt-1">
                      Tap Hear on any tricky word
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* Priority 1 Detail: Grammar Corrections */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F4F4F5]">
                  1. Grammar review
                </h3>
                <span className="text-xs text-[#8E8E98] tabular-nums">
                  {feedback.grammarIssues.length === 0
                    ? "Clean sentence"
                    : `${feedback.grammarIssues.length} ${feedback.grammarIssues.length === 1 ? "fix" : "fixes"}`}
                </span>
              </div>

              {feedback.grammarIssues.length === 0 ? (
                <div className="flex items-start gap-2.5 rounded-lg bg-[#22C55E]/12 px-4 py-3 text-sm text-[#86EFAC]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-medium">Grammatically accurate</p>
                    <p className="text-xs text-[#4ADE80] mt-0.5 leading-relaxed">
                      &ldquo;{feedback.transcript}&rdquo;
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Minimal corrected full sentence */}
                  <div className="rounded-lg bg-[#0B0B0D] px-4 py-3 space-y-2">
                    <p className="text-xs text-[#8E8E98]">Corrected sentence</p>
                    <p className="text-sm font-medium text-[#F4F4F5] leading-relaxed">
                      {feedback.correctedSentence}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => handlePlay("corrected-normal", feedback.correctedSentence, false)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FF851B] hover:text-[#FFA45C] cursor-pointer whitespace-nowrap"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {playLabel("corrected-normal", "Hear it")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePlay("corrected-slow", feedback.correctedSentence, true)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer whitespace-nowrap"
                      >
                        {playLabel("corrected-slow", "0.85× slow")}
                      </button>
                      {onPracticeCorrected && (
                        <button
                          type="button"
                          onClick={() => onPracticeCorrected(feedback.correctedSentence)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4ADE80] hover:underline underline-offset-2 cursor-pointer whitespace-nowrap"
                        >
                          <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                          Say it back
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Specific diffs */}
                  <div className="divide-y divide-[#27272F]">
                    {feedback.grammarIssues.map((issue, idx) => (
                      <div key={`${issue.category}-${idx}`} className="py-3 first:pt-1 last:pb-1 space-y-1">
                        <div className="flex items-center gap-2 text-xs text-[#8E8E98]">
                          <span className="font-medium text-[#F4F4F5]">{issue.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{issue.rule}</span>
                        </div>
                        <p className="text-sm leading-relaxed">
                          <span className="line-through text-[#F87171] decoration-[#F87171]/70">
                            {issue.original}
                          </span>
                          <span className="mx-2 text-[#71717A]" aria-hidden="true">
                            →
                          </span>
                          <span className="font-semibold text-[#4ADE80]">{issue.corrected}</span>
                        </p>
                        <p className="text-xs text-[#A1A1AA] leading-relaxed">
                          {issue.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Idiomatic native upgrade */}
              {feedback.nativeRewrite &&
                feedback.nativeRewrite.trim().toLowerCase() !==
                  feedback.correctedSentence.trim().toLowerCase() && (
                  <div className="pt-2 border-t border-[#27272F] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#8E8E98]">
                        More natural way to say it
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePlay("native-rewrite", feedback.nativeRewrite, false)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#FF851B] hover:text-[#FFA45C] cursor-pointer whitespace-nowrap"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {playLabel("native-rewrite", "Listen")}
                      </button>
                    </div>
                    <p className="text-sm text-[#F4F4F5] leading-relaxed">
                      &ldquo;{feedback.nativeRewrite}&rdquo;
                    </p>
                  </div>
                )}
            </section>

            {/* Priority 2: Pronunciation Word Map & Tips */}
            {(feedback.detectedWords.length > 0 || feedback.phonemeFocus.length > 0) && (
            <section className="space-y-3 pt-5 border-t border-[#27272F]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#F4F4F5]">
                  2. Pronunciation tips
                </h3>
                {feedback.userAudioDataUrl && (
                  <button
                    type="button"
                    onClick={() => handlePlayUserClip(feedback.userAudioDataUrl!)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer whitespace-nowrap"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    {playingKey === "user-clip" ? "Stop" : "Your recording"}
                  </button>
                )}
              </div>

              {feedback.detectedWords.length > 0 && (
                <>
                  <div className="flex flex-wrap gap-1.5 leading-normal">
                    {feedback.detectedWords.map((w, idx) => {
                      const meta = statusMeta(w.status);
                      const isSelected = selectedWord === w;
                      return (
                        <button
                          key={`${w.word}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSelectedWord(w);
                            void handlePlay(`word-${idx}`, w.word, true);
                          }}
                          className={`rounded-md border px-1.5 py-0.5 text-sm transition-colors cursor-pointer ${meta.bgClass} ${meta.borderClass} ${
                            isSelected ? "ring-1 ring-[#FF6B00]" : ""
                          }`}
                        >
                          <span
                            className={
                              w.status === "focus"
                                ? "font-medium text-[#F87171]"
                                : w.status === "check"
                                  ? "font-medium text-[#FCD34D]"
                                  : "text-[#F4F4F5]"
                            }
                          >
                            {w.word}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-xs text-[#8E8E98]">
                    Tap any word to hear it clearly ·{" "}
                    <span className="text-[#4ADE80]">Clear</span> ·{" "}
                    <span className="text-[#FBBF24]">Refine</span> ·{" "}
                    <span className="text-[#F87171]">Focus</span>
                  </p>
                </>
              )}

              {selectedWord && (
                <div className="rounded-lg bg-[#0B0B0D] px-4 py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold text-[#F4F4F5]">
                        {selectedWord.word}
                      </span>
                      <span className="font-mono text-xs text-[#A1A1AA]">
                        {selectedWord.ipa}
                      </span>
                      <span className={`text-xs font-medium ${statusMeta(selectedWord.status).textClass}`}>
                        {statusMeta(selectedWord.status).label}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePlay("selected-word", selectedWord.word, true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#FF851B] cursor-pointer whitespace-nowrap"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {playLabel("selected-word", "Hear")}
                    </button>
                  </div>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed">
                    {selectedWord.tip || "Sounded clear and natural in context."}
                  </p>
                </div>
              )}

              {/* Sub-scores (shown only for waveform-analyzed recordings) */}
              {feedback.clarity > 0 && (
                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div>
                    <p className="text-xs text-[#8E8E98]">Rhythm</p>
                    <p className="font-mono text-sm font-medium text-[#F4F4F5] tabular-nums mt-0.5">
                      {feedback.rhythm}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#8E8E98]">Intonation</p>
                    <p className="font-mono text-sm font-medium text-[#F4F4F5] tabular-nums mt-0.5">
                      {feedback.intonation}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#8E8E98]">Naturalness</p>
                    <p className="font-mono text-sm font-medium text-[#F4F4F5] tabular-nums mt-0.5">
                      {feedback.naturalness}
                    </p>
                  </div>
                </div>
              )}

              {feedback.phonemeFocus.length > 0 && (
                <div className="divide-y divide-[#27272F] pt-1">
                  {feedback.phonemeFocus.map((item, idx) => (
                    <div key={`${item.symbol}-${idx}`} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-xs text-[#F4F4F5]">
                          <span className="font-mono font-medium">{item.symbol}</span>
                          <span className="mx-1.5 text-[#71717A]" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-medium">{item.exampleWord}</span>
                        </p>
                        <p className="text-xs text-[#A1A1AA] leading-relaxed">
                          {item.guidance}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePlay(`phoneme-${idx}`, item.exampleWord, true)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#FF851B] hover:underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Volume2 className="h-3 w-3" aria-hidden="true" />
                        {playLabel(`phoneme-${idx}`, "Hear")}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
            )}

            {/* Single crisp coaching takeaway + one-click Hinglish converter */}
            {feedback.coachingNote && (
              <div className="pt-4 border-t border-[#27272F] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#8E8E98]">Next turn focus</p>
                  {feedbackLanguage === "english" && !activeHinglish && (
                    <button
                      type="button"
                      disabled={convertingNote}
                      onClick={() => void handleConvertNoteToHinglish()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#FF851B] hover:underline underline-offset-2 cursor-pointer whitespace-nowrap"
                    >
                      <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                      {convertingNote ? "Converting…" : "In Hinglish"}
                    </button>
                  )}
                </div>
                <p className="text-sm text-[#F4F4F5] leading-relaxed">
                  {feedback.coachingNote}
                </p>
                {activeHinglish && (
                  <p className="rounded-lg bg-[#0B0B0D] px-3.5 py-2.5 text-sm text-[#F4F4F5] leading-relaxed">
                    <span className="text-xs font-medium text-[#8E8E98] block mb-0.5">
                      Hinglish summary
                    </span>
                    {activeHinglish}
                  </p>
                )}
              </div>
            )}

            {/* Recurring grammar counter */}
            {weakSpots.length > 0 && (
              <div className="pt-4 border-t border-[#27272F]">
                <p className="text-xs font-medium text-[#8E8E98] mb-2">
                  Recurring grammar patterns
                </p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#A1A1AA]">
                  {weakSpots.slice(0, 4).map((spot) => (
                    <span key={spot.category} className="inline-flex items-center gap-1">
                      <span className="text-[#F4F4F5]">{spot.category}</span>
                      <span className="font-mono text-[#8E8E98] tabular-nums">{spot.count}×</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {feedback && !feedback.transcript && !analyzing && (
          <p className="text-sm text-[#A1A1AA] leading-relaxed py-6">
            {feedback.coachingNote || "We didn't catch clear speech in that turn. Try speaking a bit closer to your microphone."}
          </p>
        )}
          </>
        )}
      </div>
    </aside>
  );
}
