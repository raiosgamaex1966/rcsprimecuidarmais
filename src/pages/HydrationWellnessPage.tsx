import React, { useMemo, useState } from "react";
import { Droplets, Plus, Trash2, HeartPulse, Activity, AlertCircle } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { ModalDialog } from "../components/ModalDialog";
import { computeHydrationProgress, getLocalDateKey } from "../utils/careMetrics";
import type { WellnessCategory } from "../types/care";

export function HydrationWellnessPage() {
  const { overview, selectedElder, logWaterIntake, deleteWaterLog, addWellnessLog } = useApp();

  const [customMl, setCustomMl] = useState("250");
  const [modalOpen, setModalOpen] = useState(false);

  // Wellness entry form
  const [category, setCategory] = useState<WellnessCategory>("pressao");
  const [title, setTitle] = useState("");
  const [valueText, setValueText] = useState("");
  const [severity, setSeverity] = useState<"normal" | "atencao" | "urgente">("normal");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const todayKey = getLocalDateKey();

  const elderWater = useMemo(
    () => overview.water_logs.filter((w) => !selectedElder || w.elder_id === selectedElder.id),
    [overview.water_logs, selectedElder],
  );

  const todayWaterLogs = useMemo(
    () => elderWater.filter((w) => getLocalDateKey(new Date(w.logged_at)) === todayKey),
    [elderWater, todayKey],
  );

  const hydration = useMemo(
    () => computeHydrationProgress(elderWater, todayKey, selectedElder?.daily_water_goal_ml ?? 2000),
    [elderWater, selectedElder?.daily_water_goal_ml, todayKey],
  );

  const elderWellness = useMemo(
    () => overview.wellness_logs.filter((w) => !selectedElder || w.elder_id === selectedElder.id),
    [overview.wellness_logs, selectedElder],
  );

  const handleCustomWater = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.min(2000, Math.max(50, Math.round(Number(customMl) || 250)));
    await logWaterIntake(val, `Personalizado (${val} ml)`);
  };

  const handleSaveWellness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedElder || !title.trim()) return;
    setSaving(true);
    try {
      const ok = await addWellnessLog({
        elder_id: selectedElder.id,
        category,
        title: title.trim(),
        value_text: valueText.trim(),
        severity,
        notes: notes.trim(),
      });
      if (ok) {
        setModalOpen(false);
        setTitle("");
        setValueText("");
        setNotes("");
      }
    } finally {
      setSaving(false);
    }
  };

  const categoryLabels: Record<WellnessCategory, string> = {
    pressao: "Pressão Arterial",
    glicemia: "Glicemia",
    sintoma: "Sintoma / Dor",
    alimentacao: "Alimentação",
    necessidade: "Necessidade ao Cuidador",
    humor: "Humor / Disposição",
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-3xl md:text-4xl text-[var(--ink)]">
            Água &amp; Bem-Estar
          </h1>
          <p className="text-base text-[var(--ink-3)] mt-1">
            Registre o consumo de água e acompanhe pressão, glicemia e necessidades diárias.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="min-h-[54px] px-5 py-3 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Registrar Sinal / Necessidade</span>
        </button>
      </div>

      {/* Hydration Hero Panel */}
      <section className="cm-card p-5 md:p-7 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-[var(--info-soft)] text-[var(--info)] flex items-center justify-center shrink-0">
              <Droplets className="w-8 h-8" />
            </div>
            <div>
              <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
                Consumo de Água Hoje
              </h2>
              <p className="text-base text-[var(--ink-3)] font-mono-num">
                {hydration.todayMl.toLocaleString("pt-BR")} ml de {hydration.goalMl.toLocaleString("pt-BR")} ml ·{" "}
                {hydration.cupsEquivalent} copos de 250 ml
              </p>
            </div>
          </div>

          <div className="font-display font-bold text-4xl md:text-5xl text-[var(--info)] font-mono-num">
            {hydration.percent}%
          </div>
        </div>

        <div className="w-full h-6 rounded-full bg-[var(--card-2)] overflow-hidden p-1">
          <div
            style={{ width: `${hydration.percent}%` }}
            className="h-full rounded-full bg-[var(--info)] transition-[width] duration-500 ease-out"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { ml: 200, title: "+200 ml", subtitle: "Copo pequeno" },
            { ml: 250, title: "+250 ml", subtitle: "Copo padrão" },
            { ml: 300, title: "+300 ml", subtitle: "Caneca / Chá" },
            { ml: 500, title: "+500 ml", subtitle: "Garrafinha" },
          ].map((btn) => (
            <button
              key={btn.ml}
              type="button"
              onClick={() => logWaterIntake(btn.ml, `${btn.subtitle} (${btn.ml} ml)`)}
              className="min-h-[74px] px-5 py-3.5 rounded-2xl bg-[var(--info-soft)] hover:bg-[var(--info)] text-[var(--info)] hover:text-white text-left transition-colors cursor-pointer"
            >
              <div className="font-display font-bold text-xl font-mono-num">{btn.title}</div>
              <div className="text-sm opacity-90">{btn.subtitle}</div>
            </button>
          ))}
        </div>

        <form onSubmit={handleCustomWater} className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--line)]">
          <label htmlFor="custom-water" className="text-sm font-semibold text-[var(--ink-2)]">
            Outro volume (ml):
          </label>
          <input
            id="custom-water"
            type="number"
            min={50}
            max={2000}
            step={50}
            value={customMl}
            onChange={(e) => setCustomMl(e.target.value)}
            className="cm-input max-w-[130px] font-mono-num"
          />
          <button
            type="submit"
            className="min-h-[48px] px-5 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] font-semibold cursor-pointer"
          >
            Adicionar
          </button>
        </form>
      </section>

      {/* Two-Column Details: Today's Water Logs + Wellness/Needs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 cm-card p-5 md:p-6 space-y-4">
          <h2 className="font-display font-bold text-xl text-[var(--ink)]">
            Registros de Água de Hoje ({todayWaterLogs.length})
          </h2>
          {todayWaterLogs.length === 0 ? (
            <p className="text-base text-[var(--ink-3)] py-4">
              Ainda não há copos registrados hoje. Toque em um dos botões acima.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[400px] overflow-y-auto pr-1">
              {todayWaterLogs.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[var(--card-2)]"
                >
                  <div>
                    <div className="font-mono-num font-bold text-base text-[var(--ink)]">
                      {w.amount_ml} ml{" "}
                      <span className="font-sans font-normal text-sm text-[var(--ink-3)]">
                        · {w.container_label}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--ink-3)] mt-0.5">
                      {new Date(w.logged_at).toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      · {w.recorded_by_name}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteWaterLog(w.id)}
                    aria-label={`Remover registro de ${w.amount_ml} ml`}
                    className="w-9 h-9 rounded-lg text-[var(--ink-3)] hover:text-[var(--bad)] hover:bg-[var(--bad-soft)] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 cm-card p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-xl text-[var(--ink)]">
              Sinais Vitais &amp; Necessidades Recentes
            </h2>
            <HeartPulse className="w-5 h-5 text-[var(--accent)]" />
          </div>

          {elderWellness.length === 0 ? (
            <p className="text-base text-[var(--ink-3)] py-4">
              Nenhum registro ainda. Anote pressão arterial, glicemia, sintomas ou recados para a família.
            </p>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {elderWellness.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 rounded-2xl border ${
                    item.severity === "urgente"
                      ? "bg-[var(--bad-soft)] border-[var(--bad)]/35"
                      : item.severity === "atencao"
                        ? "bg-[var(--warn-soft)] border-[var(--warn)]/35"
                        : "bg-[var(--card-2)] border-[var(--line)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--ink-3)]">
                      {categoryLabels[item.category]} ·{" "}
                      {new Date(item.logged_at).toLocaleString("pt-BR", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span
                      className={`text-xs font-bold inline-flex items-center gap-1 ${
                        item.severity === "urgente"
                          ? "text-[var(--bad)]"
                          : item.severity === "atencao"
                            ? "text-[var(--warn)]"
                            : "text-[var(--good)]"
                      }`}
                    >
                      {item.severity === "normal" ? (
                        <Activity className="w-3.5 h-3.5" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5" />
                      )}
                      {item.severity === "urgente"
                        ? "Urgente"
                        : item.severity === "atencao"
                          ? "Atenção"
                          : "Normal"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mt-1">
                    <h3 className="font-display font-bold text-lg text-[var(--ink)]">{item.title}</h3>
                    {item.value_text ? (
                      <span className="font-mono-num font-bold text-base text-[var(--accent)]">
                        {item.value_text}
                      </span>
                    ) : null}
                  </div>
                  {item.notes ? (
                    <p className="text-sm text-[var(--ink-2)] mt-1 leading-relaxed">{item.notes}</p>
                  ) : null}
                  <p className="text-xs text-[var(--ink-3)] mt-1.5">
                    Registrado por {item.recorded_by_name}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Registrar Bem-Estar ou Necessidade"
        subtitle="Informações ficam visíveis para todos os cuidadores e entram no relatório médico."
      >
        <form onSubmit={handleSaveWellness} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="well-cat" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Categoria
              </label>
              <select
                id="well-cat"
                className="cm-input"
                value={category}
                onChange={(e) => setCategory(e.target.value as WellnessCategory)}
              >
                <option value="pressao">Pressão Arterial</option>
                <option value="glicemia">Glicemia</option>
                <option value="sintoma">Sintoma / Dor</option>
                <option value="alimentacao">Alimentação</option>
                <option value="necessidade">Necessidade ao Cuidador</option>
                <option value="humor">Humor / Disposição</option>
              </select>
            </div>
            <div>
              <label htmlFor="well-sev" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Nível de atenção
              </label>
              <select
                id="well-sev"
                className="cm-input"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as "normal" | "atencao" | "urgente")}
              >
                <option value="normal">Normal</option>
                <option value="atencao">Atenção</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="well-title" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Descrição resumida
            </label>
            <input
              id="well-title"
              className="cm-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Pressão arterial à tarde / Precisa comprar fraldas"
              required
            />
          </div>

          <div>
            <label htmlFor="well-val" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Valor medido (opcional)
            </label>
            <input
              id="well-val"
              className="cm-input font-mono-num"
              value={valueText}
              onChange={(e) => setValueText(e.target.value)}
              placeholder="Ex.: 125 / 80 mmHg ou 110 mg/dL"
            />
          </div>

          <div>
            <label htmlFor="well-notes" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Observações
            </label>
            <textarea
              id="well-notes"
              rows={2}
              className="cm-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalhes adicionais para o cuidador ou médico..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[48px] px-5 rounded-xl bg-[var(--card-2)] font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Salvar Registro"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
