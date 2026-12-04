import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type {
  AiAgentConfig,
  Appointment,
  Caregiver,
  CareOverviewData,
  ElderProfile,
  EmergencyAlert,
  EmergencyType,
  EvolutionConfig,
  EvolutionInstance,
  KnowledgeArticle,
  Medication,
  MedicationLog,
  MemberProfile,
  MessageLog,
  PortalMode,
  Prescription,
  TenantWorkspace,
  WaterLog,
  WellnessLog,
  WorkflowConfig,
} from "../types/care";
import {
  createInitialDemoOverview,
  DEMO_AI_CONFIG,
  DEMO_EVOLUTION_CONFIG,
  DEMO_KNOWLEDGE,
  DEMO_MEMBER,
  DEMO_MESSAGES,
  DEMO_TENANT,
  DEMO_WORKFLOW,
} from "../services/demoData";
import { getSupabaseAuthClient, isSupabaseConfigured } from "../services/supabaseClient";
import { invokeEdge } from "../services/edgeApi";
import { sanitizePhoneNumber } from "../utils/phone";
import {
  clampAntiBanSettings,
  computeTypingDelayMs,
  evaluateAntiBanGuard,
  resolveSpintax,
} from "../utils/antiban";
import { validateTutorPin } from "../utils/accessibility";
import { useToast } from "./ToastContext";
import { useTheme } from "./ThemeContext";

interface AuthSignUpParams {
  email: string;
  password: string;
  fullName: string;
  workspaceName: string;
  elderName: string;
  phone: string;
}

interface AppContextValue {
  isReady: boolean;
  isAuthenticated: boolean;
  isDemo: boolean;
  loadingData: boolean;
  tenant: TenantWorkspace | null;
  member: MemberProfile | null;
  overview: CareOverviewData;
  selectedElderId: string;
  selectedElder: ElderProfile | null;
  setSelectedElderId: (id: string) => void;

  // Integrations state
  evolutionConfig: EvolutionConfig;
  evolutionUsage: { sent_last_hour: number; sent_today: number };
  evolutionInstances: EvolutionInstance[];
  messages: MessageLog[];
  aiConfig: AiAgentConfig;
  knowledgeBase: KnowledgeArticle[];
  workflow: WorkflowConfig;

  // Auth Actions
  loginWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerWorkspace: (params: AuthSignUpParams) => Promise<{ ok: boolean; error?: string }>;
  enterDemoMode: (initialPortal?: PortalMode) => void;
  logout: () => Promise<void>;
  refreshAll: () => Promise<void>;
  verifyTutorPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;

  // Senior Care Actions
  saveElder: (input: Partial<ElderProfile> & { full_name: string }) => Promise<boolean>;
  addCaregiver: (input: Omit<Caregiver, "id" | "tenant_id" | "phone_sanitized">) => Promise<boolean>;
  deleteCaregiver: (id: string) => Promise<boolean>;
  addMedication: (input: Omit<Medication, "id" | "tenant_id" | "is_active">) => Promise<boolean>;
  toggleMedicationActive: (id: string, isActive: boolean) => Promise<boolean>;
  deleteMedication: (id: string) => Promise<boolean>;
  recordMedicationDose: (params: {
    medication_id: string;
    scheduled_date: string;
    scheduled_time: string;
    status: "taken" | "skipped" | "late";
    notes?: string;
  }) => Promise<boolean>;
  addPrescription: (input: Omit<Prescription, "id" | "tenant_id">) => Promise<boolean>;
  deletePrescription: (id: string) => Promise<boolean>;
  uploadMediaFile: (
    file: File,
    folder: "prescriptions" | "medications" | "avatars",
  ) => Promise<{ url: string; path: string; mime: string } | null>;
  addAppointment: (input: Omit<Appointment, "id" | "tenant_id" | "status">) => Promise<boolean>;
  updateAppointmentStatus: (
    id: string,
    status: Appointment["status"],
    postVisitNotes?: string,
  ) => Promise<boolean>;
  deleteAppointment: (id: string) => Promise<boolean>;
  logWaterIntake: (amountMl: number, containerLabel: string) => Promise<boolean>;
  deleteWaterLog: (id: string) => Promise<boolean>;
  addWellnessLog: (input: Omit<WellnessLog, "id" | "tenant_id" | "logged_at" | "recorded_by_name">) => Promise<boolean>;
  triggerEmergencyAlert: (params: {
    alert_type: EmergencyType;
    message: string;
    location_note?: string;
  }) => Promise<EmergencyAlert | null>;
  updateEmergencyStatus: (id: string, status: EmergencyAlert["status"]) => Promise<boolean>;
  updateWorkspaceSettings: (
    updates: Partial<
      Pick<TenantWorkspace, "name" | "care_mode_default" | "portal_default" | "tutor_pin_enabled" | "emergency_notes">
    > & { tutor_pin?: string },
  ) => Promise<boolean>;

  // Evolution API & AI Actions
  saveEvolutionConfig: (input: Partial<EvolutionConfig> & { api_key?: string }) => Promise<boolean>;
  listEvolutionInstances: (overrides?: { base_url?: string; api_key?: string }) => Promise<boolean>;
  sendWhatsAppMessage: (params: {
    phone: string;
    message: string;
    recipient_name?: string;
    caregiver_id?: string;
    event_type?: "manual" | "bulk";
    delay_applied_ms?: number;
    retries?: number;
  }) => Promise<{ ok: boolean; status: "sent" | "failed" | "skipped_antiban"; error?: string }>;
  saveAiConfig: (input: Partial<AiAgentConfig> & { openai_api_key?: string }) => Promise<boolean>;
  addKnowledgeArticle: (input: Omit<KnowledgeArticle, "id" | "is_active" | "created_at">) => Promise<boolean>;
  toggleKnowledgeArticle: (id: string, isActive: boolean) => Promise<boolean>;
  deleteKnowledgeArticle: (id: string) => Promise<boolean>;
  saveWorkflow: (wf: WorkflowConfig) => Promise<boolean>;
  simulateAiAssistant: (
    message: string,
    history: Array<{ role: "user" | "assistant"; content: string }>,
  ) => Promise<{ reply: string; care_action?: Record<string, unknown> | null; error?: string }>;
}

