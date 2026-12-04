import React, { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Volume2,
  VolumeX,
  Type,
  Contrast,
  Lock,
  Home,
  Pill,
  Droplets,
  PhoneCall,
} from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useTheme } from "../contexts/ThemeContext";
import { TutorPinModal } from "./TutorPinModal";
import { isSpeechSupported, speakPortuguese, stopSpeaking } from "../utils/accessibility";

interface ElderShellProps {
  children: React.ReactNode;
  pageSpeechText?: string;
}

export function ElderShell({ children, pageSpeechText }: ElderShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { selectedElder, tenant } = useApp();
  const {
    textScale,
    highContrast,
    setPortalMode,
    cycleTextScale,
    toggleHighContrast,
  } = useTheme();

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const isHome = location.pathname === "/idoso" || location.pathname === "/idoso/";

  useEffect(() => {
    setPortalMode("elder");
  }, [setPortalMode]);

  useEffect(() => {
    // Stop narration whenever elder changes screen
    stopSpeaking();
    setSpeaking(false);
  }, [location.pathname]);

  const handleOpenTutor = () => {
    stopSpeaking();
    if (tenant?.tutor_pin_enabled) {
      setPinModalOpen(true);
    } else {
      setPortalMode("tutor");
      navigate("/tutor/dashboard");
    }
  };

  const handleToggleSpeech = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const textToRead =
      pageSpeechText ||
      document.getElementById("elder-main-content")?.innerText?.slice(0, 600) ||
      "Bem-vindo ao RCS Prime Cuidar +.";
    const started = speakPortuguese(textToRead, () => setSpeaking(false));
    setSpeaking(started);
  };

  const scaleLabel =
    textScale === "xlarge" ? "Letra A++" : textScale === "large" ? "Letra A+" : "Letra A";

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      {/* Keyboard & Screen-Reader Skip Link */}
      <a href="#elder-main-content" className="cm-skip-link">
        Pular para o conteúdo principal
      </a>

      {/* Clean, Distraction-Free Elder Top Bar */}
      <header className="sticky top-0 z-40 bg-[var(--card)] border-b-2 border-[var(--line-2)] px-4 sm:px-6 py-3">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Left: Giant Back Button on sub-pages OR Elder Greeting Brand on Home */}
          {!isHome ? (
            <button
              type="button"
              onClick={() => navigate("/idoso")}
              className="min-h-[56px] px-5 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-lg inline-flex items-center gap-2.5 shadow-sm cursor-pointer"
            >
              <ArrowLeft className="w-6 h-6 shrink-0" />
              <span>Voltar ao Início</span>
            </button>
          ) : (
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center font-display font-extrabold text-xl shrink-0">
                C+
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-xl leading-tight text-[var(--ink)] truncate">
                  {selectedElder?.full_name.split(" ").slice(0, 3).join(" ") || "RCS Prime Cuidar +"}
                </div>
                <div className="text-sm font-semibold text-[var(--ink-3)] leading-tight">
                  Tela Fácil de Cuidado
                </div>
              </div>
            </div>
          )}

          {/* Right: Real Inclusive Accessibility Controls (Always Labeled, Big Targets) */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            {isSpeechSupported() ? (
              <button
                type="button"
                onClick={handleToggleSpeech}
                aria-pressed={speaking}
                aria-label={speaking ? "Parar leitura em voz alta" : "Ouvir esta tela em voz alta"}
                className={`min-h-[48px] sm:min-h-[52px] px-3 sm:px-4 rounded-2xl border-2 font-bold text-[15px] sm:text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  speaking
                    ? "bg-[var(--accent)] text-white border-transparent"
                    : "bg-[var(--card-2)] text-[var(--ink)] border-[var(--line-2)] hover:bg-[var(--card-3)]"
                }`}
              >
                {speaking ? <VolumeX className="w-5 h-5 shrink-0" /> : <Volume2 className="w-5 h-5 shrink-0" />}
                <span className="truncate">{speaking ? "Parar" : "Ouvir"}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={cycleTextScale}
              aria-label={`Mudar tamanho das letras. Atual: ${scaleLabel}`}
              className="min-h-[48px] sm:min-h-[52px] px-3 sm:px-4 rounded-2xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border-2 border-[var(--line-2)] text-[var(--ink)] font-bold text-[15px] sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Type className="w-5 h-5 text-[var(--accent)] shrink-0" />
              <span className="truncate">{scaleLabel}</span>
            </button>

            <button
              type="button"
              onClick={toggleHighContrast}
              aria-pressed={highContrast}
              aria-label={highContrast ? "Desativar alto contraste" : "Ativar alto contraste"}
              className={`min-h-[48px] sm:min-h-[52px] px-3 sm:px-4 rounded-2xl border-2 font-bold text-[15px] sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer ${
                highContrast
                  ? "bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)]"
                  : "bg-[var(--card-2)] text-[var(--ink)] border-[var(--line-2)] hover:bg-[var(--card-3)]"
              }`}
            >
              <Contrast className="w-5 h-5 shrink-0" />
              <span className="truncate">Contraste</span>
            </button>

            <button
              type="button"
              onClick={handleOpenTutor}
              aria-label="Entrar na Área do Tutor e Cuidador"
              className="min-h-[48px] sm:min-h-[52px] px-3 sm:px-4 rounded-2xl bg-[var(--card)] hover:bg-[var(--card-2)] border-2 border-[var(--line-2)] text-[var(--ink-2)] font-bold text-[15px] sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span className="truncate">Tutor</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main
        id="elder-main-content"
        className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 pb-32"
      >
        {children}
      </main>

      {/* Giant Accessible Bottom Navigation Bar (4 Essential Actions Only) */}
      <nav
        aria-label="Menu rápido do idoso"
        data-testid="elder-bottom-nav"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[var(--card)] border-t-2 border-[var(--line-2)] px-2 sm:px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="max-w-4xl mx-auto grid grid-cols-4 gap-1.5 sm:gap-2">
          <NavLink
            to="/idoso"
            end
            className={({ isActive }) =>
              `min-h-[64px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1 sm:px-2 py-2 font-display font-bold text-[13px] sm:text-[16px] transition-colors overflow-hidden ${
                isActive
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--card-2)] text-[var(--ink)] hover:bg-[var(--card-3)]"
              }`
            }
          >
            <Home className="w-6 h-6 shrink-0" />
            <span className="leading-tight truncate max-w-full">Início</span>
          </NavLink>

          <NavLink
            to="/idoso/remedios"
            className={({ isActive }) =>
              `min-h-[64px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1 sm:px-2 py-2 font-display font-bold text-[13px] sm:text-[16px] transition-colors overflow-hidden ${
                isActive
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--card-2)] text-[var(--ink)] hover:bg-[var(--card-3)]"
              }`
            }
          >
            <Pill className="w-6 h-6 shrink-0" />
            <span className="leading-tight truncate max-w-full">Remédios</span>
          </NavLink>

          <NavLink
            to="/idoso/agua"
            className={({ isActive }) =>
              `min-h-[64px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1 sm:px-2 py-2 font-display font-bold text-[13px] sm:text-[16px] transition-colors overflow-hidden ${
                isActive
                  ? "bg-[#1d5fd6] text-white"
                  : "bg-[var(--card-2)] text-[var(--ink)] hover:bg-[var(--card-3)]"
              }`
            }
          >
            <Droplets className="w-6 h-6 shrink-0" />
            <span className="leading-tight truncate max-w-full">Água</span>
          </NavLink>

          <NavLink
            to="/idoso/ajuda"
            className={({ isActive }) =>
              `min-h-[64px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1 sm:px-2 py-2 font-display font-bold text-[13px] sm:text-[16px] transition-colors overflow-hidden ${
                isActive
                  ? "bg-[#c92a2a] text-white"
                  : "bg-[#fbe5e5] dark:bg-[#3a1618] text-[#a60d0d] dark:text-[#ff9c9c] border border-[#c92a2a]/40"
              }`
            }
          >
            <PhoneCall className="w-6 h-6 shrink-0" />
            <span className="leading-tight truncate max-w-full">Ajuda</span>
          </NavLink>
        </div>
      </nav>

      <TutorPinModal
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        onUnlocked={() => {
          setPinModalOpen(false);
          setPortalMode("tutor");
          navigate("/tutor/dashboard");
        }}
      />
    </div>
  );
}
