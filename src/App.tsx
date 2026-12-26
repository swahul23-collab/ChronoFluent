import { useCallback, useState } from "react";
import { PARTNERS } from "./data/partners.ts";
import type {
  GrammarWeakSpot,
  NavView,
  Partner,
  PracticeSessionRecord,
  SavedSentenceNote,
  Scenario,
} from "./types.ts";
import {
  clearSentenceNotes,
  clearSessions,
  loadPrefs,
  loadSentenceNotes,
  loadSessions,
  loadWeakSpots,
  savePrefs,
  saveSentenceNote,
  saveSession,
  saveWeakSpots,
  updateSentenceNoteHinglish,
  type StudioPrefs,
} from "./lib/storage.ts";
import { PartnersView } from "./components/PartnersView.tsx";
import { LiveStudio } from "./components/LiveStudio.tsx";
import { ShadowingView } from "./components/ShadowingView.tsx";
import { ProgressView } from "./components/ProgressView.tsx";

export default function App() {
  const [view, setView] = useState<NavView>("partners");
  const [selectedPartner, setSelectedPartner] = useState<Partner>(PARTNERS[0]);
  const [selectedScenario, setSelectedScenario] = useState<Scenario>(PARTNERS[0].scenarios[0]);
  const [autoStartStudio, setAutoStartStudio] = useState(false);

  const [prefs, setPrefs] = useState<StudioPrefs>(() => loadPrefs());
  const [sessions, setSessions] = useState<PracticeSessionRecord[]>(() => loadSessions());
  const [weakSpots, setWeakSpots] = useState<GrammarWeakSpot[]>(() => loadWeakSpots());
  const [sentenceNotes, setSentenceNotes] = useState<SavedSentenceNote[]>(() =>
    loadSentenceNotes(),
  );

  const handleStartScenario = useCallback((partner: Partner, scenario: Scenario) => {
    setSelectedPartner(partner);
    setSelectedScenario(scenario);
    setAutoStartStudio(true);
    setView("studio");
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  const handleUpdatePrefs = useCallback((next: StudioPrefs) => {
    setPrefs(next);
    savePrefs(next);
  }, []);

  const handleRecordWeakSpots = useCallback((spots: GrammarWeakSpot[]) => {
    setWeakSpots(spots);
    saveWeakSpots(spots);
  }, []);

  const handleSaveSentenceNote = useCallback((note: SavedSentenceNote) => {
    const next = saveSentenceNote(note);
    setSentenceNotes(next);
  }, []);

  const handleUpdateHinglishNote = useCallback((id: string, hinglishText: string) => {
    const next = updateSentenceNoteHinglish(id, hinglishText);
    setSentenceNotes(next);
  }, []);

  const handleSessionComplete = useCallback((record: PracticeSessionRecord) => {
    const next = saveSession(record);
    setSessions(next);
  }, []);

  const handleClearHistory = useCallback(() => {
    clearSessions();
    clearSentenceNotes();
    setSessions([]);
    setSentenceNotes([]);
  }, []);

  const navItems: Array<{ id: NavView; label: string }> = [
    { id: "partners", label: "Partners" },
    { id: "studio", label: "Studio" },
    { id: "shadowing", label: "Drills" },
    { id: "progress", label: "Progress" },
  ];

  const marqueeItems = [
    "Welcome to Chrono-Fluent — created by Chronosphere.",
    "Made for anyone who wants to speak English clearly and without hesitation.",
    "Practice natural conversations, fix everyday grammar, and switch to Hinglish whenever you get stuck.",
    "Save better ways to phrase things in your personal notebook and come back anytime.",
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0B0D] text-[#F4F4F5]">
      {/* Top Bar: [MVA logo] [Chronosphere logo] | Chrono-Fluent */}
      <header className="sticky top-0 z-30 border-b border-[#27272F] bg-[#0B0B0D]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1360px] flex-wrap sm:flex-nowrap items-center justify-between gap-x-4 gap-y-2 lg:gap-8 px-4 sm:px-6 py-2.5 sm:py-3">
          {/* Zone 1: Both official logos crisp on compact white pill beside neon-orange Chrono-Fluent wordmark */}
          <button
            type="button"
            onClick={() => setView("partners")}
            className="group flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer text-left"
            aria-label="Chrono-Fluent home — Macro Vision Academy and Chronosphere"
          >
            <span className="inline-flex items-center gap-2 rounded-md bg-white px-2 py-1 shadow-sm shrink-0">
              <img
                src="/src/assets/images/mva_logo.png"
                alt="Macro Vision Academy, Burhanpur"
                className="h-5 sm:h-6 w-auto object-contain shrink-0"
              />
              <span className="h-3.5 w-px bg-[#D4D4D8] shrink-0" aria-hidden="true" />
              <img
                src="/src/assets/images/chronosphere_logo.webp"
                alt="Chronosphere"
                className="h-3.5 sm:h-4 w-auto object-contain shrink-0"
              />
            </span>
            <span className="font-display text-base sm:text-[1.18rem] font-semibold tracking-tight leading-none chrono-wordmark-gradient">
              Chrono-Fluent
            </span>
          </button>

          {/* Zone 2: 4 clean single-line navigation links — zero visible scrollbar */}
          <nav
            aria-label="Primary navigation"
            className="order-3 w-full flex items-center justify-center gap-5 border-t border-[#27272F] pt-2 sm:order-none sm:w-auto sm:justify-start sm:border-t-0 sm:pt-0 sm:gap-4 md:gap-6 text-sm font-medium no-scrollbar overflow-x-auto"
          >
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === "studio") setAutoStartStudio(false);
                    setView(item.id);
                  }}
                  className={`py-1 sm:py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "border-[#FF6B00] text-white font-semibold"
                      : "border-transparent text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => handleStartScenario(selectedPartner, selectedScenario)}
              className="chrono-btn-primary rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Start Session
            </button>
          </div>
        </div>

        {/* Welcome Marquee Ribbon (YPT Neon Orange accent) */}
        <div
          className="chrono-marquee-wrap overflow-hidden border-t border-[#FF6B00]/25 bg-[#121216] text-[#E4E4E7]"
          role="region"
          aria-label="Welcome announcement"
        >
          <div className="chrono-marquee-track py-2 text-xs sm:text-[12.5px] font-medium tracking-[0.01em]">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center shrink-0 pr-12 gap-8" aria-hidden={dup === 1}>
                {marqueeItems.map((text, idx) => (
                  <span key={`${dup}-${idx}`} className="inline-flex items-center gap-8 whitespace-nowrap">
                    <span className={idx === 0 ? "text-[#FF851B] font-semibold" : "text-[#D4D4D8]"}>
                      {text}
                    </span>
                    <span className="h-1 w-1 rounded-full bg-[#FF6B00] shrink-0" aria-hidden="true" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 sm:px-6 pt-8">
        {view === "partners" && (
          <PartnersView
            partners={PARTNERS}
            onStartScenario={handleStartScenario}
            onOpenDrills={() => setView("shadowing")}
          />
        )}

        {view === "studio" && (
          <LiveStudio
            key={`${selectedPartner.id}-${selectedScenario.id}`}
            partner={selectedPartner}
            scenario={selectedScenario}
            prefs={prefs}
            weakSpots={weakSpots}
            onUpdatePrefs={handleUpdatePrefs}
            onRecordWeakSpots={handleRecordWeakSpots}
            onSaveSentenceNote={handleSaveSentenceNote}
            onSaveHinglishNote={handleUpdateHinglishNote}
            onSessionComplete={handleSessionComplete}
            onBack={() => setView("partners")}
            autoStart={autoStartStudio}
          />
        )}

        {view === "shadowing" && (
          <ShadowingView
            feedbackLanguage={prefs.feedbackLanguage}
            onToggleFeedbackLanguage={(lang) =>
              handleUpdatePrefs({ ...prefs, feedbackLanguage: lang })
            }
            onSaveSentenceNote={handleSaveSentenceNote}
          />
        )}

        {view === "progress" && (
          <ProgressView
            sessions={sessions}
            weakSpots={weakSpots}
            sentenceNotes={sentenceNotes}
            onClearHistory={handleClearHistory}
            onStartPractice={() => handleStartScenario(selectedPartner, selectedScenario)}
          />
        )}
      </main>

      {/* Subtle Dark Brand Footer */}
      <footer className="mt-8 border-t border-[#27272F] bg-[#101014]">
        <div className="mx-auto flex max-w-[1360px] flex-col sm:flex-row items-center justify-between gap-3 px-6 py-5 text-xs text-[#A1A1AA]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-md bg-white px-2 py-1">
              <img
                src="/src/assets/images/mva_logo.png"
                alt="Macro Vision Academy"
                className="h-4 w-auto object-contain"
              />
              <span className="h-3 w-px bg-[#D4D4D8]" aria-hidden="true" />
              <img
                src="/src/assets/images/chronosphere_logo.webp"
                alt="Chronosphere"
                className="h-3 w-auto object-contain"
              />
            </span>
            <span className="font-semibold text-[#FF851B]">Chrono-Fluent</span>
          </div>
          <p className="text-center sm:text-right">
            Created by Chronosphere · Macro Vision Academy, Burhanpur
          </p>
        </div>
      </footer>
    </div>
  );
}
