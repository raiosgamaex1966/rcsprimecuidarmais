import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Smile, Meh, Frown, HandHeart, CheckCircle2, PhoneCall } from "lucide-react";
import { useApp } from "../../contexts/AppContext";
import { useTheme } from "../../contexts/ThemeContext";
import type { WellnessCategory } from "../../types/care";

interface FeelingOption {
  id: string;
  label: string;
  description: string;
  category: WellnessCategory;
  severity: "normal" | "atencao" | "urgente";
  valueText: string;
  speechReply: string;
  icon: React.ComponentType<{ className?: string }>;
  cardClass: string;
  iconBg: string;
}

const FEELING_OPTIONS: FeelingOption[] = [
  {
    id: "bem",
    label: "Estou Bem",
    description: "Me sentindo disposto(a) e tranquilo(a) hoje",
    category: "humor",
    severity: "normal",
    valueText: "Bem e disposto",
    speechReply: "Que ótimo saber que você está bem! Já avisamos sua família.",
    icon: Smile,
    cardClass: "cm-tile-1 border-[var(--accent)]/40",
    iconBg: "bg-[var(--accent)] text-white",
  },
  {
    id: "cansado",
    label: "Mais ou Menos",
    description: "Um pouco cansado(a) ou sem muito apetite",
    category: "humor",
    severity: "atencao",
    valueText: "Um pouco cansado",
    speechReply: "Anotado! Avisamos seu cuidador para acompanhar você com carinho.",
    icon: Meh,
    cardClass: "cm-tile-3 border-[var(--warn)]/50",
    iconBg: "bg-[#b86814] text-white",
  },
  {
    id: "dor",
    label: "Com Dor ou Tontura",
    description: "Não estou me sentindo bem agora",
    category: "sintoma",
    severity: "urgente",
    valueText: "Relatou dor ou mal-estar",
    speechReply: "Registramos que você está com dor ou tontura. Se precisar, toque no botão vermelho para chamar sua família.",
    icon: Frown,
    cardClass: "cm-tile-4 border-[var(--bad)]",
    iconBg: "bg-[#c92a2a] text-white",
  },
  {
    id: "ajuda",
    label: "Preciso de Ajuda em Casa",
    description: "Preciso que alguém venha ou me ligue",
    category: "necessidade",
    severity: "urgente",
    valueText: "Solicitou apoio da família",
    speechReply: "Seu pedido de ajuda foi registrado para a família! Você também pode ligar agora tocando no botão vermelho.",
    icon: HandHeart,
    cardClass: "cm-tile-2 border-[var(--info)]",
    iconBg: "bg-[#1d5fd6] text-white",
  },
];

export function ElderCheckinPage() {
  const navigate = useNavigate();
  const { selectedElder, addWellnessLog } = useApp();
  const { speakIfEnabled } = useTheme();
  const [savedOption, setSavedOption] = useState<FeelingOption | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const handleSelect = async (opt: FeelingOption) => {
    if (!selectedElder) return;
    setSavingId(opt.id);
    try {
      const ok = await addWellnessLog({
        elder_id: selectedElder.id,
        category: opt.category,
        title: `Registro do idoso: ${opt.label}`,
        value_text: opt.valueText,
        severity: opt.severity,
        notes: opt.description,
      });
      if (ok) {
        setSavedOption(opt);
        speakIfEnabled(opt.speechReply);
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-[var(--ink)]">
          Como você está se sentindo agora?
        </h1>
        <p className="text-lg text-[var(--ink-2)] mt-1.5">
          Toque na figura que mais combina com você. Sua família verá na hora.
        </p>
      </div>

      {savedOption ? (
        <div
          role="status"
          className="cm-card p-6 border-2 border-[var(--accent)] space-y-4"
        >
          <div className="flex items-start gap-4">
            <CheckCircle2 className="w-10 h-10 text-[var(--accent)] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display font-extrabold text-2xl text-[var(--ink)]">
                Aviso enviado: {savedOption.label}
              </h2>
              <p className="text-lg text-[var(--ink-2)] mt-1">
                {savedOption.speechReply}
              </p>
            </div>
          </div>

          {savedOption.severity === "urgente" ? (
            <button
              type="button"
              onClick={() => navigate("/idoso/ajuda")}
              className="w-full min-h-[76px] px-6 rounded-2xl bg-[#c92a2a] hover:bg-[#a61e1e] text-white font-display font-extrabold text-xl flex items-center justify-center gap-3 cursor-pointer"
            >
              <PhoneCall className="w-7 h-7" />
              <span>LIGAR PARA A FAMÍLIA OU SAMU AGORA</span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {FEELING_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const isBusy = savingId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={isBusy}
              onClick={() => handleSelect(opt)}
              className={`${opt.cardClass} text-left p-6 min-h-[155px] rounded-3xl border-2 flex items-center gap-5 shadow-sm active:scale-[0.99] transition-transform cursor-pointer disabled:opacity-60`}
            >
              <div className={`w-18 h-18 rounded-3xl flex items-center justify-center shrink-0 ${opt.iconBg}`}>
                <Icon className="w-10 h-10" />
              </div>
              <div className="min-w-0">
                <div className="font-display font-extrabold text-2xl text-[var(--ink)] leading-tight">
                  {isBusy ? "Enviando..." : opt.label}
                </div>
                <p className="text-base font-medium text-[var(--ink-2)] mt-1.5 leading-snug">
                  {opt.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
