import { useState } from "react";
import { ArrowRight, Mic, Volume2 } from "lucide-react";
import type { Partner, Scenario } from "../types.ts";
import { PartnerAvatar3D } from "./PartnerAvatar3D.tsx";

interface PartnersViewProps {
  partners: Partner[];
  onStartScenario: (partner: Partner, scenario: Scenario) => void;
  onOpenDrills: () => void;
}

export function PartnersView({
  partners,
  onStartScenario,
  onOpenDrills,
}: PartnersViewProps) {
  const [heroPartnerId, setHeroPartnerId] = useState<string>(partners[1]?.id ?? partners[0].id);
  const [previewBurst, setPreviewBurst] = useState(0);
  const [failedPortraits, setFailedPortraits] = useState<Record<string, boolean>>({});
  const [levelFilter, setLevelFilter] = useState<"All" | "B1–B2" | "B2" | "C1">("All");

  const heroPartner =
    partners.find((p) => p.id === heroPartnerId) ?? partners[0];

  const filteredPartners = partners.map((partner) => ({
    ...partner,
    scenarios:
      levelFilter === "All"
        ? partner.scenarios
        : partner.scenarios.filter((s) => s.level.includes(levelFilter)),
  }));

  const handleSelectHeroPartner = (id: string) => {
    setHeroPartnerId(id);
    setPreviewBurst((n) => n + 1);
  };

  return (
    <div className="space-y-20 pb-16">
      {/* YPT Dark Hero Split + Live Anime Preview Stage */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch pt-2 sm:pt-4">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#FF851B]">
            <span>By Chronosphere</span>
            <span className="h-1 w-1 rounded-full bg-[#FF6B00]" aria-hidden="true" />
            <span className="text-[#A1A1AA]">Macro Vision Academy, Burhanpur</span>
          </div>

          <h1
            className="font-display font-medium tracking-[-0.025em] text-white leading-[1.06]"
            style={{ fontSize: "clamp(2.35rem, 4.1vw, 3.55rem)" }}
          >
            Speak English out loud—{" "}
            <span className="chrono-wordmark-gradient">without the hesitation.</span>
          </h1>

          <p className="text-base text-[#A1A1AA] leading-relaxed max-w-[54ch]">
            Welcome to <strong className="font-semibold text-white">Chrono-Fluent</strong>.
            Made for anyone who struggles with spoken English—have relaxed conversations, get
            gentle grammar fixes, and build real confidence at your own pace.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => onStartScenario(heroPartner, heroPartner.scenarios[0])}
              className="chrono-btn-primary inline-flex items-center gap-2 rounded-lg px-6 py-3 text-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              Start with {heroPartner.name.split(" ")[0]}
            </button>
            <button
              type="button"
              onClick={onOpenDrills}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#27272F] bg-[#141418] px-4 py-3 text-sm font-medium text-[#E4E4E7] transition-colors hover:border-[#FF6B00]/60 hover:bg-[#1C1C22] cursor-pointer whitespace-nowrap"
            >
              Hinglish to English drills
              <ArrowRight className="h-4 w-4 text-[#FF851B]" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Live Anime Stage Preview Card */}
        <div className="lg:col-span-6">
          <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#27272F] bg-[#141418] shadow-[0_24px_60px_-24px_rgba(255,107,0,0.22)]">
            <div className="flex items-center justify-between gap-2 border-b border-[#27272F] bg-[#101014] px-4 py-2.5">
              <div
                role="tablist"
                aria-label="Preview speaking partner"
                className="flex items-center gap-1 overflow-x-auto no-scrollbar"
              >
                {partners.map((p) => {
                  const active = p.id === heroPartner.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectHeroPartner(p.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? "bg-[#FF6B00] text-[#0B0B0D] font-semibold"
                          : "text-[#A1A1AA] hover:bg-[#1C1C22] hover:text-white"
                      }`}
                    >
                      {p.name.split(" ")[0]}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setPreviewBurst((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#FF6B00]/40 bg-[#FF6B00]/10 px-2.5 py-1 text-[11px] font-medium text-[#FF851B] transition-colors hover:bg-[#FF6B00]/20 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Preview
              </button>
            </div>

            <div className="relative h-[320px] sm:h-[360px] lg:flex-1 lg:min-h-[360px] w-full">
              <PartnerAvatar3D
                partnerId={heroPartner.id}
                partnerName={heroPartner.name}
                fallbackImage={heroPartner.image}
                previewBurstTrigger={previewBurst}
                interactive
                className="h-full w-full"
              />
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[#27272F] bg-[#101014] px-5 py-3 text-white">
              <div className="min-w-0">
                <p className="font-display text-base font-medium leading-tight truncate">
                  {heroPartner.name}
                </p>
                <p className="text-xs text-[#A1A1AA] truncate mt-0.5">
                  {heroPartner.accent} · {heroPartner.role} · {heroPartner.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onStartScenario(heroPartner, heroPartner.scenarios[0])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF851B] hover:text-[#FFA45C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Enter studio
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 rounded-2xl border border-[#27272F] bg-[#141418] px-7 py-8">
        <div>
          <p className="text-xs font-mono font-semibold text-[#FF6B00] mb-1.5">01</p>
          <p className="text-sm font-semibold text-white">Natural conversations</p>
          <p className="text-sm text-[#A1A1AA] mt-1.5 leading-relaxed">
            Talk at your own pace about daily life, ideas, hobbies, work, or anything on your mind.
          </p>
        </div>
        <div>
          <p className="text-xs font-mono font-semibold text-[#FF6B00] mb-1.5">02</p>
          <p className="text-sm font-semibold text-white">Everyday grammar fixed</p>
          <p className="text-sm text-[#A1A1AA] mt-1.5 leading-relaxed">
            Catches &ldquo;from two days&rdquo;, &ldquo;am having a doubt&rdquo;, &ldquo;return back&rdquo;, &ldquo;myself&rdquo;, and tense slips gently.
          </p>
        </div>
        <div>
          <p className="text-xs font-mono font-semibold text-[#FF6B00] mb-1.5">03</p>
          <p className="text-sm font-semibold text-white">Saved session notes</p>
          <p className="text-sm text-[#A1A1AA] mt-1.5 leading-relaxed">
            Keep speaking without interruption, then review clearer ways to phrase things in your notebook.
          </p>
        </div>
        <div>
          <p className="text-xs font-mono font-semibold text-[#FF6B00] mb-1.5">04</p>
          <p className="text-sm font-semibold text-white">English or Hinglish</p>
          <p className="text-sm text-[#A1A1AA] mt-1.5 leading-relaxed">
            Switch any tip or reply into casual Roman Hinglish whenever you need a quicker nudge.
          </p>
        </div>
      </section>

      {/* Partner Directory */}
      <section className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-3xl font-medium tracking-tight text-white">
              Conversation partners
            </h2>
            <p className="text-sm text-[#A1A1AA]">
              Pick a voice, accent, and topic to start talking.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter scenarios by level"
            className="inline-flex items-center gap-1 rounded-lg border border-[#27272F] bg-[#141418] p-1 self-start sm:self-auto"
          >
            {(["All", "B1–B2", "B2", "C1"] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                role="tab"
                aria-selected={levelFilter === lvl}
                onClick={() => setLevelFilter(lvl)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  levelFilter === lvl
                    ? "bg-[#FF6B00] text-[#0B0B0D] font-semibold"
                    : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                {lvl === "All" ? "All levels" : lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredPartners.map((partner) => (
            <article
              key={partner.id}
              className="chrono-card-lift flex flex-col overflow-hidden rounded-2xl border border-[#27272F] bg-[#141418]"
            >
              <div
                className="h-0.5 w-full bg-gradient-to-r from-[#FF6B00] via-[#FF851B] to-transparent"
                aria-hidden="true"
              />

              <div className="aspect-[3/4] w-full overflow-hidden bg-[#1C1C22]">
                {!failedPortraits[partner.id] ? (
                  <img
                    src={partner.image}
                    alt={`${partner.name}, ${partner.role} in ${partner.location}`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedPortraits((prev) => ({ ...prev, [partner.id]: true }))
                    }
                    className="h-full w-full object-cover object-top transition-transform duration-500 hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#1C1C22]">
                    <span className="font-display text-3xl text-[#FF851B]">
                      {partner.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs font-medium text-[#FF851B]">
                  {partner.accent} · {partner.location}
                </p>
                <h3 className="font-display text-xl font-medium text-white mt-1">
                  {partner.name}
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">{partner.role}</p>
                <p className="text-sm text-[#A1A1AA] leading-relaxed mt-3 flex-1">
                  {partner.bio}
                </p>

                <div className="mt-5 pt-4 border-t border-[#27272F] space-y-2">
                  {partner.scenarios.length > 0 ? (
                    partner.scenarios.map((scenario) => (
                      <button
                        key={scenario.id}
                        type="button"
                        onClick={() => onStartScenario(partner, scenario)}
                        className="group flex w-full items-center justify-between gap-2 rounded-lg py-2 px-2.5 text-left transition-colors hover:bg-[#1C1C22] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">
                            {scenario.title}
                          </p>
                          <p className="text-xs text-[#71717A] truncate">
                            {scenario.focusTag} · {scenario.level}
                          </p>
                        </div>
                        <ArrowRight
                          className="h-4 w-4 shrink-0 text-[#71717A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#FF6B00]"
                          aria-hidden="true"
                        />
                      </button>
                    ))
                  ) : (
                    <p className="text-xs text-[#71717A] py-2">
                      No scenarios match {levelFilter} for {partner.name}.
                    </p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
