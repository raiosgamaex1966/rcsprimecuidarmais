import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Pill,
  Droplets,
  Smile,
  CalendarDays,
  PhoneCall,
  CheckCircle2,
  Clock,
  Volume2,
  ShieldAlert,
} from "lucide-react";
import { useApp } from "../../contexts/AppContext";
import { useTheme } from "../../contexts/ThemeContext";
import {
  buildDailyMedicationSchedule,
  computeHydrationProgress,
  getLocalDateKey,
} from "../../utils/careMetrics";
import {
  buildDaySummarySpeechText,
  computeCupsProgress,
  formatPlainPortugueseDate,
  getNextElderMedication,
  isSpeechSupported,
  speakPortuguese,
} from "../../utils/accessibility";

export function ElderHomePage() {
  const navigate = useNavigate();
  const { overview, selectedElder, recordMedicationDose } = useApp();
  const { speakIfEnabled } = useTheme();

  const todayKey = getLocalDateKey();
  const nowHour = new Date().getHours();
  const nowHHMM = `${String(nowHour).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`;

  const greeting = nowHour < 12 ? "Bom dia" : nowHour < 18 ? "Boa tarde" : "Boa noite";
  const elderFirstName = selectedElder?.full_name.split(" ").slice(0, 2).join(" ") || "você";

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
    () => overview.appointments.filter((a) => (!selectedElder || a.elder_id === selectedElder.id) && a.status === "scheduled"),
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

  const nextMed = useMemo(() => getNextElderMedication(schedule.slots), [schedule.slots]);
  const pendingCount = schedule.pending + schedule.overdue;

  const hydration = useMemo(
    () => computeHydrationProgress(elderWater, todayKey, selectedElder?.daily_water_goal_ml ?? 2000),
    [elderWater, selectedElder?.daily_water_goal_ml, todayKey],
  );
  const cups = useMemo(
    () => computeCupsProgress(hydration.todayMl, hydration.goalMl, selectedElder?.accessibility_cup_ml ?? 250),
    [hydration.goalMl, hydration.todayMl, selectedElder?.accessibility_cup_ml],
  );

  const nextAppt = elderAppointments[0] ?? null;

  const formattedDateRaw = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  const formattedDate = formattedDateRaw.charAt(0).toUpperCase() + formattedDateRaw.slice(1);

  const handleReadSummary = () => {
    speakPortuguese(
      buildDaySummarySpeechText({
        elderFirstName,
        nextMedication: nextMed,
        pendingCount,
        cupsDrunk: cups.cupsDrunk,
        cupsGoal: cups.cupsGoal,
      }),
    );
  };

  const handleQuickTakeNext = async () => {
    if (!nextMed) return;
    const ok = await recordMedicationDose({
      medication_id: nextMed.medication.id,
      scheduled_date: todayKey,
      scheduled_time: nextMed.scheduledTime,
      status: "taken",
    });
    if (ok) {
      speakIfEnabled(`Muito bem! Remédio ${nextMed.medication.name} marcado como tomado.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Warm Human Greeting + 1-Tap Spoken Summary */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-base font-semibold text-[var(--ink-3)]">{formattedDate}</p>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[var(--ink)] leading-tight mt-1">
            {greeting}, {elderFirstName}!
          </h1>
        </div>

        {isSpeechSupported() ? (
          <button
            type="button"
            onClick={handleReadSummary}
            className="min-h-[64px] px-6 rounded-2xl bg-[var(--card)] hover:bg-[var(--card-2)] border-2 border-[var(--line-2)] text-[var(--ink)] font-display font-bold text-lg inline-flex items-center justify-center gap-3 shadow-sm cursor-pointer shrink-0"
          >
            <Volume2 className="w-7 h-7 text-[var(--accent)] shrink-0" />
            <span>Ouvir meu dia</span>
          </button>
        ) : null}
      </section>

      {/* Focal Anchor: Next Medication Spotlight (1-Tap Action) */}
      <section aria-label="Próximo remédio de hoje">
        {nextMed ? (
          <div className="cm-card p-6 sm:p-7 border-2 border-[var(--accent)]/40 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2.5 text-lg font-bold text-[var(--accent)]">
                <Clock className="w-6 h-6 shrink-0" />
                <span>
                  {nextMed.status === "overdue" ? "Hora de tomar seu remédio" : "Seu próximo remédio"}
                </span>
              </div>
              <div className="font-mono-num font-extrabold text-2xl sm:text-3xl px-4 py-1.5 rounded-2xl bg-[var(--accent)] text-white">
                {nextMed.scheduledTime}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
              {nextMed.medication.photo_url ? (
                <img
                  src={nextMed.medication.photo_url}
                  alt={`Foto da caixa de ${nextMed.medication.name}`}
                  referrerPolicy="no-referrer"
                  className="w-24 h-24 rounded-2xl object-cover border-2 border-[var(--line)] shrink-0"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-[var(--tile-1)] flex items-center justify-center shrink-0">
                  <Pill className="w-11 h-11 text-[var(--accent)]" />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[var(--ink)] leading-snug">
                  {nextMed.medication.name}
                </h2>
                <p className="text-lg font-semibold text-[var(--ink-2)]">{nextMed.medication.dosage}</p>
                {nextMed.medication.instructions ? (
                  <p className="text-base text-[var(--ink-3)] leading-relaxed">
                    {nextMed.medication.instructions}
                  </p>
                ) : null}
              </div>
            </div>

            <button
              type="button"
              onClick={handleQuickTakeNext}
              className="w-full min-h-[78px] px-6 py-4 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-extrabold text-xl sm:text-2xl flex items-center justify-center gap-3 shadow-md active:scale-[0.99] transition-transform cursor-pointer"
            >
              <CheckCircle2 className="w-8 h-8 shrink-0" />
              <span>JÁ TOMEI ESTE REMÉDIO</span>
            </button>
          </div>
        ) : (
          <div className="cm-tile-1 p-6 sm:p-7 flex items-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-2xl text-[var(--ink)]">
                Todos os remédios de hoje já foram tomados!
              </h2>
              <p className="text-lg text-[var(--ink-2)] mt-1">
                Parabéns! Sua família já pode ver que está tudo em dia.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 4 Giant Visual Navigation Tiles (Big Icons, Plain Words, Zero Jargon) */}
      <section aria-label="Atividades do dia" className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <button
          type="button"
          onClick={() => navigate("/idoso/remedios")}
          className="cm-tile-1 text-left p-6 min-h-[150px] flex items-center gap-5 border-2 border-transparent hover:border-[var(--accent)] transition-colors cursor-pointer"
        >
          <div className="w-18 h-18 rounded-3xl bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
            <Pill className="w-10 h-10" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-extrabold text-2xl text-[var(--ink)] leading-tight">
              Meus Remédios
            </div>
            <div className="text-lg font-semibold text-[var(--ink-2)] mt-1.5">
              {pendingCount > 0
                ? `Faltam ${pendingCount} ${pendingCount === 1 ? "remédio" : "remédios"} hoje`
                : "Todos tomados hoje"}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/idoso/agua")}
          className="cm-tile-2 text-left p-6 min-h-[150px] flex items-center gap-5 border-2 border-transparent hover:border-[var(--info)] transition-colors cursor-pointer"
        >
          <div className="w-18 h-18 rounded-3xl bg-[#1d5fd6] text-white flex items-center justify-center shrink-0">
            <Droplets className="w-10 h-10" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-extrabold text-2xl text-[var(--ink)] leading-tight">
              Beber Água
            </div>
            <div className="text-lg font-semibold text-[var(--ink-2)] mt-1.5">
              {cups.cupsDrunk} de {cups.cupsGoal} copos hoje
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/idoso/como-estou")}
          className="cm-tile-3 text-left p-6 min-h-[150px] flex items-center gap-5 border-2 border-transparent hover:border-[var(--warn)] transition-colors cursor-pointer"
        >
          <div className="w-18 h-18 rounded-3xl bg-[#b86814] text-white flex items-center justify-center shrink-0">
            <Smile className="w-10 h-10" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-extrabold text-2xl text-[var(--ink)] leading-tight">
              Como Estou Hoje
            </div>
            <div className="text-lg font-semibold text-[var(--ink-2)] mt-1.5">
              Avisar a família como me sinto
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigate("/idoso/consultas")}
          className="cm-card text-left p-6 min-h-[150px] flex items-center gap-5 border-2 border-[var(--line-2)] hover:border-[var(--accent)] transition-colors cursor-pointer"
        >
          <div className="w-18 h-18 rounded-3xl bg-[var(--noir)] text-[var(--noir-ink)] flex items-center justify-center shrink-0">
            <CalendarDays className="w-10 h-10" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-extrabold text-2xl text-[var(--ink)] leading-tight">
              Minhas Consultas
            </div>
            <div className="text-base font-semibold text-[var(--ink-2)] mt-1.5 leading-snug">
              {nextAppt
                ? `${nextAppt.specialty} · ${formatPlainPortugueseDate(nextAppt.appointment_at).split(",")[0]}`
                : "Nenhuma consulta marcada"}
            </div>
          </div>
        </button>
      </section>

      {/* Always Prominent Giant Emergency Button */}
      <section aria-label="Botão de emergência">
        <button
          type="button"
          onClick={() => navigate("/idoso/ajuda")}
          className="w-full min-h-[96px] p-6 rounded-3xl bg-[#c92a2a] hover:bg-[#a61e1e] text-white flex items-center justify-between gap-4 shadow-md active:scale-[0.99] transition-transform cursor-pointer"
        >
          <div className="flex items-center gap-4 text-left">
            <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-10 h-10 text-white" />
            </div>
            <div>
              <div className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">
                PEDIR AJUDA / EMERGÊNCIA
              </div>
              <div className="text-base sm:text-lg text-white/95 font-medium mt-1">
                Ligar para a Família · SAMU 192 · Bombeiros 193
              </div>
            </div>
          </div>
          <PhoneCall className="w-9 h-9 text-white shrink-0 hidden sm:block" />
        </button>
      </section>
    </div>
  );
}
