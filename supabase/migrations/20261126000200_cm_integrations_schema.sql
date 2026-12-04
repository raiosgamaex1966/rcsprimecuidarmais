-- ============================================================================
-- Migration: 20261126000200_cm_integrations_schema.sql
-- Sistema: CuidarMais (Prefixo exclusivo: cm_)
-- Descrição: Integração Evolution API (v1/v2), Motor Anti-Ban (7 camadas),
--            Eventos Automáticos, Logs de Mensagens, Agente IA OpenAI,
--            Base de Conhecimento, Workflow 5 Nós e Sessões de Conversa.
-- ============================================================================

-- 1. Configuração da Evolution API + Eventos Automáticos + Anti-Ban (Server-Only)
CREATE TABLE IF NOT EXISTS public.cm_evolution_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.cm_tenants(id) ON DELETE CASCADE,

  -- Credenciais e Instância (instâncias estritamente somente leitura)
  base_url text NOT NULL DEFAULT '',
  api_key text NOT NULL DEFAULT '',
  selected_instance text NOT NULL DEFAULT '',

  -- Eventos automáticos de acompanhamento do idoso
  auto_on_med_taken boolean NOT NULL DEFAULT true,
  auto_on_med_missed boolean NOT NULL DEFAULT true,
  auto_on_emergency boolean NOT NULL DEFAULT true,
  auto_on_appointment boolean NOT NULL DEFAULT true,
  tpl_med_taken text NOT NULL DEFAULT 'Olá {{cuidador}}! {{idoso}} acabou de tomar {{medicamento}} ({{dosagem}}) às {{horario}}.',
  tpl_med_missed text NOT NULL DEFAULT 'Atenção {{cuidador}}: {{idoso}} ainda não confirmou {{medicamento}} previsto para {{horario}}.',
  tpl_emergency text NOT NULL DEFAULT 'EMERGÊNCIA CuidarMais: {{idoso}} acionou {{tipo_emergencia}} agora! Observação: {{detalhes}}',
  tpl_appointment text NOT NULL DEFAULT 'Lembrete CuidarMais: Consulta de {{idoso}} com {{medico}} ({{especialidade}}) em {{horario}}.',

  -- Motor Anti-Ban e Cadência (13 campos persistidos)
  antiban_enabled boolean NOT NULL DEFAULT true,
  delay_min_sec integer NOT NULL DEFAULT 8 CHECK (delay_min_sec BETWEEN 2 AND 60),
  delay_max_sec integer NOT NULL DEFAULT 18 CHECK (delay_max_sec BETWEEN 2 AND 120),
  batch_size integer NOT NULL DEFAULT 10 CHECK (batch_size BETWEEN 3 AND 50),
  batch_pause_sec integer NOT NULL DEFAULT 45 CHECK (batch_pause_sec BETWEEN 10 AND 300),
  hourly_limit integer NOT NULL DEFAULT 35 CHECK (hourly_limit BETWEEN 5 AND 200),
  daily_limit integer NOT NULL DEFAULT 120 CHECK (daily_limit BETWEEN 5 AND 1000),
  quiet_hours_enabled boolean NOT NULL DEFAULT true,
  quiet_start_hour integer NOT NULL DEFAULT 22 CHECK (quiet_start_hour BETWEEN 0 AND 23),
  quiet_end_hour integer NOT NULL DEFAULT 8 CHECK (quiet_end_hour BETWEEN 0 AND 23),
  simulate_typing boolean NOT NULL DEFAULT true,
  spintax_enabled boolean NOT NULL DEFAULT true,
  dedup_window_hours integer NOT NULL DEFAULT 24 CHECK (dedup_window_hours BETWEEN 0 AND 168),

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Auditoria Completa de Mensagens WhatsApp (Inbound + Outbound + Cotas Anti-Ban)
CREATE TABLE IF NOT EXISTS public.cm_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  elder_id uuid REFERENCES public.cm_elders(id) ON DELETE SET NULL,
  caregiver_id uuid REFERENCES public.cm_caregivers(id) ON DELETE SET NULL,
  direction text NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  event_type text NOT NULL DEFAULT 'manual'
    CHECK (event_type IN ('manual', 'bulk', 'med_taken', 'med_missed', 'emergency', 'appointment', 'ai_reply', 'inbound_webhook')),
  message text NOT NULL,
  phone_sanitized text NOT NULL,
  instance_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'sent'
    CHECK (status IN ('sent', 'failed', 'queued', 'received', 'skipped_antiban')),
  error_detail text,
  delay_applied_ms integer NOT NULL DEFAULT 0,
  antiban_reason text,
  attempts integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cm_messages_tenant_created_idx
  ON public.cm_messages (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS cm_messages_antiban_quota_idx
  ON public.cm_messages (tenant_id, direction, status, created_at DESC);

-- 3. Configuração do Agente IA OpenAI (Server-Only)
CREATE TABLE IF NOT EXISTS public.cm_ai_agent_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  openai_api_key text NOT NULL DEFAULT '',
  model text NOT NULL DEFAULT 'gpt-4o-mini',
  agent_name text NOT NULL DEFAULT 'Clara · Assistente CuidarMais',
  tone text NOT NULL DEFAULT 'Acolhedora, clara, objetiva e paciente',
  temperature numeric(3,2) NOT NULL DEFAULT 0.40,
  greeting_message text NOT NULL DEFAULT 'Olá! Sou a assistente do CuidarMais. Posso informar os horários de remédios, hidratação e consultas do seu familiar.',
  system_prompt text NOT NULL DEFAULT 'Você auxilia cuidadores e familiares no acompanhamento de idosos pelo WhatsApp. Use somente os dados reais de medicamentos, hidratação, consultas e orientações do painel. Nunca prescreva medicamentos nem substitua orientação médica.',
  auto_sync_care_data boolean NOT NULL DEFAULT true,
  auto_log_confirmations boolean NOT NULL DEFAULT true,
  fallback_human_message text NOT NULL DEFAULT 'Vou acionar o cuidador responsável para falar com você diretamente em instantes.',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Base de Conhecimento do Cuidado (Orientações, Rotinas, Contatos, Alergias)
CREATE TABLE IF NOT EXISTS public.cm_knowledge_base (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'rotina' CHECK (category IN ('medicamentos', 'rotina', 'emergencia', 'consultas', 'cuidados')),
  content text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cm_kb_tenant_active_idx ON public.cm_knowledge_base(tenant_id, is_active);

-- 5. Workflow Visual de 5 Nós (Fluxo WhatsApp IA)
CREATE TABLE IF NOT EXISTS public.cm_workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL UNIQUE REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Fluxo Principal · Acompanhamento WhatsApp IA',
  is_active boolean NOT NULL DEFAULT true,
  nodes jsonb NOT NULL DEFAULT '[]'::jsonb,
  edges jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Sessões de Conversa WhatsApp por Telefone
CREATE TABLE IF NOT EXISTS public.cm_conversation_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  phone_sanitized text NOT NULL,
  messages jsonb NOT NULL DEFAULT '[]'::jsonb,
  handoff_to_human boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, phone_sanitized)
);

-- ============================================================================
-- RLS Estrita: Tabelas de segredos (Evolution API & OpenAI) bloqueadas ao cliente
-- ============================================================================
ALTER TABLE public.cm_evolution_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_ai_agent_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_knowledge_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_conversation_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cm_evolution_server_only ON public.cm_evolution_config;
CREATE POLICY cm_evolution_server_only ON public.cm_evolution_config
  FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS cm_ai_server_only ON public.cm_ai_agent_config;
CREATE POLICY cm_ai_server_only ON public.cm_ai_agent_config
  FOR ALL USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS cm_messages_tenant_rls ON public.cm_messages;
CREATE POLICY cm_messages_tenant_rls ON public.cm_messages
  FOR SELECT USING (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_kb_tenant_rls ON public.cm_knowledge_base;
CREATE POLICY cm_kb_tenant_rls ON public.cm_knowledge_base
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_workflows_tenant_rls ON public.cm_workflows;
CREATE POLICY cm_workflows_tenant_rls ON public.cm_workflows
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_sessions_server_only ON public.cm_conversation_sessions;
CREATE POLICY cm_sessions_server_only ON public.cm_conversation_sessions
  FOR ALL USING (false) WITH CHECK (false);
