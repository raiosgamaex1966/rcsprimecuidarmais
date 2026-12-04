import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { MOTION_DURATION, MOTION_EASE, MOTION_STAGGER, q } from "../motion/motion.config";
import type { DailySeriesPoint } from "../utils/careMetrics";

/**
 * Editorial tabular-nums KPI counter animated smoothly via GSAP proxy without layout shift.
 */
export function AnimatedKpiCounter({
  value,
  suffix = "",
  prefix = "",
  className = "",
}: {
  value: number;
  suffix?: string;
  prefix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const proxy = { v: prevRef.current };
    const tween = gsap.to(proxy, {
      v: value,
      duration: q(MOTION_DURATION.counter),
      ease: MOTION_EASE.uiOut,
      onUpdate: () => setDisplay(Math.round(proxy.v)),
    });
    prevRef.current = value;
    return () => {
      tween.kill();
    };
  }, [value]);

  const formatted = `${prefix}${display.toLocaleString("pt-BR")}${suffix}`;
  const ghost = `${prefix}${Math.round(value).toLocaleString("pt-BR")}${suffix}`;

  return (
    <span className={`inline-grid font-mono-num tabular-nums ${className}`}>
      <span className="col-start-1 row-start-1 invisible select-none" aria-hidden="true">
        {ghost}
      </span>
      <span className="col-start-1 row-start-1">{formatted}</span>
    </span>
  );
}

/**
 * Native SVG + GSAP interactive weekly chart (zero heavy chart libraries)
 * Switches smoothly between Medication Adherence (%) and Water Intake (ml) with Goal benchmark line.
 */
export function WeeklyAdherenceHydrationChart({
  series,
  waterGoalMl,
}: {
  series: DailySeriesPoint[];
  waterGoalMl: number;
}) {
  const [metric, setMetric] = useState<"adherence" | "water">("adherence");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const chartRef = useRef<SVGSVGElement | null>(null);

  const width = 680;
  const height = 230;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal =
    metric === "adherence"
      ? 100
      : Math.max(waterGoalMl * 1.15, ...series.map((s) => s.waterMl), 2000);

  const targetVal = metric === "adherence" ? 85 : waterGoalMl;
  const targetY = padTop + plotH - (targetVal / maxVal) * plotH;

  useEffect(() => {
    const svg = chartRef.current;
    if (!svg) return;
    const ctx = gsap.context(() => {
      const bars = svg.querySelectorAll(".cm-chart-bar");
      gsap.fromTo(
        bars,
        { scaleY: 0, transformOrigin: "50% 100%" },
        {
          scaleY: 1,
          duration: q(MOTION_DURATION.barEnter),
          ease: MOTION_EASE.archOut,
          stagger: q(MOTION_STAGGER.barCol),
          clearProps: "transform",
        },
      );
    }, svg);
    return () => ctx.revert();
  }, [metric, series]);

  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : series[series.length - 1];

  return (
    <div className="cm-card p-5 md:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h3 className="font-display font-bold text-xl text-[var(--ink)]">
            Evolução dos Últimos 7 Dias
          </h3>
          <p className="text-sm text-[var(--ink-3)] mt-0.5">
            {metric === "adherence"
              ? "Percentual de doses de medicamentos tomadas no dia (meta 85%)"
              : `Consumo diário de água comparado à meta de ${waterGoalMl.toLocaleString("pt-BR")} ml`}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--card-2)] self-start">
          <button
            type="button"
            onClick={() => setMetric("adherence")}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              metric === "adherence"
                ? "bg-[var(--card)] text-[var(--ink)] shadow-sm"
                : "text-[var(--ink-3)] hover:text-[var(--ink)]"
            }`}
          >
            Medicamentos (%)
          </button>
          <button
            type="button"
            onClick={() => setMetric("water")}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              metric === "water"
                ? "bg-[var(--card)] text-[var(--ink)] shadow-sm"
                : "text-[var(--ink-3)] hover:text-[var(--ink)]"
            }`}
          >
            Água (ml)
          </button>
        </div>
      </div>

      {activePoint ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-[var(--card-2)] mb-4 text-sm">
          <span className="font-semibold text-[var(--ink)]">{activePoint.label}</span>
          <div className="flex items-center gap-4 font-mono-num tabular-nums text-[var(--ink-2)]">
            <span>
              Doses: <strong className="text-[var(--ink)]">{activePoint.dosesTaken}/{activePoint.dosesExpected}</strong> ({activePoint.adherencePct}%)
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Água: <strong className="text-[var(--info)]">{activePoint.waterMl.toLocaleString("pt-BR")} ml</strong>
            </span>
          </div>
        </div>
      ) : null}

      <div className="w-full overflow-x-auto">
        <svg
          ref={chartRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[460px]"
          role="img"
          aria-label="Gráfico semanal de adesão medicamentosa e hidratação"
        >
          {/* Horizontal grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + plotH * (1 - ratio);
            const valLabel =
              metric === "adherence"
                ? `${Math.round(maxVal * ratio)}%`
                : `${Math.round((maxVal * ratio) / 100) * 100}`;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={y}
                  y2={y}
                  stroke="var(--line)"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--ink-3)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {valLabel}
                </text>
              </g>
            );
          })}

          {/* Ghost benchmark target line */}
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={targetY}
            y2={targetY}
            stroke={metric === "adherence" ? "var(--accent)" : "var(--info)"}
            strokeWidth="1.5"
            strokeDasharray="5 5"
            opacity="0.7"
          />

          {/* Bars */}
          {series.map((pt, idx) => {
            const slotW = plotW / Math.max(1, series.length);
            const barW = Math.min(46, slotW * 0.56);
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const rawVal = metric === "adherence" ? pt.adherencePct : pt.waterMl;
            const barH = Math.max(4, (rawVal / maxVal) * plotH);
            const y = padTop + plotH - barH;
            const isHovered = hoveredIdx === idx;
            const fillColor =
              metric === "adherence"
                ? rawVal >= 85
                  ? "var(--accent)"
                  : rawVal >= 60
                    ? "var(--warn)"
                    : "var(--bad)"
                : rawVal >= waterGoalMl
                  ? "var(--info)"
                  : "var(--accent)";

            return (
              <g
                key={pt.dateKey}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {/* Ghost full-height track */}
                <rect
                  x={x}
                  y={padTop}
                  width={barW}
                  height={plotH}
                  rx="8"
                  fill="var(--card-2)"
                  opacity={isHovered ? 0.95 : 0.55}
                />
                {/* Value bar */}
                <rect
                  className="cm-chart-bar"
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx="8"
                  fill={fillColor}
                  opacity={isHovered ? 1 : 0.88}
                />
                <text
                  x={x + barW / 2}
                  y={height - 12}
                  textAnchor="middle"
                  fill={isHovered ? "var(--ink)" : "var(--ink-3)"}
                  fontSize="11.5"
                  fontWeight={isHovered ? "700" : "500"}
                  fontFamily="var(--font-sans)"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
