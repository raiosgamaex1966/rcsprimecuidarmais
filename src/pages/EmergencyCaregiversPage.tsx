import React, { useState } from "react";
import { Plus, PhoneCall, Trash2, CheckCircle2, ShieldAlert, UserPlus } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { EmergencyActionStrip } from "../components/EmergencyActionStrip";
import { ModalDialog } from "../components/ModalDialog";
import { formatPhoneBR, sanitizePhoneNumber } from "../utils/phone";

export function EmergencyCaregiversPage() {
  const {
    overview,
    selectedElder,
    addCaregiver,
    deleteCaregiver,
    updateEmergencyStatus,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [relationship, setRelationship] = useState("Filho(a)");
  const [caregiverType, setCaregiverType] = useState<"family" | "private">("family");
  const [phoneRaw, setPhoneRaw] = useState("");
  const [email, setEmail] = useState("");
  const [isPrimary, setIsPrimary] = useState(true);
  const [receiveAlerts, setReceiveAlerts] = useState(true);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const phonePreview = sanitizePhoneNumber(phoneRaw);

  const handleSaveCaregiver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phonePreview.valid) return;
    setSaving(true);
    try {
      const ok = await addCaregiver({
        elder_id: selectedElder?.id ?? null,
        full_name: fullName.trim(),
        relationship: relationship.trim() || "Familiar",
        caregiver_type: caregiverType,
        phone_raw: phoneRaw.trim(),
        email: email.trim(),
        is_emergency_primary: isPrimary,
        receive_med_alerts: receiveAlerts,
        notes: notes.trim(),
      });
      if (ok) {
        setModalOpen(false);
        setFullName("");
        setPhoneRaw("");
        setEmail("");
        setNotes("");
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
            Emergência &amp; Rede de Cuidadores
          </h1>
          <p className="text-base text-[var(--ink-3)] mt-1">
            Acione família, SAMU 192 ou Bombeiros 193 em segundos e gerencie os contatos responsáveis.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="min-h-[54px] px-5 py-3 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-5 h-5" />
          <span>Cadastrar Cuidador</span>
        </button>
      </div>

      <EmergencyActionStrip />

      {/* Two columns: Caregivers Directory + Emergency Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 cm-card p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
              Familiares e Cuidadores ({overview.caregivers.length})
            </h2>
          </div>

          {overview.caregivers.length === 0 ? (
            <div className="cm-card-subtle p-6 text-center space-y-3">
              <p className="text-base text-[var(--ink-2)]">
                Nenhum cuidador cadastrado ainda. Adicione ao menos um contato de emergência.
              </p>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="min-h-[48px] px-5 rounded-xl bg-[var(--accent)] text-white font-semibold cursor-pointer"
              >
                Adicionar primeiro cuidador
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {overview.caregivers.map((cg) => (
                <article
                  key={cg.id}
                  className="p-4 rounded-2xl bg-[var(--card-2)] border border-[var(--line)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-bold text-[var(--accent)] flex flex-wrap items-center gap-x-2">
                      <span>{cg.caregiver_type === "family" ? "Família" : "Cuidador Particular"}</span>
                      <span aria-hidden="true">·</span>
                      <span>{cg.relationship}</span>
                      {cg.is_emergency_primary ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--bad)]">Prioridade em Emergência</span>
                        </>
                      ) : null}
                    </div>
                    <h3 className="font-display font-bold text-xl text-[var(--ink)]">{cg.full_name}</h3>
                    <p className="font-mono-num text-base font-semibold text-[var(--ink-2)]">
                      {formatPhoneBR(cg.phone_sanitized)}
                    </p>
                    {cg.notes ? <p className="text-sm text-[var(--ink-3)]">{cg.notes}</p> : null}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`tel:+${cg.phone_sanitized}`}
                      className="min-h-[48px] px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-sm inline-flex items-center gap-2"
                    >
                      <PhoneCall className="w-4 h-4" />
                      <span>Ligar</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => deleteCaregiver(cg.id)}
                      aria-label={`Remover cuidador ${cg.full_name}`}
                      className="w-11 h-11 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 cm-card p-5 md:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[var(--bad)]" />
            <h2 className="font-display font-bold text-xl text-[var(--ink)]">
              Histórico de Acionamentos
            </h2>
          </div>

          {overview.emergency_alerts.length === 0 ? (
            <p className="text-base text-[var(--ink-3)] py-4">
              Nenhum chamado de emergência registrado.
            </p>
          ) : (
            <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
              {overview.emergency_alerts.map((al) => (
                <div
                  key={al.id}
                  className={`p-4 rounded-2xl border space-y-2 ${
                    al.status === "active"
                      ? "bg-[var(--bad-soft)] border-[var(--bad)]/40"
                      : "bg-[var(--card-2)] border-[var(--line)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span
                      className={
                        al.alert_type === "samu"
                          ? "text-[var(--bad)]"
                          : al.alert_type === "bombeiros"
                            ? "text-[var(--info)]"
                            : "text-[var(--accent)]"
                      }
                    >
                      {al.alert_type === "samu"
                        ? "SAMU 192"
                        : al.alert_type === "bombeiros"
                          ? "Bombeiros 193"
                          : "Família / Cuidador"}
                    </span>
                    <span className="font-mono-num text-[var(--ink-3)]">
                      {new Date(al.created_at).toLocaleString("pt-BR", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="text-base font-semibold text-[var(--ink)]">{al.message}</p>
                  {al.location_note ? (
                    <p className="text-sm text-[var(--ink-2)]">Local: {al.location_note}</p>
                  ) : null}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-semibold text-[var(--ink-3)]">
                      Status:{" "}
                      {al.status === "active"
                        ? "Aguardando atendimento"
                        : al.status === "acknowledged"
                          ? "Em atendimento"
                          : "Resolvido"}
                    </span>
                    {al.status !== "resolved" ? (
                      <button
                        type="button"
                        onClick={() => updateEmergencyStatus(al.id, "resolved")}
                        className="h-9 px-3 rounded-lg bg-[var(--good)] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Marcar Resolvido
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Cadastrar Familiar ou Cuidador"
        subtitle="Recebe alertas de emergência e confirmações de medicamentos no WhatsApp."
      >
        <form onSubmit={handleSaveCaregiver} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cg-name" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Nome completo
              </label>
              <input
                id="cg-name"
                className="cm-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex.: Ana Paula Oliveira"
                required
              />
            </div>
            <div>
              <label htmlFor="cg-rel" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Parentesco ou função
              </label>
              <input
                id="cg-rel"
                className="cm-input"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder="Ex.: Filha, Cuidadora Particular"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cg-type" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Tipo de vínculo
              </label>
              <select
                id="cg-type"
                className="cm-input"
                value={caregiverType}
                onChange={(e) => setCaregiverType(e.target.value as "family" | "private")}
              >
                <option value="family">Familiar</option>
                <option value="private">Cuidador Particular / Enfermagem</option>
              </select>
            </div>
            <div>
              <label htmlFor="cg-phone" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Telefone / WhatsApp (DDD + número)
              </label>
              <input
                id="cg-phone"
                type="tel"
                className="cm-input font-mono-num"
                value={phoneRaw}
                onChange={(e) => setPhoneRaw(e.target.value)}
                placeholder="(11) 99999-1234"
                required
              />
              {phoneRaw.trim() ? (
                <p
                  className={`text-xs font-semibold mt-1 ${
                    phonePreview.valid ? "text-[var(--good)]" : "text-[var(--bad)]"
                  }`}
                >
                  {phonePreview.valid
                    ? `Pronto para envio: ${phonePreview.sanitized}`
                    : phonePreview.error}
                </p>
              ) : null}
            </div>
          </div>

          <div>
            <label htmlFor="cg-notes" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Observações / Horário de plantão
            </label>
            <input
              id="cg-notes"
              className="cm-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Plantão de segunda a sexta 08h–17h"
            />
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrimary}
                onChange={(e) => setIsPrimary(e.target.checked)}
                className="w-5 h-5 accent-[var(--accent)]"
              />
              <span className="text-sm font-semibold text-[var(--ink)]">
                Contato prioritário no botão de emergência
              </span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={receiveAlerts}
                onChange={(e) => setReceiveAlerts(e.target.checked)}
                className="w-5 h-5 accent-[var(--accent)]"
              />
              <span className="text-sm font-semibold text-[var(--ink)]">
                Receber aviso automático quando medicamentos forem tomados ou atrasarem
              </span>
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
              disabled={saving || !phonePreview.valid}
              className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? "Salvando..." : "Salvar Cuidador"}</span>
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
