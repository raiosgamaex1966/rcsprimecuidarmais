import React, { useMemo } from "react";
import { Sunrise, Sun, Moon, Pill, CheckCircle2, Volume2, Clock } from "lucide-react";
import { useApp } from "../../contexts/AppContext";
import { useTheme } from "../../contexts/ThemeContext";
import { buildDailyMedicationSchedule, getLocalDateKey } from "../../utils/careMetrics";
import {
  buildMedicationSpeechText,
  groupScheduleByPeriod,
  isSpeechSupported,
  speakPortuguese,
  type DayPeriodKey,
} from "../../utils/accessibility";

const PERIOD_ICON: Record<DayPeriodKey, React.ComponentType<{ className?: string }>> = {
  manha: Sunrise,
  tarde: Sun,
  noite: Moon,
};

export function ElderMedicationsPage() {
  const { overview, selectedElder, recordMedicationDose } = useApp();
  const { speakIfEnabled } = useTheme();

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

  const groups = useMemo(() => groupScheduleByPeriod(schedule.slots), [schedule.slots]);

  const handleTake = async (medId: string, medName: string, time: string) => {
    const ok = await recordMedicationDose({
      medication_id: medId,
      scheduled_date: todayKey,
      scheduled_time: time,
      status: "taken",
    });
    if (ok) {
      speakIfEnabled(`Pronto! Remédio ${medName} das ${time} marcado como tomado.`);
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[var(--ink)]">
          Meus Remédios de Hoje
        </h1>
        <p className="text-lg text-[var(--ink-2)] mt-1.5">
          Toque no botão verde grande assim que tomar cada remédio.
        </p>
      </div>

      {/* Simple visual progress banner */}
      <div className="cm-tile-1 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <CheckCircle2 className="w-9 h-9 text-[var(--accent)] shrink-0" />
          <div className="font-display font-bold text-xl sm:text-2xl text-[var(--ink)]">
            Você tomou {schedule.taken} de {schedule.total} remédios hoje
          </div>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="cm-card p-8 text-center space-y-2">
          <Pill className="w-12 h-12 mx-auto text-[var(--accent)]" />
          <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
            Nenhum remédio cadastrado para hoje
          </h2>
          <p className="text-lg text-[var(--ink-2)]">
            Peça ao seu familiar ou cuidador para cadastrar seus horários na Área do Tutor.
          </p>
        </div>
      ) : (
        groups.map((group) => {
          const PeriodIcon = PERIOD_ICON[group.key];
          return (
            <section key={group.key} aria-label={`Remédios da ${group.title}`} className="space-y-4">
              <div className="flex items-center gap-3 pb-2 border-b-2 border-[var(--line)]">
                <div className="w-12 h-12 rounded-2xl bg-[var(--card-2)] flex items-center justify-center text-[var(--accent)] shrink-0">
                  <PeriodIcon className="w-7 h-7" />
                </div>
                <div>
                  <h2 className="font-display font-extrabold text-2xl text-[var(--ink)] leading-tight">
                    {group.title}
                  </h2>
                  <p className="text-base text-[var(--ink-3)]">{group.subtitle}</p>
                </div>
              </div>

              <div className="space-y-4">
                {group.slots.map((slot) => {
                  const isTaken = slot.status === "taken";
                  const isOverdue = slot.status === "overdue";

                  return (
                    <article
                      key={slot.key}
                      className={`p-5 sm:p-6 rounded-3xl border-2 space-y-4 ${
                        isTaken
                          ? "bg-[var(--tile-1)] border-[var(--accent)]/40"
                          : isOverdue
                            ? "bg-[var(--tile-4)] border-[var(--bad)]"
                            : "cm-card border-[var(--line-2)]"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center gap-2 font-mono-num font-extrabold text-2xl px-4 py-1.5 rounded-2xl bg-[var(--card)] border border-[var(--line-2)] text-[var(--ink)]">
                          <Clock className="w-5 h-5 text-[var(--accent)]" />
                          <span>{slot.scheduledTime}</span>
                        </div>

                        {isSpeechSupported() ? (
                          <button
                            type="button"
                            onClick={() => speakPortuguese(buildMedicationSpeechText(slot))}
                            aria-label={`Ouvir instruções de ${slot.medication.name}`}
                            className="min-h-[48px] px-4 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line-2)] text-[var(--ink)] font-bold text-base inline-flex items-center gap-2 cursor-pointer"
                          >
                            <Volume2 className="w-5 h-5 text-[var(--accent)]" />
                            <span>Ouvir</span>
                          </button>
                        ) : null}
                      </div>

                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                        {slot.medication.photo_url ? (
                          <img
                            src={slot.medication.photo_url}
                            alt={`Foto de ${slot.medication.name}`}
                            referrerPolicy="no-referrer"
                            className="w-24 h-24 rounded-2xl object-cover border-2 border-[var(--line)] shrink-0"
                          />
                        ) : (
                          <div className="w-18 h-18 rounded-2xl bg-[var(--card)] flex items-center justify-center shrink-0">
                            <Pill className="w-10 h-10 text-[var(--accent)]" />
                          </div>
                        )}

                        <div className="flex-1 min-w-0 space-y-1">
                          <h3 className="font-display font-extrabold text-2xl text-[var(--ink)] leading-snug">
                            {slot.medication.name}
                          </h3>
                          <p className="text-lg font-bold text-[var(--ink-2)]">{slot.medication.dosage}</p>
                          {slot.medication.instructions ? (
                            <p className="text-base text-[var(--ink-3)] leading-relaxed">
                              {slot.medication.instructions}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {isTaken ? (
                        <div className="min-h-[64px] px-5 rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)] font-display font-extrabold text-xl flex items-center justify-center gap-3">
                          <CheckCircle2 className="w-7 h-7 shrink-0" />
                          <span>JÁ TOMADO HOJE</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleTake(slot.medication.id, slot.medication.name, slot.scheduledTime)}
                          className={`w-full min-h-[72px] px-6 rounded-2xl font-display font-extrabold text-xl text-white flex items-center justify-center gap-3 shadow-sm cursor-pointer ${
                            isOverdue
                              ? "bg-[#c92a2a] hover:bg-[#a61e1e]"
                              : "bg-[var(--accent)] hover:bg-[var(--accent-hover)]"
                          }`}
                        >
                          <CheckCircle2 className="w-7 h-7 shrink-0" />
                          <span>{isOverdue ? "TOMAR AGORA (ATRASADO)" : "JÁ TOMEI"}</span>
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