const EMPTY_OVERVIEW: CareOverviewData = {
  elders: [],
  caregivers: [],
  medications: [],
  medication_logs: [],
  prescriptions: [],
  appointments: [],
  water_logs: [],
  wellness_logs: [],
  emergency_alerts: [],
};

const DEMO_SESSION_KEY = "cm_demo_session_active";

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { notify } = useToast();
  const {
    setPortalMode,
    setTextScale,
    setHighContrast,
    setVoiceEnabled,
    setReducedMotion,
  } = useTheme();

  const [isReady, setIsReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [demoTutorPin, setDemoTutorPin] = useState("1234");

  const [tenant, setTenant] = useState<TenantWorkspace | null>(null);
  const [member, setMember] = useState<MemberProfile | null>(null);
  const [overview, setOverview] = useState<CareOverviewData>(EMPTY_OVERVIEW);
  const [selectedElderId, setSelectedElderId] = useState<string>("");

  const [evolutionConfig, setEvolutionConfig] = useState<EvolutionConfig>(DEMO_EVOLUTION_CONFIG);
  const [evolutionUsage, setEvolutionUsage] = useState({ sent_last_hour: 0, sent_today: 0 });
  const [evolutionInstances, setEvolutionInstances] = useState<EvolutionInstance[]>([]);
  const [messages, setMessages] = useState<MessageLog[]>([]);
  const [aiConfig, setAiConfig] = useState<AiAgentConfig>(DEMO_AI_CONFIG);
  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeArticle[]>([]);
  const [workflow, setWorkflow] = useState<WorkflowConfig>(DEMO_WORKFLOW);

  const loadProductionData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [wsRes, careRes, evoRes, aiRes] = await Promise.all([
        invokeEdge<{ tenant: TenantWorkspace; member: MemberProfile }>("cm-workspace"),
        invokeEdge<CareOverviewData>("cm-care", { query: { resource: "overview" } }),
        invokeEdge<{
          config: EvolutionConfig;
          usage: { sent_last_hour: number; sent_today: number };
          messages: MessageLog[];
        }>("cm-evolution"),
        invokeEdge<{
          agent: AiAgentConfig;
          knowledge: KnowledgeArticle[];
          workflow: WorkflowConfig | null;
        }>("cm-ai", { query: { resource: "bundle" } }),
      ]);

      if (wsRes.data?.tenant) {
        setTenant(wsRes.data.tenant);
        setMember(wsRes.data.member);
      }

      if (careRes.data) {
        setOverview(careRes.data);
        setSelectedElderId((prev) => {
          if (prev && careRes.data?.elders.some((e) => e.id === prev)) return prev;
          return careRes.data?.elders[0]?.id ?? "";
        });
      }

      if (evoRes.data) {
        setEvolutionConfig(evoRes.data.config);
        setEvolutionUsage(evoRes.data.usage);
        setMessages(evoRes.data.messages);
      }

      if (aiRes.data) {
        setAiConfig(aiRes.data.agent);
        setKnowledgeBase(aiRes.data.knowledge);
        if (aiRes.data.workflow) setWorkflow(aiRes.data.workflow);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  const enterDemoMode = useCallback(
    (initialPortal?: PortalMode) => {
      const demoOverview = createInitialDemoOverview();
      setIsDemo(true);
      setIsAuthenticated(true);
      setTenant(DEMO_TENANT);
      setMember(DEMO_MEMBER);
      setOverview(demoOverview);
      setSelectedElderId(demoOverview.elders[0]?.id ?? "");
      setEvolutionConfig(DEMO_EVOLUTION_CONFIG);
      setEvolutionUsage({ sent_last_hour: 2, sent_today: 7 });
      setEvolutionInstances([
        {
          instanceName: "cuidarmais-familia",
          status: "open",
          ownerJid: "5511998124410@s.whatsapp.net",
          profileName: "RCS Prime Cuidar + · Família Oliveira",
        },
      ]);
      setMessages(DEMO_MESSAGES);
      setAiConfig(DEMO_AI_CONFIG);
      setKnowledgeBase(DEMO_KNOWLEDGE);
      setWorkflow(DEMO_WORKFLOW);
      if (initialPortal) {
        setPortalMode(initialPortal);
      }
      try {
        sessionStorage.setItem(DEMO_SESSION_KEY, "1");
      } catch {
        // ignore
      }
    },
    [setPortalMode],
  );

  // Boot auth session or ?autostart=1 demo mode
  useEffect(() => {
    let active = true;
    const init = async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.get("autostart") === "1") {
        if (active) {
          enterDemoMode();
          setIsReady(true);
        }
        return;
      }

      try {
        if (sessionStorage.getItem(DEMO_SESSION_KEY) === "1") {
          if (active) {
            enterDemoMode();
            setIsReady(true);
          }
          return;
        }
      } catch {
        // ignore
      }

      const client = getSupabaseAuthClient();
      if (client) {
        const { data } = await client.auth.getSession();
        if (data.session && active) {
          setIsDemo(false);
          setIsAuthenticated(true);
          await loadProductionData();
        }
      }
      if (active) setIsReady(true);
    };
    init();
    return () => {
      active = false;
    };
  }, [enterDemoMode, loadProductionData]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const client = getSupabaseAuthClient();
      if (!client || !isSupabaseConfigured()) {
        return {
          ok: false,
          error: "O acesso com conta pessoal estará disponível assim que o espaço estiver conectado. Você pode experimentar agora no Modo Demonstração.",
        };
      }
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        return { ok: false, error: "E-mail ou senha incorretos. Tente novamente." };
      }
      setIsDemo(false);
      setIsAuthenticated(true);
      await loadProductionData();
      notify("Bem-vindo(a) de volta ao RCS Prime Cuidar +!", "success");
      return { ok: true };
    },
    [loadProductionData, notify],
  );

  const registerWorkspace = useCallback(
    async (params: AuthSignUpParams) => {
      const client = getSupabaseAuthClient();
      if (!client || !isSupabaseConfigured()) {
        return {
          ok: false,
          error: "O cadastro de novo espaço requer a conexão ativa da conta. Enquanto isso, explore todas as telas no Modo Demonstração.",
        };
      }

      if (params.phone.trim()) {
        const check = sanitizePhoneNumber(params.phone);
        if (!check.valid) return { ok: false, error: check.error };
      }

      const { data: signUpData, error: signUpErr } = await client.auth.signUp({
        email: params.email.trim(),
        password: params.password,
        options: {
          data: { full_name: params.fullName.trim() },
        },
      });

      if (signUpErr) {
        return { ok: false, error: "Não foi possível criar a conta. Verifique o e-mail e use uma senha de pelo menos 6 caracteres." };
      }

      if (!signUpData.session) {
        return {
          ok: false,
          error: "Conta criada! Confirme seu e-mail e faça login para concluir a ativação do espaço.",
        };
      }

      const wsRes = await invokeEdge<{ tenant: TenantWorkspace }>("cm-workspace", {
        method: "POST",
        body: {
          workspace_name: params.workspaceName,
          full_name: params.fullName,
          elder_name: params.elderName,
          phone: params.phone,
        },
      });

      if (wsRes.error) {
        return { ok: false, error: wsRes.error };
      }

      setIsDemo(false);
      setIsAuthenticated(true);
      await loadProductionData();
      notify("Espaço de cuidado criado com sucesso!", "success");
      return { ok: true };
    },
    [loadProductionData, notify],
  );

  const logout = useCallback(async () => {
    try {
      sessionStorage.removeItem(DEMO_SESSION_KEY);
    } catch {
      // ignore
    }
    if (!isDemo) {
      const client = getSupabaseAuthClient();
      if (client) await client.auth.signOut();
    }
    setIsDemo(false);
    setIsAuthenticated(false);
    setTenant(null);
    setMember(null);
    setOverview(EMPTY_OVERVIEW);
    setSelectedElderId("");
    notify("Você saiu da conta com segurança.", "info");
  }, [isDemo, notify]);

  const refreshAll = useCallback(async () => {
    if (isDemo) {
      notify("Dados da demonstração atualizados.", "info");
      return;
    }
    await loadProductionData();
  }, [isDemo, loadProductionData, notify]);

  const selectedElder = useMemo(
    () => overview.elders.find((e) => e.id === selectedElderId) ?? overview.elders[0] ?? null,
    [overview.elders, selectedElderId],
  );

  // Sync selected elder's inclusive accessibility profile when elder changes
  useEffect(() => {
    if (!selectedElder) return;
    if (selectedElder.accessibility_text_scale) {
      setTextScale(selectedElder.accessibility_text_scale);
    }
    if (typeof selectedElder.accessibility_high_contrast === "boolean") {
      setHighContrast(selectedElder.accessibility_high_contrast);
    }
    if (typeof selectedElder.accessibility_voice_enabled === "boolean") {
      setVoiceEnabled(selectedElder.accessibility_voice_enabled);
    }
    if (typeof selectedElder.accessibility_reduced_motion === "boolean") {
      setReducedMotion(selectedElder.accessibility_reduced_motion);
    }
  }, [selectedElder?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------------------
  // Senior Care CRUD Actions (Demo reactive OR Production Edge Functions)
  // ---------------------------------------------------------------------------
  const saveElder = useCallback(
    async (input: Partial<ElderProfile> & { full_name: string }) => {
      if (isDemo) {
        if (input.id) {
          setOverview((prev) => ({
            ...prev,
            elders: prev.elders.map((e) => (e.id === input.id ? { ...e, ...input } : e)),
          }));
          notify("Perfil do idoso atualizado.", "success");
        } else {
          const created: ElderProfile = {
            id: `elder-${Date.now()}`,
            tenant_id: DEMO_TENANT.id,
            full_name: input.full_name.trim(),
            birth_date: input.birth_date ?? null,
            blood_type: input.blood_type ?? "",
            allergies: input.allergies ?? "",
            chronic_conditions: input.chronic_conditions ?? "",
            health_plan: input.health_plan ?? "",
            emergency_instructions: input.emergency_instructions ?? "",
            daily_water_goal_ml: input.daily_water_goal_ml ?? 2000,
            avatar_url: input.avatar_url ?? null,
          };
          setOverview((prev) => ({ ...prev, elders: [...prev.elders, created] }));
          setSelectedElderId(created.id);
          notify(`${created.full_name} adicionado(a) ao acompanhamento.`, "success");
        }
        return true;
      }

      const res = input.id
        ? await invokeEdge<ElderProfile>("cm-care", {
            method: "PATCH",
            query: { resource: "elders", id: input.id },
            body: input,
          })
        : await invokeEdge<ElderProfile>("cm-care", {
            method: "POST",
            query: { resource: "elders" },
            body: input,
          });

      if (res.error || !res.data) {
        notify(res.error || "Erro ao salvar perfil do idoso.", "error");
        return false;
      }
      await loadProductionData();
      notify("Perfil salvo com sucesso.", "success");
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const addCaregiver = useCallback(
    async (input: Omit<Caregiver, "id" | "tenant_id" | "phone_sanitized">) => {
      const check = sanitizePhoneNumber(input.phone_raw);
      if (!check.valid || !check.sanitized) {
        notify(check.error || "Telefone brasileiro inválido.", "error");
        return false;
      }
      if (isDemo) {
        const created: Caregiver = {
          ...input,
          id: `cg-${Date.now()}`,
          tenant_id: DEMO_TENANT.id,
          phone_sanitized: check.sanitized,
        };
        setOverview((prev) => ({ ...prev, caregivers: [created, ...prev.caregivers] }));
        notify(`Cuidador ${created.full_name} cadastrado!`, "success");
        return true;
      }
      const res = await invokeEdge<Caregiver>("cm-care", {
        method: "POST",
        query: { resource: "caregivers" },
        body: input,
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify("Cuidador cadastrado com sucesso.", "success");
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const deleteCaregiver = useCallback(
    async (id: string) => {
      if (isDemo) {
        setOverview((prev) => ({ ...prev, caregivers: prev.caregivers.filter((c) => c.id !== id) }));
        notify("Cuidador removido.", "info");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "DELETE",
        query: { resource: "caregivers", id },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify("Cuidador removido.", "info");
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const addMedication = useCallback(
    async (input: Omit<Medication, "id" | "tenant_id" | "is_active">) => {
      if (isDemo) {
        const created: Medication = {
          ...input,
          id: `med-${Date.now()}`,
          tenant_id: DEMO_TENANT.id,
          is_active: true,
        };
        setOverview((prev) => ({ ...prev, medications: [created, ...prev.medications] }));
        notify(`Medicamento ${created.name} adicionado à rotina.`, "success");
        return true;
      }
      const res = await invokeEdge<Medication>("cm-care", {
        method: "POST",
        query: { resource: "medications" },
        body: input,
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify("Medicamento cadastrado!", "success");
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const toggleMedicationActive = useCallback(
    async (id: string, isActive: boolean) => {
      if (isDemo) {
        setOverview((prev) => ({
          ...prev,
          medications: prev.medications.map((m) => (m.id === id ? { ...m, is_active: isActive } : m)),
        }));
        notify(isActive ? "Medicamento reativado." : "Medicamento pausado.", "info");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "PATCH",
        query: { resource: "medications", id },
        body: { is_active: isActive },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const deleteMedication = useCallback(
    async (id: string) => {
      if (isDemo) {
        setOverview((prev) => ({
          ...prev,
          medications: prev.medications.filter((m) => m.id !== id),
          medication_logs: prev.medication_logs.filter((l) => l.medication_id !== id),
        }));
        notify("Medicamento excluído.", "info");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "DELETE",
        query: { resource: "medications", id },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify("Medicamento excluído.", "info");
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const recordMedicationDose = useCallback(
    async (params: {
      medication_id: string;
      scheduled_date: string;
      scheduled_time: string;
      status: "taken" | "skipped" | "late";
      notes?: string;
    }) => {
      if (isDemo) {
        const med = overview.medications.find((m) => m.id === params.medication_id);
        if (!med) return false;
        const newLog: MedicationLog = {
          id: `mlog-${Date.now()}`,
          tenant_id: DEMO_TENANT.id,
          elder_id: med.elder_id,
          medication_id: med.id,
          scheduled_date: params.scheduled_date,
          scheduled_time: params.scheduled_time,
          status: params.status,
          taken_at: new Date().toISOString(),
          recorded_by_name: member?.full_name ?? "Cuidador",
          recorded_by_role: member?.role ?? "owner",
          notes: params.notes ?? "",
        };

        setOverview((prev) => {
          const filtered = prev.medication_logs.filter(
            (l) =>
              !(
                l.medication_id === params.medication_id &&
                l.scheduled_date === params.scheduled_date &&
                l.scheduled_time === params.scheduled_time
              ),
          );
          return {
            ...prev,
            medication_logs: [newLog, ...filtered],
            medications: prev.medications.map((m) =>
              m.id === med.id && params.status === "taken"
                ? { ...m, stock_quantity: Math.max(0, m.stock_quantity - 1) }
                : m,
            ),
          };
        });

        notify(
          params.status === "taken"
            ? `${med.name} marcado como tomado!`
            : `${med.name} registrado como pulado.`,
          params.status === "taken" ? "success" : "warning",
          "Cuidadores podem visualizar a confirmação em tempo real.",
        );
        return true;
      }

      const res = await invokeEdge<MedicationLog>("cm-care", {
        method: "POST",
        query: { resource: "medication-logs" },
        body: params,
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify(
        params.status === "taken" ? "Dose confirmada com sucesso!" : "Registro de dose atualizado.",
        "success",
      );
      return true;
    },
    [isDemo, loadProductionData, member, notify, overview.medications],
  );

  const uploadMediaFile = useCallback(
    async (file: File, folder: "prescriptions" | "medications" | "avatars") => {
      const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
      if (!allowed.includes(file.type)) {
        notify("Formato não suportado. Envie imagem JPG, PNG, WebP ou PDF.", "error");
        return null;
      }
      if (file.size > 10 * 1024 * 1024) {
        notify("Arquivo muito grande. O limite máximo é 10 MB.", "error");
        return null;
      }

      if (isDemo) {
        const objectUrl = URL.createObjectURL(file);
        notify("Arquivo anexado na demonstração!", "success");
        return {
          url: objectUrl,
          path: `demo/${folder}/${file.name}`,
          mime: file.type,
        };
      }

      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", folder);

      const res = await invokeEdge<{ url: string; path: string; mime: string }>("cm-media", {
        method: "POST",
        formData,
      });

      if (res.error || !res.data?.url) {
        notify(res.error || "Falha ao enviar arquivo.", "error");
        return null;
      }
      notify("Arquivo salvo no cofre de mídias!", "success");
      return res.data;
    },
    [isDemo, notify],
  );

  const addPrescription = useCallback(
    async (input: Omit<Prescription, "id" | "tenant_id">) => {
      if (isDemo) {
        const created: Prescription = {
          ...input,
          id: `rx-${Date.now()}`,
          tenant_id: DEMO_TENANT.id,
        };
        setOverview((prev) => ({ ...prev, prescriptions: [created, ...prev.prescriptions] }));
        notify("Receita médica arquivada!", "success");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "POST",
        query: { resource: "prescriptions" },
        body: input,
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify("Receita salva com sucesso!", "success");
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const deletePrescription = useCallback(
    async (id: string) => {
      if (isDemo) {
        setOverview((prev) => ({
          ...prev,
          prescriptions: prev.prescriptions.filter((p) => p.id !== id),
        }));
        notify("Receita removida.", "info");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "DELETE",
        query: { resource: "prescriptions", id },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const addAppointment = useCallback(
    async (input: Omit<Appointment, "id" | "tenant_id" | "status">) => {
      if (isDemo) {
        const created: Appointment = {
          ...input,
          id: `appt-${Date.now()}`,
          tenant_id: DEMO_TENANT.id,
          status: "scheduled",
        };
        setOverview((prev) => ({
          ...prev,
          appointments: [...prev.appointments, created].sort(
            (a, b) => new Date(a.appointment_at).getTime() - new Date(b.appointment_at).getTime(),
          ),
        }));
        notify("Consulta médica agendada!", "success");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "POST",
        query: { resource: "appointments" },
        body: input,
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify("Consulta agendada!", "success");
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const updateAppointmentStatus = useCallback(
    async (id: string, status: Appointment["status"], postVisitNotes?: string) => {
      if (isDemo) {
        setOverview((prev) => ({
          ...prev,
          appointments: prev.appointments.map((a) =>
            a.id === id
              ? { ...a, status, post_visit_notes: postVisitNotes ?? a.post_visit_notes }
              : a,
          ),
        }));
        notify("Status da consulta atualizado.", "success");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "PATCH",
        query: { resource: "appointments", id },
        body: { status, post_visit_notes: postVisitNotes },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify("Consulta atualizada.", "success");
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const deleteAppointment = useCallback(
    async (id: string) => {
      if (isDemo) {
        setOverview((prev) => ({
          ...prev,
          appointments: prev.appointments.filter((a) => a.id !== id),
        }));
        notify("Consulta removida.", "info");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "DELETE",
        query: { resource: "appointments", id },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const logWaterIntake = useCallback(
    async (amountMl: number, containerLabel: string) => {
      if (!selectedElder) return false;
      if (isDemo) {
        const entry: WaterLog = {
          id: `water-${Date.now()}`,
          tenant_id: DEMO_TENANT.id,
          elder_id: selectedElder.id,
          amount_ml: amountMl,
          container_label: containerLabel,
          logged_at: new Date().toISOString(),
          recorded_by_name: member?.full_name ?? "Idoso",
        };
        setOverview((prev) => ({ ...prev, water_logs: [entry, ...prev.water_logs] }));
        notify(`+${amountMl} ml de água registrados!`, "success");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "POST",
        query: { resource: "water-logs" },
        body: { elder_id: selectedElder.id, amount_ml: amountMl, container_label: containerLabel },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify(`+${amountMl} ml de água registrados!`, "success");
      return true;
    },
    [isDemo, loadProductionData, member, notify, selectedElder],
  );

  const deleteWaterLog = useCallback(
    async (id: string) => {
      if (isDemo) {
        setOverview((prev) => ({
          ...prev,
          water_logs: prev.water_logs.filter((w) => w.id !== id),
        }));
        notify("Registro de água removido.", "info");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "DELETE",
        query: { resource: "water-logs", id },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const addWellnessLog = useCallback(
    async (input: Omit<WellnessLog, "id" | "tenant_id" | "logged_at" | "recorded_by_name">) => {
      if (isDemo) {
        const created: WellnessLog = {
          ...input,
          id: `well-${Date.now()}`,
          tenant_id: DEMO_TENANT.id,
          logged_at: new Date().toISOString(),
          recorded_by_name: member?.full_name ?? "Cuidador",
        };
        setOverview((prev) => ({ ...prev, wellness_logs: [created, ...prev.wellness_logs] }));
        notify("Anotação de bem-estar registrada!", "success");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "POST",
        query: { resource: "wellness-logs" },
        body: input,
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify("Registro salvo!", "success");
      return true;
    },
    [isDemo, loadProductionData, member, notify],
  );

  const triggerEmergencyAlert = useCallback(
    async (params: { alert_type: EmergencyType; message: string; location_note?: string }) => {
      if (!selectedElder) return null;
      if (isDemo) {
        const created: EmergencyAlert = {
          id: `em-${Date.now()}`,
          tenant_id: DEMO_TENANT.id,
          elder_id: selectedElder.id,
          alert_type: params.alert_type,
          triggered_by_name: member?.full_name ?? selectedElder.full_name,
          message: params.message,
          location_note: params.location_note ?? "",
          status: "active",
          notified_count: overview.caregivers.length,
          created_at: new Date().toISOString(),
        };
        setOverview((prev) => ({ ...prev, emergency_alerts: [created, ...prev.emergency_alerts] }));
        const label =
          params.alert_type === "samu"
            ? "SAMU 192 + Família acionados!"
            : params.alert_type === "bombeiros"
              ? "Bombeiros 193 + Família acionados!"
              : "Família e Cuidadores notificados!";
        notify(label, "warning", `${overview.caregivers.length} cuidadores alertados imediatamente.`);
        return created;
      }

      const res = await invokeEdge<EmergencyAlert>("cm-care", {
        method: "POST",
        query: { resource: "emergency-alerts" },
        body: { elder_id: selectedElder.id, ...params },
      });
      if (res.error || !res.data) {
        notify(res.error || "Erro ao disparar alerta.", "error");
        return null;
      }
      await loadProductionData();
      notify("Alerta de emergência registrado e cuidadores notificados!", "warning");
      return res.data;
    },
    [isDemo, loadProductionData, member, notify, overview.caregivers.length, selectedElder],
  );

  const updateEmergencyStatus = useCallback(
    async (id: string, status: EmergencyAlert["status"]) => {
      if (isDemo) {
        setOverview((prev) => ({
          ...prev,
          emergency_alerts: prev.emergency_alerts.map((a) =>
            a.id === id
              ? { ...a, status, resolved_at: status === "resolved" ? new Date().toISOString() : null }
              : a,
          ),
        }));
        notify("Status do chamado atualizado.", "success");
        return true;
      }
      const res = await invokeEdge("cm-care", {
        method: "PATCH",
        query: { resource: "emergency-alerts", id },
        body: { status },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const verifyTutorPin = useCallback(
    async (pin: string) => {
      if (!tenant?.tutor_pin_enabled) {
        return { ok: true };
      }
      const check = validateTutorPin(pin);
      if (!check.valid) {
        return { ok: false, error: check.error };
      }
      if (isDemo) {
        if (pin.trim() === demoTutorPin) {
          return { ok: true };
        }
        return { ok: false, error: "Código incorreto. Na demonstração, use o código 1234." };
      }
      const res = await invokeEdge<{ verified: boolean }>("cm-workspace", {
        method: "POST",
        body: { action: "verify_tutor_pin", pin: pin.trim() },
      });
      if (res.error || !res.data?.verified) {
        return { ok: false, error: res.error || "Código do tutor incorreto." };
      }
      return { ok: true };
    },
    [demoTutorPin, isDemo, tenant?.tutor_pin_enabled],
  );

  const updateWorkspaceSettings = useCallback(
    async (
      updates: Partial<
        Pick<TenantWorkspace, "name" | "care_mode_default" | "portal_default" | "tutor_pin_enabled" | "emergency_notes">
      > & { tutor_pin?: string },
    ) => {
      if (updates.tutor_pin && updates.tutor_pin.trim().length > 0) {
        const pinCheck = validateTutorPin(updates.tutor_pin);
        if (!pinCheck.valid) {
          notify(pinCheck.error || "PIN do tutor inválido.", "error");
          return false;
        }
      }
      if (isDemo) {
        const { tutor_pin, ...rest } = updates;
        if (tutor_pin && tutor_pin.trim().length > 0) {
          setDemoTutorPin(tutor_pin.trim());
        }
        setTenant((prev) =>
          prev
            ? {
                ...prev,
                ...rest,
                tutor_pin_enabled:
                  tutor_pin && tutor_pin.trim().length > 0
                    ? updates.tutor_pin_enabled !== false
                    : rest.tutor_pin_enabled ?? prev.tutor_pin_enabled,
              }
            : prev,
        );
        notify("Preferências do espaço salvas!", "success");
        return true;
      }
      const res = await invokeEdge<{ tenant: TenantWorkspace }>("cm-workspace", {
        method: "PATCH",
        body: updates,
      });
      if (res.error || !res.data?.tenant) {
        notify(res.error || "Erro ao salvar preferências.", "error");
        return false;
      }
      setTenant(res.data.tenant);
      notify("Configurações salvas!", "success");
      return true;
    },
    [isDemo, notify],
  );

  // ---------------------------------------------------------------------------
  // Evolution API + Anti-Ban + OpenAI 5-Node Workflow
  // ---------------------------------------------------------------------------
  const saveEvolutionConfig = useCallback(
    async (input: Partial<EvolutionConfig> & { api_key?: string }) => {
      if (isDemo) {
        const clamped = clampAntiBanSettings({ ...evolutionConfig, ...input });
        const hasKey = Boolean(input.api_key?.trim()) || evolutionConfig.has_api_key;
        const masked = input.api_key?.trim()
          ? `••••••••${input.api_key.trim().slice(-4)}`
          : evolutionConfig.api_key_masked;
        setEvolutionConfig((prev) => ({
          ...prev,
          ...input,
          ...clamped,
          has_api_key: hasKey,
          api_key_masked: masked,
        }));
        notify("Configurações do WhatsApp & Anti-Ban salvas!", "success");
        return true;
      }
      const res = await invokeEdge<{ config: EvolutionConfig; usage: { sent_last_hour: number; sent_today: number } }>(
        "cm-evolution",
        { method: "PUT", body: input },
      );
      if (res.error || !res.data) {
        notify(res.error || "Erro ao salvar configuração.", "error");
        return false;
      }
      setEvolutionConfig(res.data.config);
      setEvolutionUsage(res.data.usage);
      notify("Configuração salva com segurança no servidor!", "success");
      return true;
    },
    [evolutionConfig, isDemo, notify],
  );

  const listEvolutionInstances = useCallback(
    async (overrides?: { base_url?: string; api_key?: string }) => {
      if (isDemo) {
        setEvolutionInstances([
          {
            instanceName: "cuidarmais-familia",
            status: "open",
            ownerJid: "5511998124410@s.whatsapp.net",
            profileName: "RCS Prime Cuidar + · Família Oliveira",
          },
          {
            instanceName: "plantao-cuidadores",
            status: "open",
            ownerJid: "5511987653321@s.whatsapp.net",
            profileName: "Plantão Enfermagem",
          },
        ]);
        notify("Instâncias listadas (modo demonstração somente leitura).", "success");
        return true;
      }
      const res = await invokeEdge<{ instances: EvolutionInstance[] }>("cm-evolution", {
        method: "POST",
        body: { action: "list_instances", ...overrides },
      });
      if (res.error || !res.data) {
        notify(res.error || "Falha ao listar instâncias.", "error");
        return false;
      }
      setEvolutionInstances(res.data.instances);
      notify(`${res.data.instances.length} instância(s) encontrada(s).`, "success");
      return true;
    },
    [isDemo, notify],
  );

  const sendWhatsAppMessage = useCallback(
    async (params: {
      phone: string;
      message: string;
      recipient_name?: string;
      caregiver_id?: string;
      event_type?: "manual" | "bulk";
      delay_applied_ms?: number;
      retries?: number;
    }) => {
      const check = sanitizePhoneNumber(params.phone);
      if (!check.valid || !check.sanitized) {
        return { ok: false, status: "failed" as const, error: check.error };
      }

      if (isDemo) {
        const guard = evaluateAntiBanGuard({
          settings: evolutionConfig,
          sentLastHour: evolutionUsage.sent_last_hour,
          sentToday: evolutionUsage.sent_today,
          isBulk: params.event_type === "bulk",
          alreadySentRecently: false,
        });
        const resolvedMsg = (
          evolutionConfig.spintax_enabled ? resolveSpintax(params.message) : params.message
        ).replace(/\{\{nome\}\}/g, params.recipient_name?.trim() || "Familiar");

        if (!guard.allowed) {
          const blockedLog: MessageLog = {
            id: `msg-${Date.now()}`,
            direction: "outbound",
            event_type: params.event_type ?? "manual",
            message: resolvedMsg,
            phone_sanitized: check.sanitized,
            instance_name: evolutionConfig.selected_instance || "cuidarmais-familia",
            status: "skipped_antiban",
            delay_applied_ms: params.delay_applied_ms ?? 0,
            antiban_reason: guard.reason,
            attempts: 0,
            created_at: new Date().toISOString(),
          };
          setMessages((prev) => [blockedLog, ...prev]);
          return { ok: false, status: "skipped_antiban" as const, error: guard.reason };
        }

        const sentLog: MessageLog = {
          id: `msg-${Date.now()}`,
          direction: "outbound",
          event_type: params.event_type ?? "manual",
          message: resolvedMsg,
          phone_sanitized: check.sanitized,
          instance_name: evolutionConfig.selected_instance || "cuidarmais-familia",
          status: "sent",
          delay_applied_ms: params.delay_applied_ms ?? computeTypingDelayMs(resolvedMsg),
          attempts: 1,
          created_at: new Date().toISOString(),
        };
        setMessages((prev) => [sentLog, ...prev]);
        setEvolutionUsage((u) => ({
          sent_last_hour: u.sent_last_hour + 1,
          sent_today: u.sent_today + 1,
        }));
        return { ok: true, status: "sent" as const };
      }

      const res = await invokeEdge<{ status: "sent" | "failed" | "skipped_antiban"; antiban_reason?: string }>(
        "cm-evolution",
        {
          method: "POST",
          body: { action: "send", ...params },
        },
      );
      await loadProductionData();
      if (res.status === 429) {
        return {
          ok: false,
          status: "skipped_antiban" as const,
          error: res.error || "Bloqueado pela proteção Anti-Ban.",
        };
      }
      if (res.error) {
        return { ok: false, status: "failed" as const, error: res.error };
      }
      return { ok: true, status: "sent" as const };
    },
    [evolutionConfig, evolutionUsage, isDemo, loadProductionData],
  );

  const saveAiConfig = useCallback(
    async (input: Partial<AiAgentConfig> & { openai_api_key?: string }) => {
      if (isDemo) {
        setAiConfig((prev) => ({
          ...prev,
          ...input,
          has_openai_key: Boolean(input.openai_api_key?.trim()) || prev.has_openai_key,
          openai_key_masked: input.openai_api_key?.trim()
            ? `••••••••${input.openai_api_key.trim().slice(-4)}`
            : prev.openai_key_masked,
        }));
        notify("Agente IA atualizado!", "success");
        return true;
      }
      const res = await invokeEdge<AiAgentConfig>("cm-ai", {
        method: "PUT",
        query: { resource: "ai-config" },
        body: input,
      });
      if (res.error || !res.data) {
        notify(res.error || "Erro ao salvar Agente IA.", "error");
        return false;
      }
      setAiConfig(res.data);
      notify("Configurações da OpenAI salvas no servidor!", "success");
      return true;
    },
    [isDemo, notify],
  );

  const addKnowledgeArticle = useCallback(
    async (input: Omit<KnowledgeArticle, "id" | "is_active" | "created_at">) => {
      if (isDemo) {
        const created: KnowledgeArticle = {
          ...input,
          id: `kb-${Date.now()}`,
          is_active: true,
          created_at: new Date().toISOString(),
        };
        setKnowledgeBase((prev) => [created, ...prev]);
        notify("Orientação adicionada à Base de Conhecimento.", "success");
        return true;
      }
      const res = await invokeEdge<KnowledgeArticle>("cm-ai", {
        method: "POST",
        query: { resource: "knowledge" },
        body: input,
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      notify("Artigo salvo na Base de Conhecimento!", "success");
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const toggleKnowledgeArticle = useCallback(
    async (id: string, isActive: boolean) => {
      if (isDemo) {
        setKnowledgeBase((prev) => prev.map((k) => (k.id === id ? { ...k, is_active: isActive } : k)));
        return true;
      }
      const res = await invokeEdge("cm-ai", {
        method: "PATCH",
        query: { resource: "knowledge", id },
        body: { is_active: isActive },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const deleteKnowledgeArticle = useCallback(
    async (id: string) => {
      if (isDemo) {
        setKnowledgeBase((prev) => prev.filter((k) => k.id !== id));
        notify("Artigo removido.", "info");
        return true;
      }
      const res = await invokeEdge("cm-ai", {
        method: "DELETE",
        query: { resource: "knowledge", id },
      });
      if (res.error) {
        notify(res.error, "error");
        return false;
      }
      await loadProductionData();
      return true;
    },
    [isDemo, loadProductionData, notify],
  );

  const saveWorkflow = useCallback(
    async (wf: WorkflowConfig) => {
      if (isDemo) {
        setWorkflow(wf);
        notify("Fluxo de 5 nós atualizado!", "success");
        return true;
      }
      const res = await invokeEdge<WorkflowConfig>("cm-ai", {
        method: "PUT",
        query: { resource: "workflow" },
        body: wf,
      });
      if (res.error || !res.data) {
        notify(res.error || "Erro ao salvar fluxo.", "error");
        return false;
      }
      setWorkflow(res.data);
      notify("Fluxo salvo com sucesso!", "success");
      return true;
    },
    [isDemo, notify],
  );

  const simulateAiAssistant = useCallback(
    async (message: string, history: Array<{ role: "user" | "assistant"; content: string }>) => {
      if (isDemo) {
        const elder = selectedElder;
        const elderMeds = overview.medications.filter((m) => m.elder_id === elder?.id && m.is_active);
        const todayStr = new Date().toISOString().slice(0, 10);
        const takenCount = overview.medication_logs.filter(
          (l) => l.elder_id === elder?.id && l.scheduled_date === todayStr && l.status === "taken",
        ).length;
        const waterToday = overview.water_logs
          .filter((w) => w.elder_id === elder?.id && w.logged_at.slice(0, 10) === todayStr)
          .reduce((acc, w) => acc + w.amount_ml, 0);
        const nextAppt = overview.appointments.find(
          (a) => a.elder_id === elder?.id && a.status === "scheduled",
        );

        const lower = message.toLowerCase();
        if (lower.includes("água") || lower.includes("agua") || lower.includes("bebeu")) {
          return {
            reply: `Olá! Hoje ${elder?.full_name ?? "a paciente"} já ingeriu ${waterToday} ml de água (meta diária de ${elder?.daily_water_goal_ml ?? 2000} ml). Se ela acabou de tomar mais um copo, posso registrar para você!`,
            care_action: lower.includes("bebeu mais") || lower.includes("tomou um copo")
              ? { type: "log_water", amount_ml: 250 }
              : null,
          };
        }
        if (lower.includes("consulta") || lower.includes("médico") || lower.includes("medico")) {
          return {
            reply: nextAppt
              ? `A próxima consulta de ${elder?.full_name} é de ${nextAppt.specialty} com ${nextAppt.doctor_name} em ${new Date(nextAppt.appointment_at).toLocaleString("pt-BR")} (${nextAppt.clinic_name}). Lembrete: ${nextAppt.preparation_notes || "levar receitas vigentes"}.`
              : "No momento não há nenhuma consulta agendada.",
            care_action: null,
          };
        }
        return {
          reply: `Oi! Acompanhamento de ${elder?.full_name ?? "hoje"}: ${takenCount} dose(s) confirmada(s) hoje entre ${elderMeds.length} medicamentos ativos (${elderMeds.map((m) => m.name).join(", ")}). Hidratação atual: ${waterToday} ml.`,
          care_action: null,
        };
      }

      const res = await invokeEdge<{ reply: string; care_action?: Record<string, unknown> | null }>(
        "cm-webhook-evolution",
        {
          method: "POST",
          query: { action: "simulate" },
          body: { message, history },
        },
      );
      if (res.error || !res.data) {
        return { reply: "", error: res.error || "Não foi possível simular a resposta." };
      }
      return res.data;
    },
    [isDemo, overview, selectedElder],
  );

  return (
    <AppContext.Provider
      value={{
        isReady,
        isAuthenticated,
        isDemo,
        loadingData,
        tenant,
        member,
        overview,
        selectedElderId,
        selectedElder,
        setSelectedElderId,
        evolutionConfig,
        evolutionUsage,
        evolutionInstances,
        messages,
        aiConfig,
        knowledgeBase,
        workflow,
        loginWithEmail,
        registerWorkspace,
        enterDemoMode,
        logout,
        refreshAll,
        verifyTutorPin,
        saveElder,
        addCaregiver,
        deleteCaregiver,
        addMedication,
        toggleMedicationActive,
        deleteMedication,
        recordMedicationDose,
        addPrescription,
        deletePrescription,
        uploadMediaFile,
        addAppointment,
        updateAppointmentStatus,
        deleteAppointment,
        logWaterIntake,
        deleteWaterLog,
        addWellnessLog,
        triggerEmergencyAlert,
        updateEmergencyStatus,
        updateWorkspaceSettings,
        saveEvolutionConfig,
        listEvolutionInstances,
        sendWhatsAppMessage,
        saveAiConfig,
        addKnowledgeArticle,
        toggleKnowledgeArticle,
        deleteKnowledgeArticle,
        saveWorkflow,
        simulateAiAssistant,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
