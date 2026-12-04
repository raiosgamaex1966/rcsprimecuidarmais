import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Send,
  RefreshCw,
  ShieldCheck,
  Bot,
  Workflow,
  BellRing,
  Play,
  Pause,
  Square,
  Copy,
  Check,
  Trash2,
  Plus,
  RotateCcw,
} from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useToast } from "../contexts/ToastContext";
import { formatPhoneBR, sanitizePhoneNumber } from "../utils/phone";
import {
  computeRandomDelayMs,
  estimateCampaignDurationSec,
  formatDurationPT,
  isWithinQuietHours,
  resolveSpintax,
} from "../utils/antiban";
import { getEdgeFunctionBaseUrl } from "../services/supabaseClient";
import type { AiAgentConfig, AntiBanSettings, KnowledgeArticle } from "../types/care";

type MainTab = "conexao" | "disparos" | "eventos" | "ia";

export function WhatsAppCenterPage() {
  const {
    tenant,
    overview,
    evolutionConfig,
    evolutionUsage,
    evolutionInstances,
    messages,
    aiConfig,
    knowledgeBase,
    workflow,
    saveEvolutionConfig,
    listEvolutionInstances,
    sendWhatsAppMessage,
    saveAiConfig,
    addKnowledgeArticle,
    toggleKnowledgeArticle,
    deleteKnowledgeArticle,
    saveWorkflow,
    simulateAiAssistant,
  } = useApp();
  const { notify } = useToast();

  const [activeTab, setActiveTab] = useState<MainTab>("disparos");
  const [dispatchSubTab, setDispatchSubTab] = useState<"individual" | "massa" | "antiban">("individual");

  // Evolution Connection state
  const [baseUrl, setBaseUrl] = useState(evolutionConfig.base_url);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [selectedInstance, setSelectedInstance] = useState(evolutionConfig.selected_instance);
  const [listingInstances, setListingInstances] = useState(false);

  // Events state
  const [autoMedTaken, setAutoMedTaken] = useState(evolutionConfig.auto_on_med_taken);
  const [autoMedMissed, setAutoMedMissed] = useState(evolutionConfig.auto_on_med_missed);
  const [autoEmergency, setAutoEmergency] = useState(evolutionConfig.auto_on_emergency);
  const [autoAppt, setAutoAppt] = useState(evolutionConfig.auto_on_appointment);
  const [tplMedTaken, setTplMedTaken] = useState(evolutionConfig.tpl_med_taken);
  const [tplMedMissed, setTplMedMissed] = useState(evolutionConfig.tpl_med_missed);
  const [tplEmergency, setTplEmergency] = useState(evolutionConfig.tpl_emergency);
  const [tplAppt, setTplAppt] = useState(evolutionConfig.tpl_appointment);

  // Anti-Ban state
  const [antiBan, setAntiBan] = useState<AntiBanSettings>({
    antiban_enabled: evolutionConfig.antiban_enabled,
    delay_min_sec: evolutionConfig.delay_min_sec,
    delay_max_sec: evolutionConfig.delay_max_sec,
    batch_size: evolutionConfig.batch_size,
    batch_pause_sec: evolutionConfig.batch_pause_sec,
    hourly_limit: evolutionConfig.hourly_limit,
    daily_limit: evolutionConfig.daily_limit,
    quiet_hours_enabled: evolutionConfig.quiet_hours_enabled,
    quiet_start_hour: evolutionConfig.quiet_start_hour,
    quiet_end_hour: evolutionConfig.quiet_end_hour,
    simulate_typing: evolutionConfig.simulate_typing,
    spintax_enabled: evolutionConfig.spintax_enabled,
    dedup_window_hours: evolutionConfig.dedup_window_hours,
  });

  // Individual send state
  const [indPhone, setIndPhone] = useState(overview.caregivers[0]?.phone_raw ?? "");
  const [indMessage, setIndMessage] = useState("{Olá|Oi} {{nome}}, passando para confirmar que os remédios de hoje estão em dia!");
  const [indRetries, setIndRetries] = useState(2);
  const [sendingInd, setSendingInd] = useState(false);

  // Bulk cadenced runner state
  const [selectedCaregiverIds, setSelectedCaregiverIds] = useState<string[]>(
    overview.caregivers.map((c) => c.id),
  );
  const [extraPhonesRaw, setExtraPhonesRaw] = useState("");
  const [bulkMessage, setBulkMessage] = useState(
    "{Olá|Oi|Tudo bem}, {{nome}}! Segue o lembrete diário da rotina de cuidados no RCS Prime Cuidar +.",
  );
  const [spintaxSeed, setSpintaxSeed] = useState(0);
  const [runnerState, setRunnerState] = useState<{
    running: boolean;
    paused: boolean;
    total: number;
    done: number;
    sent: number;
    skipped: number;
    failed: number;
    countdownSec: number;
    phaseLabel: string;
  }>({
    running: false,
    paused: false,
    total: 0,
    done: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    countdownSec: 0,
    phaseLabel: "",
  });
  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);

  // OpenAI Agent & Knowledge Base & Simulator state
  const [aiForm, setAiForm] = useState<AiAgentConfig>(aiConfig);
  const [openAiKeyInput, setOpenAiKeyInput] = useState("");
  const [kbTitle, setKbTitle] = useState("");
  const [kbCategory, setKbCategory] = useState<KnowledgeArticle["category"]>("rotina");
  const [kbContent, setKbContent] = useState("");
  const [simInput, setSimInput] = useState("");
  const [simHistory, setSimHistory] = useState<
    Array<{ role: "user" | "assistant"; content: string; actionDetected?: boolean }>
  >([]);
  const [simLoading, setSimLoading] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  useEffect(() => {
    setBaseUrl(evolutionConfig.base_url);
    setSelectedInstance(evolutionConfig.selected_instance);
    setAutoMedTaken(evolutionConfig.auto_on_med_taken);
    setAutoMedMissed(evolutionConfig.auto_on_med_missed);
    setAutoEmergency(evolutionConfig.auto_on_emergency);
    setAutoAppt(evolutionConfig.auto_on_appointment);
    setTplMedTaken(evolutionConfig.tpl_med_taken);
    setTplMedMissed(evolutionConfig.tpl_med_missed);
    setTplEmergency(evolutionConfig.tpl_emergency);
    setTplAppt(evolutionConfig.tpl_appointment);
    setAntiBan({
      antiban_enabled: evolutionConfig.antiban_enabled,
      delay_min_sec: evolutionConfig.delay_min_sec,
      delay_max_sec: evolutionConfig.delay_max_sec,
      batch_size: evolutionConfig.batch_size,
      batch_pause_sec: evolutionConfig.batch_pause_sec,
      hourly_limit: evolutionConfig.hourly_limit,
      daily_limit: evolutionConfig.daily_limit,
      quiet_hours_enabled: evolutionConfig.quiet_hours_enabled,
      quiet_start_hour: evolutionConfig.quiet_start_hour,
      quiet_end_hour: evolutionConfig.quiet_end_hour,
      simulate_typing: evolutionConfig.simulate_typing,
      spintax_enabled: evolutionConfig.spintax_enabled,
      dedup_window_hours: evolutionConfig.dedup_window_hours,
    });
  }, [evolutionConfig]);

  useEffect(() => {
    setAiForm(aiConfig);
  }, [aiConfig]);

  // Cleanup bulk runner on unmount
  useEffect(() => {
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  const indPhoneCheck = sanitizePhoneNumber(indPhone);

  const bulkRecipients = useMemo(() => {
    const valid: Array<{ phone: string; sanitized: string; name: string; caregiver_id?: string }> = [];
    const invalid: string[] = [];
    const seen = new Set<string>();

    for (const cg of overview.caregivers) {
      if (!selectedCaregiverIds.includes(cg.id)) continue;
      if (!seen.has(cg.phone_sanitized)) {
        seen.add(cg.phone_sanitized);
        valid.push({
          phone: cg.phone_raw,
          sanitized: cg.phone_sanitized,
          name: cg.full_name,
          caregiver_id: cg.id,
        });
      }
    }

    const extraLines = extraPhonesRaw
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const raw of extraLines) {
      const check = sanitizePhoneNumber(raw);
      if (check.valid && check.sanitized) {
        if (!seen.has(check.sanitized)) {
          seen.add(check.sanitized);
          valid.push({ phone: raw, sanitized: check.sanitized, name: "Familiar" });
        }
      } else {
        invalid.push(raw);
      }
    }
    return { valid, invalid };
  }, [extraPhonesRaw, overview.caregivers, selectedCaregiverIds]);

  const spintaxPreview = useMemo(() => {
    void spintaxSeed;
    return resolveSpintax(bulkMessage).replace(/\{\{nome\}\}/g, "Ana Paula");
  }, [bulkMessage, spintaxSeed]);

  const etaSec = estimateCampaignDurationSec(bulkRecipients.valid.length, antiBan);
  const quietNow =
    antiBan.antiban_enabled &&
    antiBan.quiet_hours_enabled &&
    isWithinQuietHours(new Date().getHours(), antiBan.quiet_start_hour, antiBan.quiet_end_hour);

  const webhookUrl = useMemo(() => {
    const base = getEdgeFunctionBaseUrl() || "https://SEU_PROJETO.supabase.co/functions/v1";
    const slug = tenant?.slug || "seu-espaco";
    const secret = tenant?.webhook_secret || "SEU_SEGREDO";
    return `${base}/cm-webhook-evolution?tenant=${slug}&secret=${secret}`;
  }, [tenant]);

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveEvolutionConfig({
      base_url: baseUrl,
      api_key: apiKeyInput.trim() || undefined,
      selected_instance: selectedInstance,
      ...antiBan,
    });
    setApiKeyInput("");
  };

  const handleListInstances = async () => {
    setListingInstances(true);
    try {
      await listEvolutionInstances({
        base_url: baseUrl.trim() || undefined,
        api_key: apiKeyInput.trim() || undefined,
      });
    } finally {
      setListingInstances(false);
    }
  };

  const handleSendIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!indPhoneCheck.valid || !indMessage.trim()) return;
    setSendingInd(true);
    try {
      const matched = overview.caregivers.find((c) => c.phone_sanitized === indPhoneCheck.sanitized);
      const res = await sendWhatsAppMessage({
        phone: indPhone,
        message: indMessage,
        recipient_name: matched?.full_name ?? "Familiar",
        caregiver_id: matched?.id,
        event_type: "manual",
        retries: indRetries,
      });
      if (res.ok) notify("Mensagem enviada com sucesso!", "success");
      else notify(res.error || "Não foi possível enviar.", res.status === "skipped_antiban" ? "warning" : "error");
    } finally {
      setSendingInd(false);
    }
  };

  const waitWithPauseAndCancel = async (ms: number, phase: string) => {
    let remaining = ms;
    while (remaining > 0) {
      if (cancelledRef.current) return false;
      if (pausedRef.current) {
        setRunnerState((s) => ({ ...s, phaseLabel: "Pausado pelo operador" }));
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      setRunnerState((s) => ({
        ...s,
        countdownSec: Math.ceil(remaining / 1000),
        phaseLabel: phase,
      }));
      const step = Math.min(250, remaining);
      await new Promise((r) => setTimeout(r, step));
      remaining -= step;
    }
    return !cancelledRef.current;
  };

  const startCadencedBulk = async () => {
    if (bulkRecipients.valid.length === 0 || !bulkMessage.trim()) return;
    pausedRef.current = false;
    cancelledRef.current = false;

    const list = bulkRecipients.valid;
    setRunnerState({
      running: true,
      paused: false,
      total: list.length,
      done: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      countdownSec: 0,
      phaseLabel: "Iniciando disparo seguro...",
    });

    for (let i = 0; i < list.length; i++) {
      if (cancelledRef.current) break;

      let delayAppliedMs = 0;
      if (i > 0 && antiBan.antiban_enabled) {
        const isBatchBoundary = antiBan.batch_size > 0 && i % antiBan.batch_size === 0;
        if (isBatchBoundary) {
          delayAppliedMs = antiBan.batch_pause_sec * 1000;
          const ok = await waitWithPauseAndCancel(
            delayAppliedMs,
            `Pausa de resfriamento de lote (${antiBan.batch_pause_sec}s)`,
          );
          if (!ok) break;
        } else {
          delayAppliedMs = computeRandomDelayMs(antiBan.delay_min_sec, antiBan.delay_max_sec);
          const ok = await waitWithPauseAndCancel(delayAppliedMs, "Aguardando intervalo humano Anti-Ban");
          if (!ok) break;
        }
      }

      if (cancelledRef.current) break;
      const recipient = list[i];
      setRunnerState((s) => ({
        ...s,
        countdownSec: 0,
        phaseLabel: `Enviando para ${recipient.name}...`,
      }));

      const res = await sendWhatsAppMessage({
        phone: recipient.phone,
        message: bulkMessage,
        recipient_name: recipient.name,
        caregiver_id: recipient.caregiver_id,
        event_type: "bulk",
        delay_applied_ms: delayAppliedMs,
        retries: 2,
      });

      setRunnerState((s) => ({
        ...s,
        done: i + 1,
        sent: s.sent + (res.status === "sent" ? 1 : 0),
        skipped: s.skipped + (res.status === "skipped_antiban" ? 1 : 0),
        failed: s.failed + (res.status === "failed" ? 1 : 0),
      }));
    }

    setRunnerState((s) => ({
      ...s,
      running: false,
      paused: false,
      countdownSec: 0,
      phaseLabel: cancelledRef.current ? "Campanha cancelada." : "Disparo concluído!",
    }));
    notify(
      cancelledRef.current ? "Disparo em massa cancelado." : "Disparo em massa concluído!",
      cancelledRef.current ? "warning" : "success",
    );
  };

  const handleSaveEvents = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveEvolutionConfig({
      auto_on_med_taken: autoMedTaken,
      auto_on_med_missed: autoMedMissed,
      auto_on_emergency: autoEmergency,
      auto_on_appointment: autoAppt,
      tpl_med_taken: tplMedTaken,
      tpl_med_missed: tplMedMissed,
      tpl_emergency: tplEmergency,
      tpl_appointment: tplAppt,
      ...antiBan,
    });
  };

  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAiConfig({
      ...aiForm,
      openai_api_key: openAiKeyInput.trim() || undefined,
    });
    setOpenAiKeyInput("");
  };

  const handleAddKb = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kbTitle.trim() || !kbContent.trim()) return;
    const ok = await addKnowledgeArticle({
      title: kbTitle.trim(),
      category: kbCategory,
      content: kbContent.trim(),
    });
    if (ok) {
      setKbTitle("");
      setKbContent("");
    }
  };

  const handleToggleWorkflowNode = async (nodeId: string) => {
    const updated = {
      ...workflow,
      nodes: workflow.nodes.map((n) => (n.id === nodeId ? { ...n, enabled: !n.enabled } : n)),
    };
    await saveWorkflow(updated);
  };

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!simInput.trim()) return;
    const userMsg = simInput.trim();
    setSimInput("");
    const nextHist = [...simHistory, { role: "user" as const, content: userMsg }];
    setSimHistory(nextHist);
    setSimLoading(true);
    try {
      const res = await simulateAiAssistant(
        userMsg,
        nextHist.map(({ role, content }) => ({ role, content })),
      );
      if (res.error) {
        notify(res.error, "error");
      } else {
        setSimHistory((prev) => [
          ...prev,
          { role: "assistant", content: res.reply, actionDetected: Boolean(res.care_action) },
        ]);
      }
    } finally {
      setSimLoading(false);
    }
  };

  const copyWebhook = () => {
    navigator.clipboard?.writeText(webhookUrl);
    setCopiedWebhook(true);
    notify("URL do webhook copiada!", "success");
    window.setTimeout(() => setCopiedWebhook(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-3xl md:text-4xl text-[var(--ink)]">
          WhatsApp, Anti-Ban &amp; Assistente IA
        </h1>
        <p className="text-base text-[var(--ink-3)] mt-1">
          Configure alertas automáticos para cuidadores, disparos protegidos contra bloqueios e atendimento IA de 5 nós.
        </p>
      </div>

      {/* Live Anti-Ban Telemetry Strip */}
      <section className="cm-card p-4 md:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-center">
        <div>
          <div className="text-xs font-bold text-[var(--ink-3)]">Proteção Anti-Ban</div>
          <div
            className={`font-display font-bold text-lg mt-0.5 ${
              antiBan.antiban_enabled ? "text-[var(--good)]" : "text-[var(--warn)]"
            }`}
          >
            {antiBan.antiban_enabled ? "Ativa (7 camadas)" : "Desativada"}
          </div>
        </div>
        <div>
          <div className="flex justify-between text-xs font-bold text-[var(--ink-3)] mb-1">
            <span>Cota última hora</span>
            <span className="font-mono-num">
              {evolutionUsage.sent_last_hour}/{antiBan.hourly_limit}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--card-2)] overflow-hidden">
            <div
              style={{
                width: `${Math.min(100, (evolutionUsage.sent_last_hour / Math.max(1, antiBan.hourly_limit)) * 100)}%`,
              }}
              className="h-full bg-[var(--accent)] rounded-full"
            />
          </div>
        </div>
        <div>
          <div className="flex justify-between text-xs font-bold text-[var(--ink-3)] mb-1">
            <span>Cota 24 horas</span>
            <span className="font-mono-num">
              {evolutionUsage.sent_today}/{antiBan.daily_limit}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--card-2)] overflow-hidden">
            <div
              style={{
                width: `${Math.min(100, (evolutionUsage.sent_today / Math.max(1, antiBan.daily_limit)) * 100)}%`,
              }}
              className="h-full bg-[var(--info)] rounded-full"
            />
          </div>
        </div>
        <div>
          <div className="text-xs font-bold text-[var(--ink-3)]">Cadência segura</div>
          <div className="font-mono-num text-sm font-semibold text-[var(--ink)] mt-0.5">
            {antiBan.delay_min_sec}–{antiBan.delay_max_sec}s · Pausa {antiBan.batch_pause_sec}s / {antiBan.batch_size} envios
          </div>
        </div>
      </section>

      {/* Primary Module Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[var(--card)] border border-[var(--line)]">
        {(
          [
            { id: "disparos", label: "Disparos & Anti-Ban", icon: Send },
            { id: "conexao", label: "Conexão Evolution API", icon: ShieldCheck },
            { id: "eventos", label: "Eventos Automáticos", icon: BellRing },
            { id: "ia", label: "Fluxo IA (5 Nós) & OpenAI", icon: Bot },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`min-h-[46px] px-4 rounded-xl font-semibold text-sm md:text-base inline-flex items-center gap-2 transition-colors cursor-pointer ${
                activeTab === t.id
                  ? "bg-[var(--accent)] text-white"
                  : "text-[var(--ink-2)] hover:text-[var(--ink)]"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ===================================================================
          TAB 1: CONEXÃO EVOLUTION API (INSTÂNCIAS SOMENTE LEITURA)
         =================================================================== */}
      {activeTab === "conexao" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveConnection} className="lg:col-span-6 cm-card p-5 md:p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                Credenciais da Evolution API (v1/v2)
              </h2>
              <p className="text-sm text-[var(--ink-3)] mt-1">
                As chaves são salvas exclusivamente no banco de dados com proteção server-side (nunca expostas no navegador).
              </p>
            </div>

            <div>
              <label htmlFor="evo-url" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                URL Base da Evolution API
              </label>
              <input
                id="evo-url"
                type="url"
                className="cm-input"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://evolution.seudominio.com"
              />
            </div>

            <div>
              <label htmlFor="evo-key" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                API Key Global {evolutionConfig.has_api_key ? `(Salva: ${evolutionConfig.api_key_masked})` : ""}
              </label>
              <input
                id="evo-key"
                type="password"
                className="cm-input"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  evolutionConfig.has_api_key
                    ? "Deixe em branco para manter a chave atual"
                    : "Informe sua Global API Key"
                }
              />
            </div>

            <div>
              <label htmlFor="evo-inst" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Instância ativa selecionada
              </label>
              <input
                id="evo-inst"
                className="cm-input"
                value={selectedInstance}
                onChange={(e) => setSelectedInstance(e.target.value)}
                placeholder="Selecione na lista ao lado ou digite o nome exato"
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={handleListInstances}
                disabled={listingInstances}
                className="min-h-[48px] px-4 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${listingInstances ? "animate-spin" : ""}`} />
                <span>Listar instâncias (Somente leitura)</span>
              </button>

              <button
                type="submit"
                className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold text-sm cursor-pointer"
              >
                Salvar Conexão
              </button>
            </div>
          </form>

          <section className="lg:col-span-6 cm-card p-5 md:p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                Instâncias Disponíveis (Somente Leitura)
              </h2>
              <p className="text-sm text-[var(--ink-3)] mt-1">
                Clique em uma instância para defini-la como ativa. Por segurança, o painel apenas lista e seleciona instâncias existentes.
              </p>
            </div>

            {evolutionInstances.length === 0 ? (
              <div className="cm-card-subtle p-6 text-center text-sm text-[var(--ink-3)]">
                Clique em "Listar instâncias" para consultar o servidor Evolution API.
              </div>
            ) : (
              <div className="space-y-3">
                {evolutionInstances.map((inst) => {
                  const isSelected = selectedInstance === inst.instanceName;
                  return (
                    <button
                      key={inst.instanceName}
                      type="button"
                      onClick={() => setSelectedInstance(inst.instanceName)}
                      className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                        isSelected
                          ? "bg-[var(--accent-soft)] border-[var(--accent)]"
                          : "bg-[var(--card-2)] border-[var(--line)] hover:border-[var(--line-2)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-lg text-[var(--ink)]">
                          {inst.instanceName}
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            inst.status.toLowerCase() === "open"
                              ? "text-[var(--good)]"
                              : "text-[var(--warn)]"
                          }`}
                        >
                          {inst.status.toLowerCase() === "open" ? "Conectada" : inst.status}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--ink-3)] mt-1 truncate">
                        {inst.profileName || inst.ownerJid || "Instância WhatsApp"}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* ===================================================================
          TAB 2: DISPAROS (INDIVIDUAL + EM MASSA CADENCIADO + ANTI-BAN + LOG)
         =================================================================== */}
      {activeTab === "disparos" ? (
        <div className="space-y-6">
          <div className="inline-flex p-1 rounded-xl bg-[var(--card)] border border-[var(--line)] gap-1">
            {(
              [
                { id: "individual", label: "Envio Individual" },
                { id: "massa", label: "Disparo em Massa Seguro" },
                { id: "antiban", label: "Anti-Ban & Delay" },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setDispatchSubTab(sub.id)}
                className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                  dispatchSubTab === sub.id
                    ? "bg-[var(--card-2)] text-[var(--ink)] shadow-sm"
                    : "text-[var(--ink-3)]"
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {dispatchSubTab === "individual" ? (
            <form onSubmit={handleSendIndividual} className="cm-card p-5 md:p-6 space-y-4 max-w-2xl">
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                Enviar Mensagem Individual
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ind-cg" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                    Escolher cuidador cadastrado
                  </label>
                  <select
                    id="ind-cg"
                    className="cm-input"
                    onChange={(e) => {
                      if (e.target.value) setIndPhone(e.target.value);
                    }}
                    defaultValue=""
                  >
                    <option value="">Selecionar da lista...</option>
                    {overview.caregivers.map((c) => (
                      <option key={c.id} value={c.phone_raw}>
                        {c.full_name} ({c.relationship})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ind-phone" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                    Telefone brasileiro (DDD + número)
                  </label>
                  <input
                    id="ind-phone"
                    className="cm-input font-mono-num"
                    value={indPhone}
                    onChange={(e) => setIndPhone(e.target.value)}
                    placeholder="(11) 99999-1234"
                    required
                  />
                  {indPhone.trim() ? (
                    <p
                      className={`text-xs font-semibold mt-1 ${
                        indPhoneCheck.valid ? "text-[var(--good)]" : "text-[var(--bad)]"
                      }`}
                    >
                      {indPhoneCheck.valid
                        ? `Pronto para envio: ${indPhoneCheck.sanitized}`
                        : indPhoneCheck.error}
                    </p>
                  ) : null}
                </div>
              </div>

              <div>
                <label htmlFor="ind-msg" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                  Mensagem (aceita {"{{nome}}"} e Spintax {"{Olá|Oi}"})
                </label>
                <textarea
                  id="ind-msg"
                  rows={3}
                  className="cm-input"
                  value={indMessage}
                  onChange={(e) => setIndMessage(e.target.value)}
                  required
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <label htmlFor="ind-retry" className="text-sm font-semibold text-[var(--ink-2)]">
                    Tentativas em caso de falha:
                  </label>
                  <select
                    id="ind-retry"
                    value={indRetries}
                    onChange={(e) => setIndRetries(Number(e.target.value))}
                    className="cm-input max-w-[90px] py-2"
                  >
                    <option value={1}>1x</option>
                    <option value={2}>2x</option>
                    <option value={3}>3x</option>
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={sendingInd || !indPhoneCheck.valid}
                  className="min-h-[50px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  <span>{sendingInd ? "Enviando..." : "Enviar Mensagem"}</span>
                </button>
              </div>
            </form>
          ) : null}

          {dispatchSubTab === "massa" ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 cm-card p-5 md:p-6 space-y-4">
                <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                  Campanha Cadenciada para Familiares e Cuidadores
                </h2>

                <div>
                  <div className="text-sm font-semibold text-[var(--ink-2)] mb-2">
                    Cuidadores selecionados ({selectedCaregiverIds.length}/{overview.caregivers.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {overview.caregivers.map((cg) => {
                      const active = selectedCaregiverIds.includes(cg.id);
                      return (
                        <button
                          key={cg.id}
                          type="button"
                          onClick={() =>
                            setSelectedCaregiverIds((prev) =>
                              active ? prev.filter((x) => x !== cg.id) : [...prev, cg.id],
                            )
                          }
                          className={`px-3.5 py-2 rounded-xl text-sm font-semibold border cursor-pointer transition-colors ${
                            active
                              ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]"
                              : "bg-[var(--card-2)] border-[var(--line)] text-[var(--ink-2)]"
                          }`}
                        >
                          {cg.full_name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="bulk-extra" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                    Números extras (um por linha ou separados por vírgula)
                  </label>
                  <textarea
                    id="bulk-extra"
                    rows={2}
                    className="cm-input font-mono-num"
                    value={extraPhonesRaw}
                    onChange={(e) => setExtraPhonesRaw(e.target.value)}
                    placeholder="(11) 99999-1234"
                  />
                  <p className="text-xs font-semibold text-[var(--ink-3)] mt-1">
                    Pré-validação BR: <strong className="text-[var(--good)]">{bulkRecipients.valid.length} válidos</strong>
                    {bulkRecipients.invalid.length > 0 ? (
                      <>
                        {" · "}
                        <strong className="text-[var(--bad)]">{bulkRecipients.invalid.length} rejeitados</strong>
                      </>
                    ) : null}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="bulk-msg" className="text-sm font-semibold text-[var(--ink-2)]">
                      Texto da campanha (suporta Spintax e {"{{nome}}"})
                    </label>
                    <button
                      type="button"
                      onClick={() => setSpintaxSeed((s) => s + 1)}
                      className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Sortear variação
                    </button>
                  </div>
                  <textarea
                    id="bulk-msg"
                    rows={3}
                    className="cm-input"
                    value={bulkMessage}
                    onChange={(e) => setBulkMessage(e.target.value)}
                  />
                  <div className="mt-2 p-3 rounded-xl bg-[var(--card-2)] text-sm text-[var(--ink-2)]">
                    <strong>Prévia ao vivo:</strong> {spintaxPreview}
                  </div>
                </div>

                {quietNow ? (
                  <div className="p-3.5 rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] text-sm font-semibold">
                    Horário de descanso Anti-Ban ativo ({antiBan.quiet_start_hour}h–{antiBan.quiet_end_hour}h). Campanhas em massa serão bloqueadas automaticamente para proteger o chip.
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="text-sm text-[var(--ink-3)] font-mono-num">
                    Tempo seguro estimado (ETA): <strong>{formatDurationPT(etaSec)}</strong>
                  </div>
                  <button
                    type="button"
                    disabled={runnerState.running || bulkRecipients.valid.length === 0}
                    onClick={startCadencedBulk}
                    className="min-h-[50px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Play className="w-4 h-4" />
                    <span>Iniciar Disparo Seguro ({bulkRecipients.valid.length})</span>
                  </button>
                </div>
              </div>

              {/* Live Cadenced Runner Card */}
              <div className="lg:col-span-5 cm-card p-5 md:p-6 space-y-4">
                <h3 className="font-display font-bold text-xl text-[var(--ink)]">
                  Execução Cadenciada ao Vivo
                </h3>
                <p className="text-sm text-[var(--ink-3)]">
                  Dispara item por item respeitando delay aleatório, pausas de lote e cotas do servidor sem timeout.
                </p>

                <div className="space-y-2">
                  <div className="flex justify-between text-sm font-mono-num font-bold">
                    <span>Progresso</span>
                    <span>
                      {runnerState.done}/{runnerState.total}
                    </span>
                  </div>
                  <div className="h-3.5 rounded-full bg-[var(--card-2)] overflow-hidden">
                    <div
                      style={{
                        width: `${runnerState.total > 0 ? (runnerState.done / runnerState.total) * 100 : 0}%`,
                      }}
                      className="h-full bg-[var(--accent)] transition-[width] duration-300"
                    />
                  </div>
                  <p className="text-sm font-semibold text-[var(--ink-2)]">
                    {runnerState.phaseLabel || "Pronto para iniciar."}
                    {runnerState.countdownSec > 0 ? ` (${runnerState.countdownSec}s)` : ""}
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center font-mono-num">
                  <div className="p-3 rounded-xl bg-[var(--good-soft)]">
                    <div className="text-xs font-semibold text-[var(--good)]">Enviadas</div>
                    <div className="text-xl font-bold text-[var(--good)]">{runnerState.sent}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--warn-soft)]">
                    <div className="text-xs font-semibold text-[var(--warn)]">Anti-Ban</div>
                    <div className="text-xl font-bold text-[var(--warn)]">{runnerState.skipped}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--bad-soft)]">
                    <div className="text-xs font-semibold text-[var(--bad)]">Falhas</div>
                    <div className="text-xl font-bold text-[var(--bad)]">{runnerState.failed}</div>
                  </div>
                </div>

                {runnerState.running ? (
                  <div className="flex items-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        pausedRef.current = !pausedRef.current;
                        setRunnerState((s) => ({ ...s, paused: pausedRef.current }));
                      }}
                      className="flex-1 min-h-[46px] rounded-xl bg-[var(--card-2)] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {runnerState.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                      <span>{runnerState.paused ? "Retomar" : "Pausar"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        cancelledRef.current = true;
                      }}
                      className="flex-1 min-h-[46px] rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Square className="w-4 h-4" />
                      <span>Cancelar</span>
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {dispatchSubTab === "antiban" ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await saveEvolutionConfig(antiBan);
              }}
              className="cm-card p-5 md:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                    Motor Anti-Ban e Cadência (7 Camadas)
                  </h2>
                  <p className="text-sm text-[var(--ink-3)]">
                    20 destinatários com os valores atuais levam aproximadamente{" "}
                    <strong className="font-mono-num text-[var(--ink)]">
                      {formatDurationPT(estimateCampaignDurationSec(20, antiBan))}
                    </strong>
                    .
                  </p>
                </div>
                <label className="flex items-center gap-2.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={antiBan.antiban_enabled}
                    onChange={(e) => setAntiBan({ ...antiBan, antiban_enabled: e.target.checked })}
                    className="w-5 h-5 accent-[var(--accent)]"
                  />
                  <span>Proteção Anti-Ban ativa</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-3)] mb-1">Delay mín. (s)</label>
                  <input
                    type="number"
                    min={2}
                    max={60}
                    className="cm-input font-mono-num"
                    value={antiBan.delay_min_sec}
                    onChange={(e) => setAntiBan({ ...antiBan, delay_min_sec: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-3)] mb-1">Delay máx. (s)</label>
                  <input
                    type="number"
                    min={2}
                    max={120}
                    className="cm-input font-mono-num"
                    value={antiBan.delay_max_sec}
                    onChange={(e) => setAntiBan({ ...antiBan, delay_max_sec: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-3)] mb-1">Tamanho do lote</label>
                  <input
                    type="number"
                    min={3}
                    max={50}
                    className="cm-input font-mono-num"
                    value={antiBan.batch_size}
                    onChange={(e) => setAntiBan({ ...antiBan, batch_size: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-3)] mb-1">Pausa entre lotes (s)</label>
                  <input
                    type="number"
                    min={10}
                    max={300}
                    className="cm-input font-mono-num"
                    value={antiBan.batch_pause_sec}
                    onChange={(e) => setAntiBan({ ...antiBan, batch_pause_sec: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-3)] mb-1">Limite por hora</label>
                  <input
                    type="number"
                    min={5}
                    max={200}
                    className="cm-input font-mono-num"
                    value={antiBan.hourly_limit}
                    onChange={(e) => setAntiBan({ ...antiBan, hourly_limit: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-3)] mb-1">Limite 24 horas</label>
                  <input
                    type="number"
                    min={5}
                    max={1000}
                    className="cm-input font-mono-num"
                    value={antiBan.daily_limit}
                    onChange={(e) => setAntiBan({ ...antiBan, daily_limit: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-3)] mb-1">Descanso início (0–23h)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    className="cm-input font-mono-num"
                    value={antiBan.quiet_start_hour}
                    onChange={(e) => setAntiBan({ ...antiBan, quiet_start_hour: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--ink-3)] mb-1">Descanso fim (0–23h)</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    className="cm-input font-mono-num"
                    value={antiBan.quiet_end_hour}
                    onChange={(e) => setAntiBan({ ...antiBan, quiet_end_hour: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={antiBan.quiet_hours_enabled}
                    onChange={(e) => setAntiBan({ ...antiBan, quiet_hours_enabled: e.target.checked })}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                  <span>Pausar campanhas no horário de descanso</span>
                </label>
                <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={antiBan.simulate_typing}
                    onChange={(e) => setAntiBan({ ...antiBan, simulate_typing: e.target.checked })}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                  <span>Simular "digitando..." proporcional</span>
                </label>
                <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={antiBan.spintax_enabled}
                    onChange={(e) => setAntiBan({ ...antiBan, spintax_enabled: e.target.checked })}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                  <span>Ativar variações Spintax</span>
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold cursor-pointer"
                >
                  Salvar Políticas Anti-Ban
                </button>
              </div>
            </form>
          ) : null}

          {/* Audit Log Table (cm_messages) */}
          <section className="cm-card p-5 md:p-6 space-y-4">
            <h3 className="font-display font-bold text-xl text-[var(--ink)]">
              Histórico de Mensagens ({messages.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line-2)] text-xs font-bold text-[var(--ink-3)]">
                    <th className="py-3 pr-4">Destino / Data</th>
                    <th className="py-3 px-4">Evento</th>
                    <th className="py-3 px-4">Mensagem</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 pl-4 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)] text-sm">
                  {messages.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <div className="font-mono-num font-semibold text-[var(--ink)]">
                          {formatPhoneBR(m.phone_sanitized)}
                        </div>
                        <div className="text-xs text-[var(--ink-3)] font-mono-num">
                          {new Date(m.created_at).toLocaleString("pt-BR")}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-[var(--ink-2)]">
                        {m.event_type} · {m.direction === "inbound" ? "Entrada" : "Saída"}
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <p className="text-[var(--ink)] line-clamp-2">{m.message}</p>
                        {m.antiban_reason ? (
                          <p className="text-xs text-[var(--warn)] font-semibold mt-0.5">{m.antiban_reason}</p>
                        ) : null}
                        {m.error_detail ? (
                          <p className="text-xs text-[var(--bad)] font-semibold mt-0.5">{m.error_detail}</p>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            m.status === "sent" || m.status === "received"
                              ? "text-[var(--good)]"
                              : m.status === "skipped_antiban"
                                ? "text-[var(--warn)]"
                                : "text-[var(--bad)]"
                          }`}
                        >
                          {m.status === "sent"
                            ? "Enviada"
                            : m.status === "received"
                              ? "Recebida"
                              : m.status === "skipped_antiban"
                                ? "Bloq. Anti-Ban"
                                : "Falhou"}
                        </span>
                        {m.delay_applied_ms > 0 ? (
                          <div className="text-xs font-mono-num text-[var(--ink-3)]">
                            Delay {(m.delay_applied_ms / 1000).toFixed(1)}s
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 pl-4 text-right">
                        {m.status === "failed" || m.status === "skipped_antiban" ? (
                          <button
                            type="button"
                            onClick={() =>
                              sendWhatsAppMessage({
                                phone: m.phone_sanitized,
                                message: m.message,
                                event_type: "manual",
                              })
                            }
                            className="h-9 px-3 rounded-lg bg-[var(--card-2)] hover:bg-[var(--card-3)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reenviar
                          </button>
                        ) : (
                          <span className="text-xs text-[var(--ink-4)]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {/* ===================================================================
          TAB 3: EVENTOS AUTOMÁTICOS DE CUIDADO
         =================================================================== */}
      {activeTab === "eventos" ? (
        <form onSubmit={handleSaveEvents} className="cm-card p-5 md:p-6 space-y-5">
          <div>
            <h2 className="font-display font-bold text-xl text-[var(--ink)]">
              Notificações Automáticas para Cuidadores
            </h2>
            <p className="text-sm text-[var(--ink-3)] mt-1">
              Variáveis disponíveis: {"{{cuidador}}"}, {"{{idoso}}"}, {"{{medicamento}}"}, {"{{dosagem}}"}, {"{{horario}}"}, {"{{tipo_emergencia}}"}, {"{{detalhes}}"}.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="cm-card-subtle p-4 space-y-2.5">
              <label className="flex items-center gap-2.5 font-bold text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoMedTaken}
                  onChange={(e) => setAutoMedTaken(e.target.checked)}
                  className="w-5 h-5 accent-[var(--accent)]"
                />
                <span>Avisar quando o idoso tomar medicamento</span>
              </label>
              <textarea
                rows={3}
                className="cm-input text-sm"
                value={tplMedTaken}
                onChange={(e) => setTplMedTaken(e.target.value)}
              />
            </div>

            <div className="cm-card-subtle p-4 space-y-2.5">
              <label className="flex items-center gap-2.5 font-bold text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoMedMissed}
                  onChange={(e) => setAutoMedMissed(e.target.checked)}
                  className="w-5 h-5 accent-[var(--accent)]"
                />
                <span>Alertar quando dose for pulada / não confirmada</span>
              </label>
              <textarea
                rows={3}
                className="cm-input text-sm"
                value={tplMedMissed}
                onChange={(e) => setTplMedMissed(e.target.value)}
              />
            </div>

            <div className="cm-card-subtle p-4 space-y-2.5">
              <label className="flex items-center gap-2.5 font-bold text-[var(--bad)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoEmergency}
                  onChange={(e) => setAutoEmergency(e.target.checked)}
                  className="w-5 h-5 accent-[var(--bad)]"
                />
                <span>Disparo imediato em Botão de Emergência (Prioritário)</span>
              </label>
              <textarea
                rows={3}
                className="cm-input text-sm"
                value={tplEmergency}
                onChange={(e) => setTplEmergency(e.target.value)}
              />
            </div>

            <div className="cm-card-subtle p-4 space-y-2.5">
              <label className="flex items-center gap-2.5 font-bold text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoAppt}
                  onChange={(e) => setAutoAppt(e.target.checked)}
                  className="w-5 h-5 accent-[var(--accent)]"
                />
                <span>Lembrete de consultas médicas</span>
              </label>
              <textarea
                rows={3}
                className="cm-input text-sm"
                value={tplAppt}
                onChange={(e) => setTplAppt(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold cursor-pointer"
            >
              Salvar Eventos e Templates
            </button>
          </div>
        </form>
      ) : null}

      {/* ===================================================================
          TAB 4: FLUXO WHATSAPP IA (5 NÓS) + AGENTE OPENAI + BASE + SIMULADOR
         =================================================================== */}
      {activeTab === "ia" ? (
        <div className="space-y-6">
          {/* 5-Node Workflow + Live Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 cm-card p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Workflow className="w-6 h-6 text-[var(--accent)]" />
                  <div>
                    <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                      {workflow.name}
                    </h2>
                    <p className="text-xs text-[var(--ink-3)]">
                      Pipeline de 5 nós executado no webhook messages.upsert
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => saveWorkflow({ ...workflow, is_active: !workflow.is_active })}
                  className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
                    workflow.is_active
                      ? "bg-[var(--good-soft)] text-[var(--good)]"
                      : "bg-[var(--card-2)] text-[var(--ink-3)]"
                  }`}
                >
                  {workflow.is_active ? "Fluxo Ativo" : "Fluxo Pausado"}
                </button>
              </div>

              {/* Copyable Webhook URL */}
              <div className="p-3.5 rounded-xl bg-[var(--card-2)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--ink-3)]">
                    URL do Webhook (Evento: MESSAGES_UPSERT)
                  </div>
                  <div className="font-mono-num text-xs text-[var(--ink)] truncate mt-0.5">
                    {webhookUrl}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyWebhook}
                  className="h-9 px-3 rounded-lg bg-[var(--card)] border border-[var(--line)] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  {copiedWebhook ? <Check className="w-3.5 h-3.5 text-[var(--good)]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedWebhook ? "Copiada" : "Copiar"}</span>
                </button>
              </div>

              {/* 5 Configurable Nodes */}
              <div className="space-y-2.5">
                {workflow.nodes.map((node, idx) => (
                  <div
                    key={node.id}
                    className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
                      node.enabled
                        ? "bg-[var(--card-2)] border-[var(--line-2)]"
                        : "bg-[var(--bg)] border-[var(--line)] opacity-65"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-mono-num font-bold text-[var(--accent)]">
                        0{idx + 1}. {node.type.toUpperCase()}
                      </div>
                      <h3 className="font-display font-bold text-base text-[var(--ink)]">{node.title}</h3>
                      <p className="text-sm text-[var(--ink-3)]">{node.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleWorkflowNode(node.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                        node.enabled
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--card)] text-[var(--ink-3)] border border-[var(--line)]"
                      }`}
                    >
                      {node.enabled ? "Ativo" : "Pausado"}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Live AI Simulator */}
            <section className="lg:col-span-5 cm-card p-5 md:p-6 flex flex-col justify-between gap-4">
              <div>
                <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                  Simulador ao Vivo do Assistente
                </h2>
                <p className="text-sm text-[var(--ink-3)] mt-1">
                  Teste perguntas de familiares com os dados reais do painel sem enviar mensagens externas.
                </p>
              </div>

              <div className="flex-1 min-h-[260px] max-h-[340px] overflow-y-auto space-y-2.5 p-3 rounded-2xl bg-[var(--card-2)]">
                {simHistory.length === 0 ? (
                  <div className="text-sm text-[var(--ink-3)] space-y-2 p-2">
                    <p>Experimente perguntar:</p>
                    <button
                      type="button"
                      onClick={() => setSimInput("Minha mãe já tomou os remédios e bebeu água hoje?")}
                      className="block w-full text-left p-2.5 rounded-xl bg-[var(--card)] hover:bg-[var(--card-3)] text-[var(--ink)] text-xs font-semibold cursor-pointer"
                    >
                      "Minha mãe já tomou os remédios e bebeu água hoje?"
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimInput("Quando é a próxima consulta médica?")}
                      className="block w-full text-left p-2.5 rounded-xl bg-[var(--card)] hover:bg-[var(--card-3)] text-[var(--ink)] text-xs font-semibold cursor-pointer"
                    >
                      "Quando é a próxima consulta médica?"
                    </button>
                  </div>
                ) : (
                  simHistory.map((turn, i) => (
                    <div
                      key={i}
                      className={`p-3 rounded-2xl text-sm max-w-[90%] ${
                        turn.role === "user"
                          ? "ml-auto bg-[var(--accent)] text-white"
                          : "bg-[var(--card)] text-[var(--ink)] border border-[var(--line)]"
                      }`}
                    >
                      <p className="leading-relaxed">{turn.content}</p>
                      {turn.actionDetected ? (
                        <p className="text-xs font-bold text-[var(--good)] mt-1.5">
                          Ação estruturada detectada (pronta para registrar no painel)
                        </p>
                      ) : null}
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSimulate} className="flex gap-2">
                <input
                  className="cm-input"
                  value={simInput}
                  onChange={(e) => setSimInput(e.target.value)}
                  placeholder="Digite como um familiar no WhatsApp..."
                />
                <button
                  type="submit"
                  disabled={simLoading}
                  className="min-h-[48px] px-4 rounded-xl bg-[var(--accent)] text-white font-bold shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {simLoading ? "..." : "Testar"}
                </button>
              </form>
            </section>
          </div>

          {/* OpenAI Agent Config + Knowledge Base */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleSaveAi} className="lg:col-span-6 cm-card p-5 md:p-6 space-y-4">
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                Configuração do Agente IA (OpenAI)
              </h2>

              <div>
                <label htmlFor="ai-key" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                  OpenAI API Key {aiConfig.has_openai_key ? `(Salva: ${aiConfig.openai_key_masked})` : ""}
                </label>
                <input
                  id="ai-key"
                  type="password"
                  className="cm-input"
                  value={openAiKeyInput}
                  onChange={(e) => setOpenAiKeyInput(e.target.value)}
                  placeholder="sk-... (armazenada somente no servidor)"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ai-model" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                    Modelo OpenAI
                  </label>
                  <select
                    id="ai-model"
                    className="cm-input"
                    value={aiForm.model}
                    onChange={(e) => setAiForm({ ...aiForm, model: e.target.value as AiAgentConfig["model"] })}
                  >
                    <option value="gpt-4o-mini">gpt-4o-mini (Recomendado)</option>
                    <option value="gpt-4.1-mini">gpt-4.1-mini</option>
                    <option value="gpt-4o">gpt-4o</option>
                    <option value="gpt-4.1">gpt-4.1</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ai-temp" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                    Temperatura ({aiForm.temperature})
                  </label>
                  <input
                    id="ai-temp"
                    type="number"
                    min={0}
                    max={1}
                    step={0.1}
                    className="cm-input font-mono-num"
                    value={aiForm.temperature}
                    onChange={(e) => setAiForm({ ...aiForm, temperature: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ai-prompt" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                  Instruções do Agente (System Prompt)
                </label>
                <textarea
                  id="ai-prompt"
                  rows={3}
                  className="cm-input text-sm"
                  value={aiForm.system_prompt}
                  onChange={(e) => setAiForm({ ...aiForm, system_prompt: e.target.value })}
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold cursor-pointer"
                >
                  Salvar Agente IA
                </button>
              </div>
            </form>

            <section className="lg:col-span-6 cm-card p-5 md:p-6 space-y-4">
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                Base de Conhecimento do Cuidado ({knowledgeBase.length})
              </h2>

              <form onSubmit={handleAddKb} className="space-y-3 pb-4 border-b border-[var(--line)]">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    className="cm-input sm:col-span-2"
                    value={kbTitle}
                    onChange={(e) => setKbTitle(e.target.value)}
                    placeholder="Título da orientação"
                    required
                  />
                  <select
                    className="cm-input"
                    value={kbCategory}
                    onChange={(e) => setKbCategory(e.target.value as KnowledgeArticle["category"])}
                  >
                    <option value="rotina">Rotina</option>
                    <option value="medicamentos">Medicamentos</option>
                    <option value="emergencia">Emergência</option>
                    <option value="consultas">Consultas</option>
                    <option value="cuidados">Cuidados</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  className="cm-input text-sm"
                  value={kbContent}
                  onChange={(e) => setKbContent(e.target.value)}
                  placeholder="Ex.: Hospital de referência, alergias, rotina da cuidadora..."
                  required
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] font-semibold text-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Adicionar à Base</span>
                </button>
              </form>

              <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
                {knowledgeBase.map((art) => (
                  <div key={art.id} className="p-3.5 rounded-xl bg-[var(--card-2)] flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--accent)]">{art.category}</div>
                      <h3 className="font-semibold text-[var(--ink)]">{art.title}</h3>
                      <p className="text-sm text-[var(--ink-2)] mt-0.5">{art.content}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleKnowledgeArticle(art.id, !art.is_active)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--card)] text-xs font-bold cursor-pointer"
                      >
                        {art.is_active ? "Ativo" : "Pausado"}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteKnowledgeArticle(art.id)}
                        aria-label={`Remover ${art.title}`}
                        className="w-8 h-8 rounded-lg bg-[var(--bad-soft)] text-[var(--bad)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
