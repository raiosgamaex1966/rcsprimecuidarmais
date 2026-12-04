import React, { useMemo } from "react";
import { CalendarDays, MapPin, UserCheck, Volume2, Stethoscope, Info } from "lucide-react";
import { useApp } from "../../contexts/AppContext";
import {
  formatPlainPortugueseDate,
  isSpeechSupported,
  speakPortuguese,
} from "../../utils/accessibility";

export function ElderAppointmentsPage() {
  const { overview, selectedElder } = useApp();

  const upcoming = useMemo(
    () =>
      overview.appointments
        .filter((a) => (!selectedElder || a.elder_id === selectedElder.id) && a.status === "scheduled")
        .sort((a, b) => new Date(a.appointment_at).getTime() - new Date(b.appointment_at).getTime()),
    [overview.appointments, selectedElder],
  );

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[var(--ink)]">
          Minhas Próximas Consultas
        </h1>
        <p className="text-lg text-[var(--ink-2)] mt-1.5">
          Veja os dias de médico e quem vai acompanhar você.
        </p>
      </div>

      {upcoming.length === 0 ? (
        <div className="cm-card p-8 text-center space-y-3">
          <CalendarDays className="w-12 h-12 mx-auto text-[var(--accent)]" />
          <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
            Nenhuma consulta marcada nos próximos dias
          </h2>
          <p className="text-lg text-[var(--ink-2)]">
            Quando seu familiar agendar uma consulta, ela aparecerá aqui com letras grandes.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {upcoming.map((appt) => {
            const plainDate = formatPlainPortugueseDate(appt.appointment_at);
            const speech = `Consulta de ${appt.specialty} com ${appt.doctor_name}. Data: ${plainDate}. Local: ${appt.clinic_name || "a confirmar"}. ${appt.companion_name ? `Quem vai com você: ${appt.companion_name}.` : ""} ${appt.preparation_notes ? `Importante: ${appt.preparation_notes}.` : ""}`;

            return (
              <article
                key={appt.id}
                className="cm-card p-6 sm:p-7 border-2 border-[var(--line-2)] space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2.5 text-lg font-extrabold text-[var(--accent)]">
                    <CalendarDays className="w-6 h-6 shrink-0" />
                    <span>{plainDate}</span>
                  </div>

                  {isSpeechSupported() ? (
                    <button
                      type="button"
                      onClick={() => speakPortuguese(speech)}
                      aria-label={`Ouvir detalhes da consulta de ${appt.specialty}`}
                      className="min-h-[48px] px-4 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border border-[var(--line-2)] text-[var(--ink)] font-bold text-base inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Volume2 className="w-5 h-5 text-[var(--accent)]" />
                      <span>Ouvir</span>
                    </button>
                  ) : null}
                </div>

                <div className="flex items-start gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-[var(--tile-3)] flex items-center justify-center shrink-0">
                    <Stethoscope className="w-9 h-9 text-[var(--warn)]" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[var(--ink)]">
                      {appt.specialty}
                    </h2>
                    <p className="text-xl font-bold text-[var(--ink-2)]">{appt.doctor_name}</p>
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-[var(--line)] text-lg">
                  {appt.clinic_name || appt.address ? (
                    <div className="flex items-start gap-3 text-[var(--ink-2)]">
                      <MapPin className="w-6 h-6 text-[var(--accent)] shrink-0 mt-0.5" />
                      <span>
                        <strong>Local:</strong> {appt.clinic_name}
                        {appt.address ? ` — ${appt.address}` : ""}
                      </span>
                    </div>
                  ) : null}

                  {appt.companion_name ? (
                    <div className="flex items-start gap-3 text-[var(--ink-2)]">
                      <UserCheck className="w-6 h-6 text-[var(--accent)] shrink-0 mt-0.5" />
                      <span>
                        <strong>Quem vai com você:</strong> {appt.companion_name}
                      </span>
                    </div>
                  ) : null}

                  {appt.preparation_notes ? (
                    <div className="flex items-start gap-3 p-4 rounded-2xl bg-[var(--tile-3)] text-[var(--ink)]">
                      <Info className="w-6 h-6 text-[var(--warn)] shrink-0 mt-0.5" />
                      <span>
                        <strong>Lembrete:</strong> {appt.preparation_notes}
                      </span>
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
