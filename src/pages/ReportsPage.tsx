import React, { useMemo, useState } from "react";
import { Printer, Download, FileCheck2, Droplets, Pill, CalendarClock } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { WeeklyAdherenceHydrationChart } from "../components/EditorialCharts";
import {
  buildWeeklyCareSeries,
  calculateAgeYears,
  generateClinicalReportCsv,
} from "../utils/careMetrics";

export function ReportsPage() {
  const { overview, selectedElder, tenant } = useApp();
  const [days, setDays] = useState<7 | 15 | 30>(7);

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
  const elderAppts = useMemo(
    () => overview.appointments.filter((a) => !selectedElder || a.elder_id === selectedElder.id),
    [overview.appointments, selectedElder],
  );
  const elderPrescriptions = useMemo(
    () => overview.prescriptions.filter((p) => !selectedElder || p.elder_id === selectedElder.id),
    [overview.prescriptions, selectedElder],
  );
  const elderWellness = useMemo(
    () => overview.wellness_logs.filter((w) => !selectedElder || w.elder_id === selectedElder.id),
    [overview.wellness_logs, selectedElder],
  );

  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
  const periodMedLogs = useMemo(
    () => elderLogs.filter((l) => new Date(l.taken_at).getTime() >= cutoffMs),
    [cutoffMs, elderLogs],
  );
  const periodWaterLogs = useMemo(
    () => elderWater.filter((w) => new Date(w.logged_at).getTime() >= cutoffMs),
    [cutoffMs, elderWater],
  );

  const series7d = useMemo(
    () =>
      buildWeeklyCareSeries({
        medications: elderMeds,
        medicationLogs: elderLogs,
        waterLogs: elderWater,
        days: 7,
      }),
    [elderLogs, elderMeds, elderWater],
  );

  const avgWaterDailyMl = useMemo(() => {
    const totalMl = periodWaterLogs.reduce((acc, w) => acc + w.amount_ml, 0);
    return Math.round(totalMl / days);
  }, [days, periodWaterLogs]);

  const totalTakenInPeriod = periodMedLogs.filter((l) => l.status === "taken" || l.status === "late").length;
  const totalSkippedInPeriod = periodMedLogs.filter((l) => l.status === "skipped").length;
  const age = calculateAgeYears(selectedElder?.birth_date);

  const handleExportCsv = () => {
    if (!selectedElder) return;
    const csv = generateClinicalReportCsv({
      elder: selectedElder,
      medications: elderMeds,
      medicationLogs: periodMedLogs,
      waterLogs: periodWaterLogs,
      appointments: elderAppts,
    });
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `relatorio-clinico-${selectedElder.full_name.toLowerCase().replace(/\s+/g, "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-3xl md:text-4xl text-[var(--ink)]">
            Relatório para Consulta Médica
          </h1>
          <p className="text-base text-[var(--ink-3)] mt-1">
            Documento organizado com medicamentos, consumo de água, sinais vitais e consultas para precisão no tratamento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-[var(--card)] border border-[var(--line)]">
            {([7, 15, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3.5 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                  days === d ? "bg-[var(--accent)] text-white" : "text-[var(--ink-2)]"
                }`}
              >
                {d} dias
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[48px] px-4 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line-2)] text-[var(--ink)] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[48px] px-5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base inline-flex items-center gap-2 cursor-pointer"
          >
            <Printer className="w-5 h-5" />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </div>

      {/* Print-Friendly Clinical Header */}
      <section className="cm-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--line)]">
          <div>
            <p className="text-sm font-semibold text-[var(--accent)]">
              RCS Prime Cuidar + · Relatório de Acompanhamento Clínico ({days} dias)
            </p>
            <h2 className="font-display font-bold text-2xl md:text-3xl text-[var(--ink)] mt-1">
              {selectedElder?.full_name ?? "Paciente"}
              {age !== null ? ` · ${age} anos` : ""}
            </h2>
            <p className="text-sm text-[var(--ink-3)] mt-1">
              Espaço: {tenant?.name} · Gerado em {new Date().toLocaleDateString("pt-BR")}
            </p>
          </div>
          {selectedElder?.blood_type ? (
            <div className="px-4 py-2.5 rounded-2xl bg-[var(--bad-soft)] text-[var(--bad)] font-display font-bold text-xl">
              Sangue {selectedElder.blood_type}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-base">
          <div className="cm-card-subtle p-4">
            <div className="text-xs font-bold text-[var(--bad)]">Alergias declaradas</div>
            <div className="font-semibold text-[var(--ink)] mt-1">
              {selectedElder?.allergies || "Nenhuma alergia registrada"}
            </div>
          </div>
          <div className="cm-card-subtle p-4">
            <div className="text-xs font-bold text-[var(--ink-3)]">Condições crônicas</div>
            <div className="font-semibold text-[var(--ink)] mt-1">
              {selectedElder?.chronic_conditions || "Não informadas"}
            </div>
          </div>
          <div className="cm-card-subtle p-4">
            <div className="text-xs font-bold text-[var(--ink-3)]">Plano de saúde</div>
            <div className="font-semibold text-[var(--ink)] mt-1">
              {selectedElder?.health_plan || "Particular / SUS"}
            </div>
          </div>
        </div>

        {/* Summary Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="cm-tile-1 p-4 flex items-center gap-3.5">
            <Pill className="w-7 h-7 text-[var(--accent)] shrink-0" />
            <div>
              <div className="text-xs font-semibold text-[var(--ink-2)]">Doses confirmadas ({days}d)</div>
              <div className="font-display font-bold text-2xl font-mono-num text-[var(--ink)]">
                {totalTakenInPeriod} tomadas{" "}
                <span className="text-sm font-normal text-[var(--ink-3)]">
                  / {totalSkippedInPeriod} puladas
                </span>
              </div>
            </div>
          </div>
          <div className="cm-tile-2 p-4 flex items-center gap-3.5">
            <Droplets className="w-7 h-7 text-[var(--info)] shrink-0" />
            <div>
              <div className="text-xs font-semibold text-[var(--ink-2)]">Média diária de água</div>
              <div className="font-display font-bold text-2xl font-mono-num text-[var(--ink)]">
                {avgWaterDailyMl.toLocaleString("pt-BR")} ml/dia
              </div>
            </div>
          </div>
          <div className="cm-tile-3 p-4 flex items-center gap-3.5">
            <CalendarClock className="w-7 h-7 text-[var(--warn)] shrink-0" />
            <div>
              <div className="text-xs font-semibold text-[var(--ink-2)]">Receitas &amp; Consultas</div>
              <div className="font-display font-bold text-2xl font-mono-num text-[var(--ink)]">
                {elderPrescriptions.length} receitas · {elderAppts.length} consultas
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Medication Adherence Table */}
      <section className="cm-card p-5 md:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <FileCheck2 className="w-5 h-5 text-[var(--accent)]" />
          <h2 className="font-display font-bold text-xl text-[var(--ink)]">
            Medicamentos em Uso e Adesão ({days} dias)
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--line-2)] text-xs font-bold text-[var(--ink-3)]">
                <th className="py-3 pr-4">Medicamento</th>
                <th className="py-3 px-4">Dosagem</th>
                <th className="py-3 px-4">Horários</th>
                <th className="py-3 px-4 text-right">Doses Tomadas</th>
                <th className="py-3 pl-4">Prescritor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] text-base">
              {elderMeds.map((med) => {
                const count = periodMedLogs.filter(
                  (l) => l.medication_id === med.id && l.status !== "skipped",
                ).length;
                return (
                  <tr key={med.id}>
                    <td className="py-3.5 pr-4 font-bold text-[var(--ink)]">{med.name}</td>
                    <td className="py-3.5 px-4 text-[var(--ink-2)]">{med.dosage}</td>
                    <td className="py-3.5 px-4 font-mono-num text-sm text-[var(--ink-2)]">
                      {med.schedule_times.join(", ")}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-bold text-[var(--accent)]">
                      {count}
                    </td>
                    <td className="py-3.5 pl-4 text-sm text-[var(--ink-3)]">
                      {med.prescriber_name || "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="no-print">
        <WeeklyAdherenceHydrationChart
          series={series7d}
          waterGoalMl={selectedElder?.daily_water_goal_ml ?? 2000}
        />
      </div>

      {/* Recent Vitals & Consultations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="cm-card p-5 md:p-6 space-y-3">
          <h2 className="font-display font-bold text-xl text-[var(--ink)]">
            Sinais Vitais e Ocorrências Recentes
          </h2>
          {elderWellness.length === 0 ? (
            <p className="text-sm text-[var(--ink-3)]">Nenhum registro clínico adicional.</p>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {elderWellness.slice(0, 8).map((w) => (
                <li key={w.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-[var(--ink)]">{w.title}</div>
                    <div className="text-sm text-[var(--ink-3)]">
                      {new Date(w.logged_at).toLocaleDateString("pt-BR")} · {w.notes || w.recorded_by_name}
                    </div>
                  </div>
                  {w.value_text ? (
                    <span className="font-mono-num font-bold text-sm text-[var(--accent)] shrink-0">
                      {w.value_text}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="cm-card p-5 md:p-6 space-y-3">
          <h2 className="font-display font-bold text-xl text-[var(--ink)]">
            Histórico de Consultas
          </h2>
          {elderAppts.length === 0 ? (
            <p className="text-sm text-[var(--ink-3)]">Nenhuma consulta cadastrada.</p>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {elderAppts.slice(0, 8).map((a) => (
                <li key={a.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--ink)]">
                      {a.specialty} — {a.doctor_name}
                    </span>
                    <span className="font-mono-num text-xs text-[var(--ink-3)]">
                      {new Date(a.appointment_at).toLocaleDateString("pt-BR")}
                    </span>
                  </div>
                  {a.post_visit_notes ? (
                    <p className="text-sm text-[var(--ink-2)]">{a.post_visit_notes}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
