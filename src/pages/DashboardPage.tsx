import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  Droplets,
  CalendarClock,
  AlertTriangle,
  Plus,
  ClipboardList,
  ArrowRight,
} from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { EmergencyActionStrip } from "../components/EmergencyActionStrip";
import { AnimatedKpiCounter, WeeklyAdherenceHydrationChart } from "../components/EditorialCharts";
import {
  buildDailyMedicationSchedule,
  buildWeeklyCareSeries,
  computeHydrationProgress,
  getLocalDateKey,
} from "../utils/careMetrics";

export function DashboardPage() {
  const navigate = useNavigate();
  const { overview, selectedElder, recordMedicationDose, logWaterIntake } = useApp();

  const todayKey = getLocalDateKey();
  const nowHHMM = `${String(new Date().getHours()).padStart(2, "0")}:${String(
    new Date().getMinutes(),
  ).padStart(2, "0")}`;

  const elderMeds = useMemo(
    () => overview.medications.filter((m) => !selectedElder || m.elder_id === selectedElder.id),
    [overview.medications, selectedElder],
  );

  const elderLogs = useMemo(
    () => overview.medication_logs.filter((l) => !selectedElder || l.elder_id === selectedElder.id),
    [overview.medication_logs, selectedElder],
  );

  const elderWater = useMemo(
    () => overview.water_logs.filter((w) => !selectedElder || w.elder_id === selectedElder.id),
    [overview.water_logs, selectedElder],
  );

  const elderAppointments = useMemo(
    () => overview.appointments.filter((a) => !selectedElder || a.elder_id === selectedElder.id),
    [overview.appointments, selectedElder],
  );

  const schedule = useMemo(
    () =>
      buildDailyMedicationSchedule({
        medications: elderMeds,
        logs: elderLogs,
        dateKey: todayKey,
        nowTimeHHMM: nowHHMM,
      }),
    [elderLogs, elderMeds, nowHHMM, todayKey],
  );

  const hydration = useMemo(
    () => computeHydrationProgress(elderWater, todayKey, selectedElder?.daily_water_goal_ml ?? 2000),
    [elderWater, selectedElder?.daily_water_goal_ml, todayKey],
  );

  const weeklySeries = useMemo(
    () =>
      buildWeeklyCareSeries({
        medications: elderMeds,
        medicationLogs: elderLogs,
        waterLogs: elderWater,
        days: 7,
      }),
    [elderLogs, elderMeds, elderWater],
  );

  const nextAppt = useMemo(
    () => elderAppointments.find((a) => a.status === "scheduled") ?? null,
    [elderAppointments],
  );

  const lowStockMeds = useMemo(
    () => elderMeds.filter((m) => m.is_active && m.stock_quantity <= m.stock_alert_threshold),
    [elderMeds],
  );

  const formattedTodayRaw = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  const formattedToday = formattedTodayRaw.charAt(0).toUpperCase() + formattedTodayRaw.slice(1);

  return (
    <div className="space-y-6">
      {/* Editorial Greeting Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[var(--ink-3)]">{formattedToday}</p>
          <h1 className="font-display font-bold text-3xl md:text-4xl text-[var(--ink)] tracking-tight mt-1">
            {selectedElder ? `Cuidado de ${selectedElder.full_name}` : "Painel de Cuidado Diário"}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => navigate("/tutor/relatorios")}
          className="inline-flex items-center justify-center gap-2.5 min-h-[52px] px-5 py-3 rounded-2xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line-2)] text-[var(--ink)] font-semibold text-base whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <ClipboardList className="w-5 h-5 text-[var(--accent)]" />
          <span>Relatório p/ Consulta</span>
        </button>
      </div>

      {/* Prominent Senior-Friendly Emergency Buttons */}
      <EmergencyActionStrip />

      {/* 4 Editorial KPI Cards (1 Noir Protagonist + 3 Soft Pastel Tiles) */}
      <section aria-label="Resumo do dia" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Protagonist Noir Card: Medication Adherence */}
        <div className="cm-card-noir p-5 md:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--noir-muted)]">
              Remédios tomados hoje
            </span>
            <CheckCircle2 className="w-5 h-5 text-[#4fd1a5]" />
          </div>
          <div>
            <div className="font-display font-bold text-4xl leading-none">
              <AnimatedKpiCounter value={schedule.adherencePercent} suffix="%" />
            </div>
            <p className="text-sm text-[var(--noir-muted)] mt-2 font-mono-num">
              {schedule.taken} de {schedule.total} doses confirmadas
              {schedule.overdue > 0 ? ` · ${schedule.overdue} em atraso` : ""}
            </p>
          </div>
        </div>

        {/* Tile 2: Hydration */}
        <div className="cm-tile-2 p-5 md:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--ink-2)]">Água hoje</span>
            <Droplets className="w-5 h-5 text-[var(--info)]" />
          </div>
          <div>
            <div className="font-display font-bold text-3xl md:text-4xl text-[var(--ink)] leading-none">
              <AnimatedKpiCounter value={hydration.todayMl} suffix=" ml" />
            </div>
            <p className="text-sm text-[var(--ink-2)] mt-2 font-mono-num">
              {hydration.percent}% da meta ({hydration.goalMl} ml)
            </p>
          </div>
        </div>

        {/* Tile 3: Next Appointment */}
        <div className="cm-tile-3 p-5 md:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--ink-2)]">Próxima consulta</span>
            <CalendarClock className="w-5 h-5 text-[var(--warn)]" />
          </div>
          <div>
            {nextAppt ? (
              <>
                <div className="font-display font-bold text-xl text-[var(--ink)] leading-snug truncate">
                  {nextAppt.specialty}
                </div>
                <p className="text-sm text-[var(--ink-2)] mt-1.5 font-mono-num">
                  {new Date(nextAppt.appointment_at).toLocaleDateString("pt-BR", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}{" "}
                  · {nextAppt.doctor_name}
                </p>
              </>
            ) : (
              <p className="text-base text-[var(--ink-2)] font-semibold">Nenhuma consulta pendente</p>
            )}
          </div>
        </div>

        {/* Tile 4: Stock & Alerts */}
        <div className="cm-tile-4 p-5 md:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--ink-2)]">Atenção no estoque</span>
            <AlertTriangle className="w-5 h-5 text-[var(--bad)]" />
          </div>
          <div>
            <div className="font-display font-bold text-3xl md:text-4xl text-[var(--ink)] leading-none">
              <AnimatedKpiCounter value={lowStockMeds.length} />
            </div>
            <p className="text-sm text-[var(--ink-2)] mt-2 truncate">
              {lowStockMeds.length > 0
                ? `${lowStockMeds[0].name} (${lowStockMeds[0].stock_quantity} un.)`
                : "Todos os medicamentos com estoque bom"}
            </p>
          </div>
        </div>
      </section>

      {/* Main Action Grid: Today's Medications + Quick Hydration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols: Today's Medication Check-in List */}
        <section className="lg:col-span-7 cm-card p-5 md:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
                Horários de Hoje
              </h2>
              <p className="text-sm md:text-base text-[var(--ink-3)]">
                Toque no botão verde assim que o remédio for tomado
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/tutor/medicamentos")}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              <span>Ver todos</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {schedule.slots.length === 0 ? (
            <div className="cm-card-subtle p-6 text-center space-y-3">
              <p className="text-base text-[var(--ink-2)]">
                Nenhum medicamento ativo cadastrado para hoje.
              </p>
              <button
                type="button"
                onClick={() => navigate("/tutor/medicamentos")}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[var(--accent)] text-white font-semibold cursor-pointer"
              >
                Cadastrar primeiro medicamento
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {schedule.slots.map((slot) => {
                const isTaken = slot.status === "taken";
                const isOverdue = slot.status === "overdue";
                const isSkipped = slot.status === "skipped";

                return (
                  <div
                    key={slot.key}
                    className={`p-4 md:p-5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                      isTaken
                        ? "bg-[var(--good-soft)] border-[var(--good)]/25"
                        : isOverdue
                          ? "bg-[var(--bad-soft)] border-[var(--bad)]/35"
                          : "bg-[var(--card-2)] border-[var(--line)]"
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`px-3 py-2 rounded-xl font-mono-num font-bold text-lg shrink-0 ${
                          isTaken
                            ? "bg-[var(--good)] text-white"
                            : isOverdue
                              ? "bg-[var(--bad)] text-white"
                              : "bg-[var(--card)] text-[var(--ink)] border border-[var(--line-2)]"
                        }`}
                      >
                        {slot.scheduledTime}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-lg md:text-xl text-[var(--ink)] leading-tight">
                          {slot.medication.name}
                        </h3>
                        <p className="text-sm md:text-base text-[var(--ink-2)] mt-0.5">
                          {slot.medication.dosage} · {slot.medication.instructions || slot.medication.frequency_label}
                        </p>
                        {isTaken && slot.log ? (
                          <p className="text-sm font-semibold text-[var(--good)] mt-1">
                            Confirmado às{" "}
                            {new Date(slot.log.taken_at).toLocaleTimeString("pt-BR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            por {slot.log.recorded_by_name}
                          </p>
                        ) : isOverdue ? (
                          <p className="text-sm font-bold text-[var(--bad)] mt-1 flex items-center gap-1.5">
                            <Clock className="w-4 h-4 shrink-0" />
                            <span>Horário já passou — confirme se já tomou</span>
                          </p>
                        ) : isSkipped ? (
                          <p className="text-sm font-semibold text-[var(--warn)] mt-1">
                            Marcado como pulado hoje
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!isTaken ? (
                        <button
                          type="button"
                          onClick={() =>
                            recordMedicationDose({
                              medication_id: slot.medication.id,
                              scheduled_date: slot.scheduledDate,
                              scheduled_time: slot.scheduledTime,
                              status: "taken",
                            })
                          }
                          aria-label={`Confirmar ${slot.medication.name} das ${slot.scheduledTime}`}
                          className="w-full sm:w-auto min-h-[54px] px-5 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-5 h-5" />
                          <span>Tomei Agora</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[var(--good)] font-bold text-base px-3 py-2">
                          <CheckCircle2 className="w-5 h-5" />
                          Tomado
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right 5 cols: Quick Hydration Widget */}
        <section className="lg:col-span-5 cm-card p-5 md:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
                Beber Água Hoje
              </h2>
              <p className="text-sm md:text-base text-[var(--ink-3)]">
                Meta diária: <strong className="font-mono-num text-[var(--ink)]">{hydration.goalMl} ml</strong>
              </p>
            </div>
            <Droplets className="w-7 h-7 text-[var(--info)] shrink-0" />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between font-mono-num">
              <span className="font-display font-bold text-3xl text-[var(--info)]">
                {hydration.todayMl.toLocaleString("pt-BR")} ml
              </span>
              <span className="text-base font-semibold text-[var(--ink-2)]">
                {hydration.percent}% concluído
              </span>
            </div>
            <div className="w-full h-5 rounded-full bg-[var(--card-2)] overflow-hidden p-1">
              <div
                style={{ width: `${hydration.percent}%` }}
                className="h-full rounded-full bg-[var(--info)] transition-[width] duration-500 ease-out"
              />
            </div>
            <p className="text-sm text-[var(--ink-3)]">
              {hydration.remainingMl > 0
                ? `Faltam ${hydration.remainingMl.toLocaleString("pt-BR")} ml para completar a meta de hoje.`
                : "Parabéns! Meta de hidratação diária alcançada."}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { ml: 200, label: "Copo 200 ml" },
              { ml: 250, label: "Copo 250 ml" },
              { ml: 500, label: "Garrafa 500 ml" },
            ].map((opt) => (
              <button
                key={opt.ml}
                type="button"
                onClick={() => logWaterIntake(opt.ml, opt.label)}
                className="min-h-[60px] px-4 py-3 rounded-2xl bg-[var(--info-soft)] hover:bg-[var(--info)] text-[var(--info)] hover:text-white font-display font-bold text-base flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5 shrink-0" />
                <span>{opt.ml} ml</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => navigate("/tutor/hidratacao")}
            className="w-full min-h-[48px] rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] font-semibold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Ver histórico de água e bem-estar</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      </div>

      {/* Interactive Weekly SVG Chart */}
      <WeeklyAdherenceHydrationChart
        series={weeklySeries}
        waterGoalMl={selectedElder?.daily_water_goal_ml ?? 2000}
      />
    </div>
  );
}
