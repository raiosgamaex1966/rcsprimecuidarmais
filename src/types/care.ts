export type UserRole = "owner" | "caregiver_family" | "caregiver_private" | "elder";
export type CareDisplayMode = "senior" | "caregiver";
export type PortalMode = "elder" | "tutor";
export type AccessibilityTextScale = "normal" | "large" | "xlarge";
export type ThemeMode = "light" | "dark";

export interface TenantWorkspace {
  id: string;
  name: string;
  slug: string;
  care_mode_default: CareDisplayMode;
  portal_default?: PortalMode;
  tutor_pin_enabled?: boolean;
  emergency_notes: string;
  webhook_secret?: string;
}

export interface MemberProfile {
  user_id: string;
  email: string;
  full_name: string;
  role: UserRole;
}

export interface ElderProfile {
  id: string;
  tenant_id: string;
  full_name: string;
  birth_date: string | null;
  blood_type: string;
  allergies: string;
  chronic_conditions: string;
  health_plan: string;
  emergency_instructions: string;
  daily_water_goal_ml: number;
  avatar_url?: string | null;
  avatar_path?: string | null;
  accessibility_text_scale?: AccessibilityTextScale;
  accessibility_high_contrast?: boolean;
  accessibility_voice_enabled?: boolean;
  accessibility_reduced_motion?: boolean;
  accessibility_cup_ml?: number;
}

export interface Caregiver {
  id: string;
  tenant_id: string;
  elder_id: string | null;
  full_name: string;
  relationship: string;
  caregiver_type: "family" | "private";
  phone_raw: string;
  phone_sanitized: string;
  email: string;
  is_emergency_primary: boolean;
  receive_med_alerts: boolean;
  notes: string;
}

export type MedicationForm =
  | "comprimido"
  | "capsula"
  | "gotas"
  | "xarope"
  | "injecao"
  | "pomada"
  | "inalatorio"
  | "outro";

export interface Medication {
  id: string;
  tenant_id: string;
  elder_id: string;
  name: string;
  dosage: string;
  form: MedicationForm;
  schedule_times: string[];
  frequency_label: string;
  instructions: string;
  stock_quantity: number;
  stock_alert_threshold: number;
  prescriber_name: string;
  photo_url?: string | null;
  photo_path?: string | null;
  is_active: boolean;
}

export interface MedicationLog {
  id: string;
  tenant_id: string;
  elder_id: string;
  medication_id: string;
  scheduled_date: string; // YYYY-MM-DD
  scheduled_time: string; // HH:MM
  status: "taken" | "skipped" | "late";
  taken_at: string;
  recorded_by_name: string;
  recorded_by_role: string;
  notes: string;
}

export interface Prescription {
  id: string;
  tenant_id: string;
  elder_id: string;
  title: string;
  doctor_name: string;
  doctor_crm: string;
  specialty: string;
  issued_at: string;
  valid_until: string | null;
  medications_summary: string;
  notes: string;
  file_url?: string | null;
  file_path?: string | null;
  file_mime?: string | null;
}

export interface Appointment {
  id: string;
  tenant_id: string;
  elder_id: string;
  specialty: string;
  doctor_name: string;
  clinic_name: string;
  address: string;
  appointment_at: string;
  status: "scheduled" | "completed" | "cancelled";
  preparation_notes: string;
  post_visit_notes: string;
  companion_name: string;
}

export interface WaterLog {
  id: string;
  tenant_id: string;
  elder_id: string;
  amount_ml: number;
  container_label: string;
  logged_at: string;
  recorded_by_name: string;
}

export type WellnessCategory = "pressao" | "glicemia" | "sintoma" | "alimentacao" | "necessidade" | "humor";

export interface WellnessLog {
  id: string;
  tenant_id: string;
  elder_id: string;
  category: WellnessCategory;
  title: string;
  value_text: string;
  severity: "normal" | "atencao" | "urgente";
  notes: string;
  logged_at: string;
  recorded_by_name: string;
}

export type EmergencyType = "family" | "samu" | "bombeiros";

export interface EmergencyAlert {
  id: string;
  tenant_id: string;
  elder_id: string;
  alert_type: EmergencyType;
  triggered_by_name: string;
  message: string;
  location_note: string;
  status: "active" | "acknowledged" | "resolved";
  notified_count: number;
  created_at: string;
  resolved_at?: string | null;
}

export interface AntiBanSettings {
  antiban_enabled: boolean;
  delay_min_sec: number;
  delay_max_sec: number;
  batch_size: number;
  batch_pause_sec: number;
  hourly_limit: number;
  daily_limit: number;
  quiet_hours_enabled: boolean;
  quiet_start_hour: number;
  quiet_end_hour: number;
  simulate_typing: boolean;
  spintax_enabled: boolean;
  dedup_window_hours: number;
}

export interface EvolutionConfig extends AntiBanSettings {
  base_url: string;
  has_api_key: boolean;
  api_key_masked: string;
  selected_instance: string;
  auto_on_med_taken: boolean;
  auto_on_med_missed: boolean;
  auto_on_emergency: boolean;
  auto_on_appointment: boolean;
  tpl_med_taken: string;
  tpl_med_missed: string;
  tpl_emergency: string;
  tpl_appointment: string;
}

export interface EvolutionInstance {
  instanceName: string;
  status: string;
  ownerJid: string;
  profileName: string;
}

export interface MessageLog {
  id: string;
  direction: "outbound" | "inbound";
  event_type: "manual" | "bulk" | "med_taken" | "med_missed" | "emergency" | "appointment" | "ai_reply" | "inbound_webhook";
  message: string;
  phone_sanitized: string;
  instance_name: string;
  status: "sent" | "failed" | "queued" | "received" | "skipped_antiban";
  error_detail?: string | null;
  delay_applied_ms: number;
  antiban_reason?: string | null;
  attempts: number;
  created_at: string;
}

export interface AiAgentConfig {
  enabled: boolean;
  has_openai_key: boolean;
  openai_key_masked: string;
  model: "gpt-4o-mini" | "gpt-4o" | "gpt-4.1-mini" | "gpt-4.1";
  agent_name: string;
  tone: string;
  temperature: number;
  greeting_message: string;
  system_prompt: string;
  auto_sync_care_data: boolean;
  auto_log_confirmations: boolean;
  fallback_human_message: string;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: "medicamentos" | "rotina" | "emergencia" | "consultas" | "cuidados";
  content: string;
  is_active: boolean;
  created_at: string;
}

export interface WorkflowNode {
  id: string;
  type: "trigger" | "context" | "ai" | "action" | "reply";
  title: string;
  subtitle: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface WorkflowConfig {
  name: string;
  is_active: boolean;
  nodes: WorkflowNode[];
  edges: Array<{ from: string; to: string }>;
}

export interface CareOverviewData {
  elders: ElderProfile[];
  caregivers: Caregiver[];
  medications: Medication[];
  medication_logs: MedicationLog[];
  prescriptions: Prescription[];
  appointments: Appointment[];
  water_logs: WaterLog[];
  wellness_logs: WellnessLog[];
  emergency_alerts: EmergencyAlert[];
}
