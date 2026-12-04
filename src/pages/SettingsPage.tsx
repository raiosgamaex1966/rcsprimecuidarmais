import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  UserPlus,
  Save,
  Sun,
  Moon,
  Type,
  Contrast,
  Volume2,
  Sparkles,
  Lock,
  HeartHandshake,
} from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useTheme } from "../contexts/ThemeContext";
import { ModalDialog } from "../components/ModalDialog";
import type { AccessibilityTextScale, PortalMode } from "../types/care";

export function SettingsPage() {
  const navigate = useNavigate();
  const { tenant, isDemo, selectedElder, saveElder, updateWorkspaceSettings } = useApp();
  const {
    theme,
    careMode,
    textScale,
    highContrast,
    voiceEnabled,
    reducedMotion,
    setThemeMode,
    setCareMode,
    setPortalMode,
    setTextScale,
    setHighContrast,
    setVoiceEnabled,
    setReducedMotion,
  } = useTheme();

  // Workspace & Portal PIN form
  const [wsName, setWsName] = useState(tenant?.name ?? "");
  const [emergencyNotes, setEmergencyNotes] = useState(tenant?.emergency_notes ?? "");
  const [portalDefault, setPortalDefault] = useState<PortalMode>(tenant?.portal_default ?? "elder");
  const [pinEnabled, setPinEnabled] = useState<boolean>(Boolean(tenant?.tutor_pin_enabled));
  const [newPin, setNewPin] = useState("");

  // Active Elder edit form + accessibility profile
  const [elderName, setElderName] = useState(selectedElder?.full_name ?? "");
  const [birthDate, setBirthDate] = useState(selectedElder?.birth_date ?? "");
  const [bloodType, setBloodType] = useState(selectedElder?.blood_type ?? "");
  const [allergies, setAllergies] = useState(selectedElder?.allergies ?? "");
  const [conditions, setConditions] = useState(selectedElder?.chronic_conditions ?? "");
  const [healthPlan, setHealthPlan] = useState(selectedElder?.health_plan ?? "");
  const [waterGoal, setWaterGoal] = useState(String(selectedElder?.daily_water_goal_ml ?? 2000));
  const [cupMl, setCupMl] = useState(String(selectedElder?.accessibility_cup_ml ?? 250));
  const [instructions, setInstructions] = useState(selectedElder?.emergency_instructions ?? "");

  // New Elder modal
  const [newElderOpen, setNewElderOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newBlood, setNewBlood] = useState("");
  const [newGoal, setNewGoal] = useState("2000");

  useEffect(() => {
    setWsName(tenant?.name ?? "");
    setEmergencyNotes(tenant?.emergency_notes ?? "");
    setPortalDefault(tenant?.portal_default ?? "elder");
    setPinEnabled(Boolean(tenant?.tutor_pin_enabled));
  }, [tenant]);

  useEffect(() => {
    if (!selectedElder) return;
    setElderName(selectedElder.full_name);
    setBirthDate(selectedElder.birth_date ?? "");
    setBloodType(selectedElder.blood_type);
    setAllergies(selectedElder.allergies);
    setConditions(selectedElder.chronic_conditions);
    setHealthPlan(selectedElder.health_plan);
    setWaterGoal(String(selectedElder.daily_water_goal_ml));
    setCupMl(String(selectedElder.accessibility_cup_ml ?? 250));
    setInstructions(selectedElder.emergency_instructions);
  }, [selectedElder]);

  const handleSaveAccessibility = async () => {
    if (!selectedElder) return;
    await saveElder({
      id: selectedElder.id,
      full_name: selectedElder.full_name,
      accessibility_text_scale: textScale,
      accessibility_high_contrast: highContrast,
      accessibility_voice_enabled: voiceEnabled,
      accessibility_reduced_motion: reducedMotion,
      accessibility_cup_ml: Math.min(600, Math.max(100, Number(cupMl) || 250)),
    });
  };

  const handleSaveElder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elderName.trim()) return;
    await saveElder({
      id: selectedElder?.id,
      full_name: elderName.trim(),
      birth_date: birthDate || null,
      blood_type: bloodType.trim(),
      allergies: allergies.trim(),
      chronic_conditions: conditions.trim(),
      health_plan: healthPlan.trim(),
      daily_water_goal_ml: Math.min(5000, Math.max(500, Number(waterGoal) || 2000)),
      accessibility_cup_ml: Math.min(600, Math.max(100, Number(cupMl) || 250)),
      emergency_instructions: instructions.trim(),
    });
  };

  const handleCreateElder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const ok = await saveElder({
      full_name: newName.trim(),
      blood_type: newBlood.trim(),
      daily_water_goal_ml: Math.min(5000, Math.max(500, Number(newGoal) || 2000)),
      accessibility_text_scale: "large",
      accessibility_voice_enabled: true,
      accessibility_cup_ml: 250,
    });
    if (ok) {
      setNewElderOpen(false);
      setNewName("");
      setNewBlood("");
    }
  };

  const handleSavePortalSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updateWorkspaceSettings({
      name: wsName,
      emergency_notes: emergencyNotes,
      portal_default: portalDefault,
      tutor_pin_enabled: pinEnabled,
      ...(newPin.trim() ? { tutor_pin: newPin.trim() } : {}),
    });
    if (ok) {
      setNewPin("");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-3xl md:text-4xl text-[var(--ink)]">
            Configurações, Acessibilidade &amp; Segurança
          </h1>
          <p className="text-base text-[var(--ink-3)] mt-1">
            Personalize a Tela Fácil do Idoso, o código PIN do Tutor, o tema visual e a ficha clínica completa.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => {
              setPortalMode("elder");
              navigate("/idoso");
            }}
            className="min-h-[52px] px-5 rounded-2xl bg-[var(--tile-1)] border-2 border-[var(--accent)] text-[var(--ink)] font-display font-bold text-base inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HeartHandshake className="w-5 h-5 text-[var(--accent)]" />
            <span>Pré-visualizar Tela do Idoso</span>
          </button>

          <button
            type="button"
            onClick={() => setNewElderOpen(true)}
            className="min-h-[52px] px-5 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-5 h-5" />
            <span>Adicionar Idoso</span>
          </button>
        </div>
      </div>

      {/* Dedicated Inclusive Accessibility Profile for the Elder Portal */}
      <section className="cm-card p-5 md:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-xl text-[var(--ink)]">
              Acessibilidade da Tela do Idoso ({selectedElder?.full_name ?? "Idoso"})
            </h2>
            <p className="text-sm text-[var(--ink-3)] mt-0.5">
              Ajuste para baixa visão, dificuldade motora, sensibilidade visual ou leitura assistida por voz.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSaveAccessibility}
            className="min-h-[48px] px-5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold inline-flex items-center gap-2 cursor-pointer shrink-0"
          >
            <Save className="w-4 h-4" />
            <span>Salvar Acessibilidade</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              { id: "normal", label: "Letra Grande (18px)", desc: "Confortável para leitura diária" },
              { id: "large", label: "Letra Muito Grande (20px)", desc: "Recomendado para maioria dos idosos" },
              { id: "xlarge", label: "Letra Gigante (23px)", desc: "Ideal para baixa visão severa" },
            ] as Array<{ id: AccessibilityTextScale; label: string; desc: string }>
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTextScale(opt.id)}
              className={`p-4 rounded-2xl border-2 text-left transition-colors cursor-pointer ${
                textScale === opt.id
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--line)] bg-[var(--card-2)]"
              }`}
            >
              <div className="font-display font-bold text-base text-[var(--ink)]">{opt.label}</div>
              <div className="text-xs text-[var(--ink-2)] mt-1">{opt.desc}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            aria-pressed={highContrast}
            onClick={() => setHighContrast(!highContrast)}
            className={`p-4 rounded-2xl border-2 text-left transition-colors cursor-pointer space-y-1.5 ${
              highContrast
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--line)] bg-[var(--card-2)]"
            }`}
          >
            <Contrast className="w-5 h-5 text-[var(--accent)]" />
            <div className="font-bold text-sm text-[var(--ink)]">
              Alto Contraste AAA: {highContrast ? "Ativo" : "Desligado"}
            </div>
            <div className="text-xs text-[var(--ink-3)]">Bordas fortes e contraste máximo</div>
          </button>

          <button
            type="button"
            aria-pressed={voiceEnabled}
            onClick={() => setVoiceEnabled(!voiceEnabled)}
            className={`p-4 rounded-2xl border-2 text-left transition-colors cursor-pointer space-y-1.5 ${
              voiceEnabled
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--line)] bg-[var(--card-2)]"
            }`}
          >
            <Volume2 className="w-5 h-5 text-[var(--accent)]" />
            <div className="font-bold text-sm text-[var(--ink)]">
              Leitura por Voz: {voiceEnabled ? "Ativa" : "Desligada"}
            </div>
            <div className="text-xs text-[var(--ink-3)]">Fala confirmações e instruções em pt-BR</div>
          </button>

          <button
            type="button"
            aria-pressed={reducedMotion}
            onClick={() => setReducedMotion(!reducedMotion)}
            className={`p-4 rounded-2xl border-2 text-left transition-colors cursor-pointer space-y-1.5 ${
              reducedMotion
                ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                : "border-[var(--line)] bg-[var(--card-2)]"
            }`}
          >
            <Sparkles className="w-5 h-5 text-[var(--accent)]" />
            <div className="font-bold text-sm text-[var(--ink)]">
              Reduzir Animações: {reducedMotion ? "Ativo" : "Normal"}
            </div>
            <div className="text-xs text-[var(--ink-3)]">Evita tontura e desconforto visual</div>
          </button>

          <div className="p-4 rounded-2xl border-2 border-[var(--line)] bg-[var(--card-2)] space-y-1.5">
            <label htmlFor="elder-cup-ml" className="block font-bold text-sm text-[var(--ink)]">
              Tamanho do copo de água
            </label>
            <select
              id="elder-cup-ml"
              value={cupMl}
              onChange={(e) => setCupMl(e.target.value)}
              className="cm-input py-1.5 text-sm font-mono-num"
            >
              <option value="200">200 ml (copo americano)</option>
              <option value="250">250 ml (copo padrão)</option>
              <option value="300">300 ml (copo grande)</option>
              <option value="350">350 ml (caneca / garrafinha)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Appearance & Tutor Display Cards */}
      <section className="cm-card p-5 md:p-6 space-y-5">
        <h2 className="font-display font-bold text-xl text-[var(--ink)]">
          Aparência do Painel do Tutor
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <div className="text-sm font-semibold text-[var(--ink-2)]">Tema da interface</div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={(e) => setThemeMode("light", e.currentTarget)}
                className={`p-3.5 rounded-2xl border-2 text-left transition-colors cursor-pointer ${
                  theme === "light" ? "border-[var(--accent)] bg-[var(--card-2)]" : "border-[var(--line)] bg-[var(--card)]"
                }`}
              >
                <div className="h-16 rounded-xl bg-[#ebebe8] p-2 flex gap-1.5 border border-black/10 mb-2.5">
                  <div className="w-5 rounded-md bg-white border border-black/10" />
                  <div className="flex-1 flex flex-col gap-1.5">
                    <div className="h-3 w-1/2 rounded bg-[#1d6b52]" />
                    <div className="flex-1 rounded-md bg-white border border-black/10" />
                  </div>
                </div>
                <div className="flex items-center gap-2 font-bold text-sm text-[var(--ink)]">
                  <Sun className="w-4 h-4 text-[var(--warn)]" />
                  <span>Tema Claro</span>
                </div>
              </button>

              <button
                type="button"
                onClick={(e) => setThemeMode("dark", e.currentTarget)}
                className={`p-3.5 rounded-2xl border-2 text-left transition-colors cursor-pointer ${
                  theme === "dark" ? "border-[var(--accent)] bg-[var(--card-2)]" : "border-[var(--line)] bg-[var(--card)]"
                }`}
              >
                <div className="h-16 rounded-xl bg-[#101312] p-2 flex gap-1.5 border border-white/10 mb-2.5">
                  <div className="w-5 rounded-md bg-[#181d1b] border border-white/10" />
                  <div className="flex-1 flex flex-col gap-1.5">
                    <div className="h-3 w-1/2 rounded bg-[#218062]" />
                    <div className="flex-1 rounded-md bg-[#181d1b] border border-white/10" />
                  </div>
                </div>
                <div className="flex items-center gap-2 font-bold text-sm text-[var(--ink)]">
                  <Moon className="w-4 h-4 text-[var(--info)]" />
                  <span>Tema Escuro</span>
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-sm font-semibold text-[var(--ink-2)]">Densidade do Painel do Tutor</div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCareMode("senior")}
                className={`p-4 rounded-2xl border-2 text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[116px] ${
                  careMode === "senior"
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--line)] bg-[var(--card)]"
                }`}
              >
                <Type className="w-6 h-6 text-[var(--accent)]" />
                <div>
                  <div className="font-display font-bold text-lg text-[var(--ink)]">Letras Maiores</div>
                  <div className="text-xs text-[var(--ink-2)]">Leitura mais confortável</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setCareMode("caregiver")}
                className={`p-4 rounded-2xl border-2 text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[116px] ${
                  careMode === "caregiver"
                    ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                    : "border-[var(--line)] bg-[var(--card)]"
                }`}
              >
                <Type className="w-5 h-5 text-[var(--ink-2)]" />
                <div>
                  <div className="font-display font-bold text-base text-[var(--ink)]">Visão Compacta</div>
                  <div className="text-xs text-[var(--ink-2)]">Mais informações por tela</div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Workspace, Default Portal & Tutor PIN Lock */}
      <form onSubmit={handleSavePortalSecurity} className="cm-card p-5 md:p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Lock className="w-5 h-5 text-[var(--accent)]" />
          <h2 className="font-display font-bold text-xl text-[var(--ink)]">
            Espaço Familiar &amp; Proteção da Área do Tutor (PIN)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ws-name" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Nome do espaço
            </label>
            <input
              id="ws-name"
              className="cm-input"
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="ws-em" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Endereço / portaria para emergências
            </label>
            <input
              id="ws-em"
              className="cm-input"
              value={emergencyNotes}
              onChange={(e) => setEmergencyNotes(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[var(--line)]">
          <div>
            <label htmlFor="ws-portal-default" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Tela inicial padrão ao abrir
            </label>
            <select
              id="ws-portal-default"
              className="cm-input"
              value={portalDefault}
              onChange={(e) => setPortalDefault(e.target.value as PortalMode)}
            >
              <option value="elder">Tela Fácil do Idoso</option>
              <option value="tutor">Painel do Tutor / Cuidador</option>
            </select>
          </div>

          <div className="flex flex-col justify-end">
            <label className="flex items-center gap-3 min-h-[48px] px-4 rounded-xl bg-[var(--card-2)] border border-[var(--line)] cursor-pointer">
              <input
                type="checkbox"
                checked={pinEnabled}
                onChange={(e) => setPinEnabled(e.target.checked)}
                className="w-5 h-5 accent-[var(--accent)]"
              />
              <span className="text-sm font-semibold text-[var(--ink)]">
                Pedir PIN ao sair da Tela do Idoso
              </span>
            </label>
          </div>

          <div>
            <label htmlFor="ws-tutor-pin" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Novo código PIN (4 a 6 números)
            </label>
            <input
              id="ws-tutor-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder={isDemo ? "Atual na demo: 1234" : "Deixe vazio para manter"}
              className="cm-input font-mono-num"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Salvar Espaço e Segurança</span>
          </button>
        </div>
      </form>

      {/* Elder Clinical Profile Form */}
      <form onSubmit={handleSaveElder} className="cm-card p-5 md:p-6 space-y-4">
        <h2 className="font-display font-bold text-xl text-[var(--ink)]">
          Ficha Clínica do Idoso Selecionado
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="el-name" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Nome completo
            </label>
            <input
              id="el-name"
              className="cm-input"
              value={elderName}
              onChange={(e) => setElderName(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="el-birth" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Data de nascimento
            </label>
            <input
              id="el-birth"
              type="date"
              className="cm-input"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="el-blood" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Tipo sanguíneo
            </label>
            <input
              id="el-blood"
              className="cm-input"
              value={bloodType}
              onChange={(e) => setBloodType(e.target.value)}
              placeholder="Ex.: O+"
            />
          </div>
          <div>
            <label htmlFor="el-water" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Meta diária de água (ml)
            </label>
            <input
              id="el-water"
              type="number"
              min={500}
              max={5000}
              step={100}
              className="cm-input font-mono-num"
              value={waterGoal}
              onChange={(e) => setWaterGoal(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="el-plan" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Plano de saúde / SUS
            </label>
            <input
              id="el-plan"
              className="cm-input"
              value={healthPlan}
              onChange={(e) => setHealthPlan(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="el-alg" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Alergias conhecidas
            </label>
            <input
              id="el-alg"
              className="cm-input"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="Ex.: Dipirona, Sulfa"
            />
          </div>
          <div>
            <label htmlFor="el-cond" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Condições crônicas
            </label>
            <input
              id="el-cond"
              className="cm-input"
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              placeholder="Ex.: Hipertensão, Diabetes tipo 2"
            />
          </div>
        </div>

        <div>
          <label htmlFor="el-inst" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
            Instruções importantes para emergência (exibidas nos botões SAMU/Bombeiros)
          </label>
          <textarea
            id="el-inst"
            rows={2}
            className="cm-input"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Salvar Ficha Clínica</span>
          </button>
        </div>
      </form>

      <ModalDialog
        open={newElderOpen}
        onClose={() => setNewElderOpen(false)}
        title="Adicionar Novo Idoso ao Espaço"
      >
        <form onSubmit={handleCreateElder} className="space-y-4">
          <div>
            <label htmlFor="ne-name" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Nome completo
            </label>
            <input
              id="ne-name"
              className="cm-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ex.: Seu José Antônio"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="ne-blood" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Tipo sanguíneo
              </label>
              <input
                id="ne-blood"
                className="cm-input"
                value={newBlood}
                onChange={(e) => setNewBlood(e.target.value)}
                placeholder="A+"
              />
            </div>
            <div>
              <label htmlFor="ne-goal" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Meta de água (ml)
              </label>
              <input
                id="ne-goal"
                type="number"
                className="cm-input font-mono-num"
                value={newGoal}
                onChange={(e) => setNewGoal(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setNewElderOpen(false)}
              className="min-h-[48px] px-5 rounded-xl bg-[var(--card-2)] font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] text-white font-bold cursor-pointer"
            >
              Cadastrar
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
