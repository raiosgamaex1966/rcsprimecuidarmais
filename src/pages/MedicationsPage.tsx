import React, { useMemo, useState } from "react";
import {
  Pill,
  Plus,
  CheckCircle2,
  XCircle,
  PauseCircle,
  PlayCircle,
  Trash2,
  Upload,
  AlertTriangle,
} from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { ModalDialog } from "../components/ModalDialog";
import { buildDailyMedicationSchedule, getLocalDateKey } from "../utils/careMetrics";
import type { MedicationForm } from "../types/care";

export function MedicationsPage() {
  const {
    overview,
    selectedElder,
    addMedication,
    toggleMedicationActive,
    deleteMedication,
    recordMedicationDose,
    uploadMediaFile,
  } = useApp();

  const [tab, setTab] = useState<"hoje" | "catalogo">("hoje");
  const [modalOpen, setModalOpen] = useState(false);

  // Add Medication Form State
  const [name, setName] = useState("");
  const [dosage, setDosage] = useState("");
  const [formType, setFormType] = useState<MedicationForm>("comprimido");
  const [timesRaw, setTimesRaw] = useState("08:00, 20:00");
  const [frequencyLabel, setFrequencyLabel] = useState("12 em 12 horas");
  const [instructions, setInstructions] = useState("");
  const [stockQty, setStockQty] = useState("30");
  const [stockAlert, setStockAlert] = useState("7");
  const [prescriber, setPrescriber] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState("");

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

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadMediaFile(file, "medications");
      if (uploaded) {
        setPhotoUrl(uploaded.url);
        setPhotoPath(uploaded.path);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSaveMed = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr("");
    if (!selectedElder) {
      setFormErr("Cadastre ou selecione um idoso primeiro em Configurações.");
      return;
    }
    const parsedTimes = timesRaw
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{2}:\d{2}$/.test(s));

    if (!name.trim() || !dosage.trim()) {
      setFormErr("Informe o nome e a dosagem do medicamento.");
      return;
    }
    if (parsedTimes.length === 0) {
      setFormErr("Informe ao menos um horário no formato HH:MM (ex.: 08:00, 20:00).");
      return;
    }

    setSaving(true);
    try {
      const ok = await addMedication({
        elder_id: selectedElder.id,
        name: name.trim(),
        dosage: dosage.trim(),
        form: formType,
        schedule_times: parsedTimes,
        frequency_label: frequencyLabel.trim() || "Diário",
        instructions: instructions.trim(),
        stock_quantity: Math.max(0, Number(stockQty) || 0),
        stock_alert_threshold: Math.max(0, Number(stockAlert) || 5),
        prescriber_name: prescriber.trim(),
        photo_url: photoUrl,
        photo_path: photoPath,
      });
      if (ok) {
        setModalOpen(false);
        setName("");
        setDosage("");
        setInstructions("");
        setPrescriber("");
        setPhotoUrl(null);
        setPhotoPath(null);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-3xl md:text-4xl text-[var(--ink)]">
            Controle de Medicamentos
          </h1>
          <p className="text-base text-[var(--ink-3)] mt-1">
            Acompanhe horários, confirme doses em 1 toque e monitore o estoque à distância.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="min-h-[54px] px-5 py-3 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Plus className="w-5 h-5" />
          <span>Novo Medicamento</span>
        </button>
      </div>

      {/* Clean Segmented Tabs */}
      <div className="inline-flex p-1.5 rounded-2xl bg-[var(--card)] border border-[var(--line)] gap-1">
        <button
          type="button"
          onClick={() => setTab("hoje")}
          className={`min-h-[46px] px-5 rounded-xl font-semibold text-base transition-colors cursor-pointer ${
            tab === "hoje"
              ? "bg-[var(--accent)] text-white"
              : "text-[var(--ink-2)] hover:text-[var(--ink)]"
          }`}
        >
          Rotina de Hoje ({schedule.taken}/{schedule.total})
        </button>
        <button
          type="button"
          onClick={() => setTab("catalogo")}
          className={`min-h-[46px] px-5 rounded-xl font-semibold text-base transition-colors cursor-pointer ${
            tab === "catalogo"
              ? "bg-[var(--accent)] text-white"
              : "text-[var(--ink-2)] hover:text-[var(--ink)]"
          }`}
        >
          Todos os Medicamentos ({elderMeds.length})
        </button>
      </div>

      {tab === "hoje" ? (
        <div className="space-y-3.5">
          {schedule.slots.length === 0 ? (
            <div className="cm-card p-8 text-center space-y-3">
              <Pill className="w-10 h-10 text-[var(--ink-3)] mx-auto" />
              <p className="text-lg font-semibold text-[var(--ink)]">
                Nenhum horário programado para hoje
              </p>
              <p className="text-base text-[var(--ink-3)]">
                Clique em "Novo Medicamento" para montar a rotina diária.
              </p>
            </div>
          ) : (
            schedule.slots.map((slot) => {
              const isTaken = slot.status === "taken";
              const isOverdue = slot.status === "overdue";
              const isSkipped = slot.status === "skipped";

              return (
                <div
                  key={slot.key}
                  className={`cm-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border ${
                    isTaken
                      ? "border-[var(--good)]/30"
                      : isOverdue
                        ? "border-[var(--bad)]/40"
                        : "border-transparent"
                  }`}
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div
                      className={`px-4 py-3 rounded-2xl font-mono-num font-bold text-xl shrink-0 ${
                        isTaken
                          ? "bg-[var(--good)] text-white"
                          : isOverdue
                            ? "bg-[var(--bad)] text-white"
                            : isSkipped
                              ? "bg-[var(--warn)] text-white"
                              : "bg-[var(--card-2)] text-[var(--ink)]"
                      }`}
                    >
                      {slot.scheduledTime}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                        {slot.medication.name}{" "}
                        <span className="font-sans font-medium text-base text-[var(--ink-3)]">
                          · {slot.medication.dosage}
                        </span>
                      </h2>
                      <p className="text-base text-[var(--ink-2)]">
                        {slot.medication.instructions || slot.medication.frequency_label}
                      </p>
                      <div className="text-sm text-[var(--ink-3)] flex flex-wrap items-center gap-x-2">
                        <span>Estoque: {slot.medication.stock_quantity} un.</span>
                        {slot.medication.prescriber_name ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{slot.medication.prescriber_name}</span>
                          </>
                        ) : null}
                        {slot.log ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <strong className={isTaken ? "text-[var(--good)]" : "text-[var(--warn)]"}>
                              {isTaken ? "Tomado" : "Pulado"} às{" "}
                              {new Date(slot.log.taken_at).toLocaleTimeString("pt-BR", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}{" "}
                              ({slot.log.recorded_by_name})
                            </strong>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
                        className="flex-1 sm:flex-initial min-h-[54px] px-6 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-5 h-5" />
                        <span>Tomei Agora</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-2 text-[var(--good)] font-bold text-base px-4 py-2.5 rounded-xl bg-[var(--good-soft)]">
                        <CheckCircle2 className="w-5 h-5" />
                        Confirmado
                      </span>
                    )}

                    {!isSkipped && !isTaken ? (
                      <button
                        type="button"
                        onClick={() =>
                          recordMedicationDose({
                            medication_id: slot.medication.id,
                            scheduled_date: slot.scheduledDate,
                            scheduled_time: slot.scheduledTime,
                            status: "skipped",
                          })
                        }
                        className="min-h-[54px] px-4 py-3 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink-2)] font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Não tomou</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {elderMeds.map((med) => {
            const lowStock = med.stock_quantity <= med.stock_alert_threshold;
            return (
              <article key={med.id} className="cm-card p-5 space-y-4 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h2 className="font-display font-bold text-xl text-[var(--ink)]">{med.name}</h2>
                    <p className="text-base text-[var(--ink-2)] font-medium">
                      {med.dosage} · {med.form} · {med.frequency_label}
                    </p>
                    <p className="text-sm font-mono-num text-[var(--accent)] font-semibold">
                      Horários: {med.schedule_times.join(" · ")}
                    </p>
                  </div>
                  {med.photo_url ? (
                    <img
                      src={med.photo_url}
                      alt={`Foto de ${med.name}`}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-xl object-cover border border-[var(--line)] shrink-0"
                    />
                  ) : null}
                </div>

                {med.instructions ? (
                  <p className="text-sm text-[var(--ink-2)] bg-[var(--card-2)] p-3 rounded-xl">
                    {med.instructions}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--line)]">
                  <div className="text-sm font-semibold">
                    {lowStock ? (
                      <span className="text-[var(--bad)] inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        Estoque baixo: {med.stock_quantity} un.
                      </span>
                    ) : (
                      <span className="text-[var(--ink-2)] font-mono-num">
                        Estoque: {med.stock_quantity} unidades
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleMedicationActive(med.id, !med.is_active)}
                      className="h-10 px-3.5 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-sm font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {med.is_active ? (
                        <>
                          <PauseCircle className="w-4 h-4" /> Pausar
                        </>
                      ) : (
                        <>
                          <PlayCircle className="w-4 h-4" /> Reativar
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMedication(med.id)}
                      aria-label={`Excluir ${med.name}`}
                      className="w-10 h-10 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] flex items-center justify-center hover:opacity-80 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Add Medication */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Cadastrar Medicamento"
        subtitle="Defina os horários e instruções para acompanhamento diário."
      >
        <form onSubmit={handleSaveMed} className="space-y-4">
          {formErr ? (
            <div className="p-3.5 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] text-sm font-semibold">
              {formErr}
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="med-name" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Nome do medicamento
              </label>
              <input
                id="med-name"
                className="cm-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Losartana Potássica"
                required
              />
            </div>
            <div>
              <label htmlFor="med-dosage" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Dosagem
              </label>
              <input
                id="med-dosage"
                className="cm-input"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="Ex.: 50 mg (1 comprimido)"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="med-times" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Horários (separados por vírgula)
              </label>
              <input
                id="med-times"
                className="cm-input font-mono-num"
                value={timesRaw}
                onChange={(e) => setTimesRaw(e.target.value)}
                placeholder="08:00, 20:00"
                required
              />
            </div>
            <div>
              <label htmlFor="med-form" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Apresentação
              </label>
              <select
                id="med-form"
                className="cm-input"
                value={formType}
                onChange={(e) => setFormType(e.target.value as MedicationForm)}
              >
                <option value="comprimido">Comprimido</option>
                <option value="capsula">Cápsula</option>
                <option value="gotas">Gotas / Colírio</option>
                <option value="xarope">Xarope / Líquido</option>
                <option value="injecao">Injeção / Insulina</option>
                <option value="pomada">Pomada / Creme</option>
                <option value="inalatorio">Inalatório / Bombinha</option>
                <option value="outro">Outro</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="med-freq" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Frequência
              </label>
              <input
                id="med-freq"
                className="cm-input"
                value={frequencyLabel}
                onChange={(e) => setFrequencyLabel(e.target.value)}
                placeholder="12 em 12 horas"
              />
            </div>
            <div>
              <label htmlFor="med-stock" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Estoque atual
              </label>
              <input
                id="med-stock"
                type="number"
                min={0}
                className="cm-input font-mono-num"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="med-alert" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Avisar abaixo de
              </label>
              <input
                id="med-alert"
                type="number"
                min={0}
                className="cm-input font-mono-num"
                value={stockAlert}
                onChange={(e) => setStockAlert(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="med-prescriber" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Médico prescritor
            </label>
            <input
              id="med-prescriber"
              className="cm-input"
              value={prescriber}
              onChange={(e) => setPrescriber(e.target.value)}
              placeholder="Ex.: Dr. Roberto Vasconcelos"
            />
          </div>

          <div>
            <label htmlFor="med-inst" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Instruções de uso
            </label>
            <textarea
              id="med-inst"
              rows={2}
              className="cm-input"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Ex.: Tomar após o café da manhã com um copo cheio de água"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
              Foto da caixa ou comprimido (opcional · salvo no Bucket Supabase)
            </label>
            <label className="flex items-center justify-center gap-2 min-h-[52px] px-4 rounded-xl border border-dashed border-[var(--line-2)] bg-[var(--card-2)] hover:bg-[var(--card-3)] text-sm font-semibold text-[var(--ink)] cursor-pointer">
              <Upload className="w-4 h-4 text-[var(--accent)]" />
              <span>{uploading ? "Enviando imagem..." : photoUrl ? "Foto anexada (trocar)" : "Enviar foto (JPG, PNG, WebP)"}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleUploadPhoto} />
            </label>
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
              disabled={saving || uploading}
              className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Salvar Medicamento"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
