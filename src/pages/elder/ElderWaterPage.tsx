import React, { useMemo } from "react";
import { Droplets, Plus, CheckCircle2, GlassWater } from "lucide-react";
import { useApp } from "../../contexts/AppContext";
import { useTheme } from "../../contexts/ThemeContext";
import { computeHydrationProgress, getLocalDateKey } from "../../utils/careMetrics";
import { computeCupsProgress } from "../../utils/accessibility";

export function ElderWaterPage() {
  const { overview, selectedElder, logWaterIntake } = useApp();
  const { speakIfEnabled } = useTheme();

  const todayKey = getLocalDateKey();
  const cupMl = selectedElder?.accessibility_cup_ml ?? 250;

  const elderWater = useMemo(
    () => overview.water_logs.filter((w) => !selectedElder || w.elder_id === selectedElder.id),
    [overview.water_logs, selectedElder],
  );

  const hydration = useMemo(
    () => computeHydrationProgress(elderWater, todayKey, selectedElder?.daily_water_goal_ml ?? 2000),
    [elderWater, selectedElder?.daily_water_goal_ml, todayKey],
  );

  const cups = useMemo(
    () => computeCupsProgress(hydration.todayMl, hydration.goalMl, cupMl),
    [cupMl, hydration.goalMl, hydration.todayMl],
  );

  const handleDrinkCup = async () => {
    const ok = await logWaterIntake(cupMl, `1 copo (${cupMl} ml)`);
    if (ok) {
      const nextCount = cups.cupsDrunk + 1;
      speakIfEnabled(
        nextCount >= cups.cupsGoal
          ? "Parabéns! Você completou toda a água combinada para hoje!"
          : `Muito bem! Você já bebeu ${nextCount} ${nextCount === 1 ? "copo" : "copos"} de água hoje.`,
      );
    }
  };

  const waterFillHeight = Math.max(8, Math.min(100, cups.percent));

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[var(--ink)]">
          Beber Água Hoje
        </h1>
        <p className="text-lg text-[var(--ink-2)] mt-1.5">
          Toda vez que beber um copo de água, toque no botão azul grande abaixo.
        </p>
      </div>

      {/* Main Visual Water Glass Card */}
      <section className="cm-tile-2 p-6 sm:p-8 flex flex-col md:flex-row items-center gap-8">
        {/* Custom Accessible SVG Filling Water Glass */}
        <div className="shrink-0 flex flex-col items-center">
          <svg
            viewBox="0 0 120 150"
            className="w-36 h-44"
            role="img"
            aria-label={`Copo de água com ${cups.percent}% da meta de hoje`}
          >
            <defs>
              <clipPath id="elder-glass-clip">
                <path d="M22 18 L98 18 L88 134 C87 140 82 142 76 142 L44 142 C38 142 33 140 32 134 Z" />
              </clipPath>
            </defs>
            {/* Glass background */}
            <path
              d="M22 18 L98 18 L88 134 C87 140 82 142 76 142 L44 142 C38 142 33 140 32 134 Z"
              fill="var(--card)"
              stroke="#1d5fd6"
              strokeWidth="4"
            />
            {/* Dynamic water level */}
            <g clipPath="url(#elder-glass-clip)">
              <rect
                x="15"
                y={142 - (124 * waterFillHeight) / 100}
                width="90"
                height={(124 * waterFillHeight) / 100 + 8}
                fill="#2563eb"
                opacity="0.88"
              />
            </g>
            {/* Outer crisp rim */}
            <path
              d="M22 18 L98 18 L88 134 C87 140 82 142 76 142 L44 142 C38 142 33 140 32 134 Z"
              fill="none"
              stroke="#1d5fd6"
              strokeWidth="4"
            />
          </svg>
        </div>

        <div className="flex-1 text-center md:text-left space-y-4">
          <div>
            <div className="font-display font-extrabold text-4xl sm:text-5xl text-[var(--ink)] tabular-nums">
              {cups.cupsDrunk} de {cups.cupsGoal} copos
            </div>
            <p className="text-lg font-semibold text-[var(--ink-2)] mt-2 leading-relaxed">
              {cups.encouragement}
            </p>
            <p className="text-sm font-mono-num text-[var(--ink-3)] mt-1">
              Total de hoje: {cups.totalMl} ml · 1 copo = {cups.cupMl} ml
            </p>
          </div>

          <button
            type="button"
            onClick={handleDrinkCup}
            className="w-full min-h-[88px] px-7 py-5 rounded-3xl bg-[#1d5fd6] hover:bg-[#164bb0] text-white font-display font-extrabold text-xl sm:text-2xl flex items-center justify-center gap-3 shadow-md active:scale-[0.99] transition-transform cursor-pointer"
          >
            <Plus className="w-8 h-8 shrink-0" />
            <span>BEBI 1 COPO DE ÁGUA</span>
          </button>
        </div>
      </section>

      {/* Visual Row of Cups */}
      <section className="cm-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
            Seus copos de hoje
          </h2>
          {cups.cupsRemaining === 0 ? (
            <span className="inline-flex items-center gap-2 font-bold text-base text-[var(--good)]">
              <CheckCircle2 className="w-6 h-6" />
              Meta concluída!
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-8 gap-3" aria-label="Progresso visual de copos">
          {Array.from({ length: cups.cupsGoal }).map((_, idx) => {
            const filled = idx < cups.cupsDrunk;
            return (
              <div
                key={idx}
                className={`min-h-[72px] rounded-2xl flex flex-col items-center justify-center gap-1 border-2 ${
                  filled
                    ? "bg-[#1d5fd6] text-white border-[#1d5fd6]"
                    : "bg-[var(--card-2)] text-[var(--ink-3)] border-[var(--line)]"
                }`}
              >
                {filled ? <Droplets className="w-7 h-7" /> : <GlassWater className="w-6 h-6" />}
                <span className="text-xs font-bold font-mono-num">{idx + 1}</span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
