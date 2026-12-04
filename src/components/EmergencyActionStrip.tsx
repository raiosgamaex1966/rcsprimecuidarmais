import React, { useState } from "react";
import { PhoneCall, ShieldAlert, Flame, HeartHandshake, MapPin, AlertTriangle } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import type { EmergencyType } from "../types/care";
import { formatPhoneBR } from "../utils/phone";
import { ModalDialog } from "./ModalDialog";

interface EmergencyActionStripProps {
  compact?: boolean;
}

export function EmergencyActionStrip({ compact = false }: EmergencyActionStripProps) {
  const { selectedElder, overview, tenant, triggerEmergencyAlert } = useApp();
  const [activeType, setActiveType] = useState<EmergencyType | null>(null);
  const [note, setNote] = useState("");
  const [locationNote, setLocationNote] = useState("");
  const [sending, setSending] = useState(false);

  const primaryCaregiver =
    overview.caregivers.find((c) => c.is_emergency_primary) ?? overview.caregivers[0] ?? null;

  const openModal = (type: EmergencyType) => {
    setActiveType(type);
    setNote(
      type === "family"
        ? "Preciso de ajuda agora. Por favor, ligue ou venha verificar."
        : type === "samu"
          ? "Acionamento de emergência médica SAMU 192 realizado pelo painel."
          : "Acionamento de emergência Bombeiros 193 realizado pelo painel.",
    );
    setLocationNote(tenant?.emergency_notes ?? "");
  };

  const handleConfirm = async () => {
    if (!activeType) return;
    setSending(true);
    try {
      await triggerEmergencyAlert({
        alert_type: activeType,
        message: note.trim() || "Chamado de emergência acionado.",
        location_note: locationNote.trim(),
      });
      setActiveType(null);
    } finally {
      setSending(false);
    }
  };

  const modalTitle =
    activeType === "samu"
      ? "Acionar SAMU — 192"
      : activeType === "bombeiros"
        ? "Acionar Bombeiros — 193"
        : "Chamar Família e Cuidador";

  const directPhoneHref =
    activeType === "samu"
      ? "tel:192"
      : activeType === "bombeiros"
        ? "tel:193"
        : primaryCaregiver
          ? `tel:+${primaryCaregiver.phone_sanitized}`
          : undefined;

  return (
    <>
      <section
        aria-label="Botões de Emergência Rápida"
        className={`cm-card ${compact ? "p-4" : "p-5 md:p-6"}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-[var(--bad)] shrink-0" />
            <div>
              <h2 className="font-display font-bold text-xl md:text-2xl text-[var(--ink)] leading-tight">
                Botões de Emergência
              </h2>
              <p className="text-sm md:text-base text-[var(--ink-3)]">
                Acionamento rápido com aviso imediato para os cuidadores cadastrados
              </p>
            </div>
          </div>
          {primaryCaregiver ? (
            <div className="text-sm text-[var(--ink-2)] font-medium">
              Contato principal: <strong className="text-[var(--ink)]">{primaryCaregiver.full_name}</strong>
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* 1. Família / Cuidador */}
          <button
            type="button"
            onClick={() => openModal("family")}
            className="group flex items-center gap-4 text-left w-full min-h-[76px] px-5 py-4 rounded-2xl bg-[#1d6b52] hover:bg-[#155440] text-white shadow-sm transition-transform active:scale-[0.99] cursor-pointer"
          >
            <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-7 h-7 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-lg md:text-xl leading-tight">
                Chamar Família / Cuidador
              </div>
              <div className="text-sm text-white/90 mt-0.5 leading-snug">
                {primaryCaregiver
                  ? `${primaryCaregiver.full_name.split(" ").slice(0, 2).join(" ")} · Ligar e avisar`
                  : "Avisar cuidadores agora"}
              </div>
            </div>
          </button>

          {/* 2. SAMU 192 */}
          <button
            type="button"
            onClick={() => openModal("samu")}
            className="group flex items-center gap-4 text-left w-full min-h-[76px] px-5 py-4 rounded-2xl bg-[#c92a2a] hover:bg-[#a91f1f] text-white shadow-sm transition-transform active:scale-[0.99] cursor-pointer"
          >
            <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <PhoneCall className="w-7 h-7 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-lg md:text-xl leading-tight">
                SAMU · 192
              </div>
              <div className="text-sm text-white/90 mt-0.5">
                Emergência médica + aviso à família
              </div>
            </div>
          </button>

          {/* 3. Bombeiros 193 */}
          <button
            type="button"
            onClick={() => openModal("bombeiros")}
            className="group flex items-center gap-4 text-left w-full min-h-[76px] px-5 py-4 rounded-2xl bg-[#1d5fd6] hover:bg-[#174db0] text-white shadow-sm transition-transform active:scale-[0.99] cursor-pointer"
          >
            <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Flame className="w-7 h-7 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display font-bold text-lg md:text-xl leading-tight">
                Bombeiros · 193
              </div>
              <div className="text-sm text-white/90 mt-0.5">
                Resgate urgente + aviso à família
              </div>
            </div>
          </button>
        </div>
      </section>

      <ModalDialog
        open={activeType !== null}
        onClose={() => setActiveType(null)}
        title={modalTitle}
        subtitle="Confirme o envio do alerta e utilize a ligação direta se estiver em um celular."
      >
        <div className="space-y-4">
          {selectedElder ? (
            <div className="cm-card-subtle p-4 space-y-1.5 text-base">
              <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
                <AlertTriangle className="w-5 h-5 text-[var(--bad)] shrink-0" />
                <span>Dados importantes para informar no atendimento</span>
              </div>
              <p className="text-[var(--ink-2)]">
                <strong>Paciente:</strong> {selectedElder.full_name}
                {selectedElder.blood_type ? ` · Sangue ${selectedElder.blood_type}` : ""}
              </p>
              {selectedElder.allergies ? (
                <p className="text-[var(--bad)] font-semibold">
                  Alergias: {selectedElder.allergies}
                </p>
              ) : null}
              {selectedElder.chronic_conditions ? (
                <p className="text-[var(--ink-2)]">
                  <strong>Condições:</strong> {selectedElder.chronic_conditions}
                </p>
              ) : null}
              {selectedElder.emergency_instructions ? (
                <p className="text-[var(--ink-2)]">
                  <strong>Orientação:</strong> {selectedElder.emergency_instructions}
                </p>
              ) : null}
            </div>
          ) : null}

          {directPhoneHref ? (
            <a
              href={directPhoneHref}
              className="flex items-center justify-center gap-3 w-full min-h-[58px] px-5 py-3.5 rounded-2xl bg-[#c92a2a] hover:bg-[#a91f1f] text-white font-display font-bold text-lg transition-colors"
            >
              <PhoneCall className="w-6 h-6" />
              {activeType === "samu"
                ? "Ligar Agora para SAMU (192)"
                : activeType === "bombeiros"
                  ? "Ligar Agora para Bombeiros (193)"
                  : `Ligar para ${primaryCaregiver?.full_name} (${formatPhoneBR(primaryCaregiver?.phone_sanitized)})`}
            </a>
          ) : null}

          <div>
            <label htmlFor="em-msg" className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
              Mensagem enviada aos cuidadores ({overview.caregivers.length} cadastrado(s))
            </label>
            <textarea
              id="em-msg"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="cm-input"
              placeholder="Descreva rapidamente o que está acontecendo..."
            />
          </div>

          <div>
            <label htmlFor="em-loc" className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-2)] mb-1.5">
              <MapPin className="w-4 h-4" />
              Endereço / Referência de acesso
            </label>
            <input
              id="em-loc"
              type="text"
              value={locationNote}
              onChange={(e) => setLocationNote(e.target.value)}
              className="cm-input"
              placeholder="Ex.: Apartamento 402, portaria 24h"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setActiveType(null)}
              className="min-h-[52px] px-5 py-3 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] font-semibold text-base transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={handleConfirm}
              className="min-h-[52px] px-6 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold text-base transition-colors disabled:opacity-60 cursor-pointer"
            >
              {sending ? "Enviando alerta..." : "Confirmar e Notificar Família"}
            </button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
