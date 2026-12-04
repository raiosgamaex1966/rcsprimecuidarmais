import React, { useState } from "react";
import {
  HeartHandshake,
  PhoneCall,
  Flame,
  ShieldAlert,
  Volume2,
  CheckCircle2,
  MapPin,
} from "lucide-react";
import { useApp } from "../../contexts/AppContext";
import { useTheme } from "../../contexts/ThemeContext";
import { ModalDialog } from "../../components/ModalDialog";
import { formatPhoneBR } from "../../utils/phone";
import { isSpeechSupported, speakPortuguese } from "../../utils/accessibility";
import type { EmergencyType } from "../../types/care";

export function ElderEmergencyPage() {
  const { selectedElder, overview, tenant, triggerEmergencyAlert } = useApp();
  const { speakIfEnabled } = useTheme();

  const [selectedType, setSelectedType] = useState<EmergencyType | null>(null);
  const [sending, setSending] = useState(false);
  const [alertSentLabel, setAlertSentLabel] = useState("");

  const primaryCaregiver =
    overview.caregivers.find((c) => c.is_emergency_primary) ?? overview.caregivers[0] ?? null;

  const directHref =
    selectedType === "samu"
      ? "tel:192"
      : selectedType === "bombeiros"
        ? "tel:193"
        : primaryCaregiver
          ? `tel:+${primaryCaregiver.phone_sanitized}`
          : undefined;

  const handleConfirmEmergency = async () => {
    if (!selectedType) return;
    setSending(true);
    try {
      const msg =
        selectedType === "samu"
          ? "Idoso acionou SAMU 192 pela Tela Fácil."
          : selectedType === "bombeiros"
            ? "Idoso acionou Bombeiros 193 pela Tela Fácil."
            : "Idoso pediu ajuda imediata pela Tela Fácil.";
      await triggerEmergencyAlert({
        alert_type: selectedType,
        message: msg,
        location_note: tenant?.emergency_notes ?? "",
      });
      const label =
        selectedType === "samu"
          ? "SAMU 192 e Família avisados!"
          : selectedType === "bombeiros"
            ? "Bombeiros 193 e Família avisados!"
            : "Sua família foi avisada agora!";
      setAlertSentLabel(label);
      speakIfEnabled(label);
      setSelectedType(null);
    } finally {
      setSending(false);
    }
  };

  const healthCardSpeech = selectedElder
    ? `Ficha de emergência de ${selectedElder.full_name}. Tipo sanguíneo: ${selectedElder.blood_type || "não informado"}. Alergias: ${selectedElder.allergies || "nenhuma declarada"}. Condições de saúde: ${selectedElder.chronic_conditions || "não informadas"}. ${selectedElder.emergency_instructions || ""}`
    : "";

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[var(--bad)] flex items-center gap-3">
          <ShieldAlert className="w-10 h-10 shrink-0" />
          <span>Pedir Ajuda Agora</span>
        </h1>
        <p className="text-lg text-[var(--ink-2)] mt-1.5">
          Toque no botão grande que você precisa. Sua família recebe o aviso na hora.
        </p>
      </div>

      {alertSentLabel ? (
        <div
          role="alert"
          className="cm-tile-1 p-6 border-2 border-[var(--accent)] flex items-center gap-4"
        >
          <CheckCircle2 className="w-10 h-10 text-[var(--accent)] shrink-0" />
          <div className="font-display font-extrabold text-2xl text-[var(--ink)]">
            {alertSentLabel}
          </div>
        </div>
      ) : null}

      {/* 3 GIANT Stacked Emergency Cards */}
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedType("family")}
          className="w-full min-h-[116px] p-6 rounded-3xl bg-[#1d6b52] hover:bg-[#155440] text-white text-left flex items-center gap-5 shadow-md active:scale-[0.99] transition-transform cursor-pointer"
        >
          <div className="w-18 h-18 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <HeartHandshake className="w-11 h-11 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">
              LIGAR PARA A FAMÍLIA
            </div>
            <div className="text-lg text-white/95 font-medium mt-1">
              {primaryCaregiver
                ? `${primaryCaregiver.full_name} · ${formatPhoneBR(primaryCaregiver.phone_sanitized)}`
                : "Avisar cuidadores cadastrados"}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedType("samu")}
          className="w-full min-h-[116px] p-6 rounded-3xl bg-[#c92a2a] hover:bg-[#a61e1e] text-white text-left flex items-center gap-5 shadow-md active:scale-[0.99] transition-transform cursor-pointer"
        >
          <div className="w-18 h-18 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <PhoneCall className="w-11 h-11 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">
              SAMU · 192
            </div>
            <div className="text-lg text-white/95 font-medium mt-1">
              Emergência médica (ambulância) + aviso à família
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setSelectedType("bombeiros")}
          className="w-full min-h-[116px] p-6 rounded-3xl bg-[#1d5fd6] hover:bg-[#164bb0] text-white text-left flex items-center gap-5 shadow-md active:scale-[0.99] transition-transform cursor-pointer"
        >
          <div className="w-18 h-18 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Flame className="w-11 h-11 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">
              BOMBEIROS · 193
            </div>
            <div className="text-lg text-white/95 font-medium mt-1">
              Queda, resgate ou acidente + aviso à família
            </div>
          </div>
        </button>
      </div>

      {/* Giant Readable Health Card for Paramedics / Caregivers */}
      {selectedElder ? (
        <section className="cm-card p-6 sm:p-7 border-2 border-[var(--line-2)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display font-extrabold text-2xl text-[var(--ink)]">
              Cartão de Saúde para o Socorrista
            </h2>
            {isSpeechSupported() ? (
              <button
                type="button"
                onClick={() => speakPortuguese(healthCardSpeech)}
                className="min-h-[48px] px-4 rounded-xl bg-[var(--card-2)] border border-[var(--line-2)] text-[var(--ink)] font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Volume2 className="w-5 h-5 text-[var(--accent)]" />
                <span>Ouvir ficha</span>
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-lg">
            <div className="p-4 rounded-2xl bg-[var(--card-2)]">
              <div className="text-sm font-bold text-[var(--ink-3)]">Nome</div>
              <div className="font-extrabold text-xl text-[var(--ink)]">{selectedElder.full_name}</div>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--tile-4)]">
              <div className="text-sm font-bold text-[var(--bad)]">Tipo Sanguíneo</div>
              <div className="font-display font-extrabold text-2xl text-[var(--bad)]">
                {selectedElder.blood_type || "Não informado"}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--card-2)]">
              <div className="text-sm font-bold text-[var(--ink-3)]">Alergias</div>
              <div className="font-bold text-[var(--ink)]">
                {selectedElder.allergies || "Nenhuma declarada"}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--card-2)]">
              <div className="text-sm font-bold text-[var(--ink-3)]">Condições de Saúde</div>
              <div className="font-bold text-[var(--ink)]">
                {selectedElder.chronic_conditions || "Não informadas"}
              </div>
            </div>
          </div>

          {tenant?.emergency_notes ? (
            <div className="p-4 rounded-2xl bg-[var(--tile-3)] flex items-start gap-3 text-lg text-[var(--ink)]">
              <MapPin className="w-6 h-6 text-[var(--warn)] shrink-0 mt-0.5" />
              <span>
                <strong>Endereço / Portaria:</strong> {tenant.emergency_notes}
              </span>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Simple Giant Confirmation Modal */}
      <ModalDialog
        open={Boolean(selectedType)}
        onClose={() => setSelectedType(null)}
        title={
          selectedType === "samu"
            ? "Ligar para SAMU 192"
            : selectedType === "bombeiros"
              ? "Ligar para Bombeiros 193"
              : "Chamar Família Agora"
        }
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-5">
          <p className="text-lg text-[var(--ink-2)] leading-relaxed">
            {selectedType === "family"
              ? `Vamos avisar ${primaryCaregiver?.full_name || "sua família"} imediatamente e você também pode fazer a ligação.`
              : "Você pode ligar direto pelo telefone e também avisar sua família ao mesmo tempo."}
          </p>

          {directHref ? (
            <a
              href={directHref}
              className="w-full min-h-[72px] px-6 rounded-2xl bg-[#c92a2a] hover:bg-[#a61e1e] text-white font-display font-extrabold text-xl flex items-center justify-center gap-3"
            >
              <PhoneCall className="w-7 h-7" />
              <span>
                {selectedType === "samu"
                  ? "LIGAR AGORA PARA 192"
                  : selectedType === "bombeiros"
                    ? "LIGAR AGORA PARA 193"
                    : `LIGAR PARA ${primaryCaregiver?.full_name.split(" ")[0].toUpperCase() || "FAMÍLIA"}`}
              </span>
            </a>
          ) : null}

          <button
            type="button"
            disabled={sending}
            onClick={handleConfirmEmergency}
            className="w-full min-h-[72px] px-6 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-extrabold text-xl flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
          >
            <HeartHandshake className="w-7 h-7" />
            <span>{sending ? "Avisando..." : "AVISAR TODA A FAMÍLIA AGORA"}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedType(null)}
            className="w-full min-h-[60px] rounded-2xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] font-bold text-lg cursor-pointer"
          >
            Cancelar / Voltar
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
