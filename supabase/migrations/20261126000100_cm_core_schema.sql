-- ============================================================================
-- Migration: 20261126000100_cm_core_schema.sql
-- Sistema: CuidarMais (Prefixo exclusivo: cm_)
-- Descrição: Estrutura multi-tenant de cuidado ao idoso, cuidadores,
--            medicamentos, histórico de doses, receitas médicas, consultas,
--            hidratação, bem-estar, emergências e bucket de mídias (cm-media).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Workspaces / Tenants
CREATE TABLE IF NOT EXISTS public.cm_tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  owner_user_id uuid NOT NULL,
  care_mode_default text NOT NULL DEFAULT 'senior' CHECK (care_mode_default IN ('senior', 'caregiver')),
  emergency_notes text NOT NULL DEFAULT '',
  webhook_secret text NOT NULL DEFAULT encode(gen_random_bytes(24), 'hex'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Membros do Workspace (Controle multi-tenant via JWT -> tenant_id)
CREATE TABLE IF NOT EXISTS public.cm_tenant_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'caregiver_family', 'caregiver_private', 'elder')),
  phone_sanitized text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, user_id)
);

CREATE INDEX IF NOT EXISTS cm_tenant_members_user_idx ON public.cm_tenant_members(user_id);

-- 3. Perfis de Idosos acompanhados
CREATE TABLE IF NOT EXISTS public.cm_elders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  birth_date date,
  blood_type text NOT NULL DEFAULT '',
  allergies text NOT NULL DEFAULT '',
  chronic_conditions text NOT NULL DEFAULT '',
  health_plan text NOT NULL DEFAULT '',
  emergency_instructions text NOT NULL DEFAULT '',
  daily_water_goal_ml integer NOT NULL DEFAULT 2000 CHECK (daily_water_goal_ml BETWEEN 500 AND 5000),
  avatar_url text,
  avatar_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cm_elders_tenant_idx ON public.cm_elders(tenant_id, created_at DESC);

-- 4. Cuidadores (Familiares ou Particulares)
CREATE TABLE IF NOT EXISTS public.cm_caregivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  elder_id uuid REFERENCES public.cm_elders(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  relationship text NOT NULL DEFAULT 'Familiar',
  caregiver_type text NOT NULL DEFAULT 'family' CHECK (caregiver_type IN ('family', 'private')),
  phone_raw text NOT NULL,
  phone_sanitized text NOT NULL,
  email text NOT NULL DEFAULT '',
  is_emergency_primary boolean NOT NULL DEFAULT false,
  receive_med_alerts boolean NOT NULL DEFAULT true,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cm_caregivers_tenant_idx ON public.cm_caregivers(tenant_id, is_emergency_primary DESC);

-- 5. Medicamentos prescritos
CREATE TABLE IF NOT EXISTS public.cm_medications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  elder_id uuid NOT NULL REFERENCES public.cm_elders(id) ON DELETE CASCADE,
  name text NOT NULL,
  dosage text NOT NULL,
  form text NOT NULL DEFAULT 'comprimido' CHECK (form IN ('comprimido', 'capsula', 'gotas', 'xarope', 'injecao', 'pomada', 'inalatorio', 'outro')),
  schedule_times text[] NOT NULL DEFAULT ARRAY['08:00']::text[],
  frequency_label text NOT NULL DEFAULT 'Diário',
  instructions text NOT NULL DEFAULT '',
  stock_quantity integer NOT NULL DEFAULT 30 CHECK (stock_quantity >= 0),
  stock_alert_threshold integer NOT NULL DEFAULT 7 CHECK (stock_alert_threshold >= 0),
  prescriber_name text NOT NULL DEFAULT '',
  photo_url text,
  photo_path text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cm_medications_tenant_elder_idx ON public.cm_medications(tenant_id, elder_id, is_active);

-- 6. Registro de Doses Tomadas / Puladas (Acompanhamento Remoto)
CREATE TABLE IF NOT EXISTS public.cm_medication_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  elder_id uuid NOT NULL REFERENCES public.cm_elders(id) ON DELETE CASCADE,
  medication_id uuid NOT NULL REFERENCES public.cm_medications(id) ON DELETE CASCADE,
  scheduled_date date NOT NULL DEFAULT CURRENT_DATE,
  scheduled_time text NOT NULL,
  status text NOT NULL DEFAULT 'taken' CHECK (status IN ('taken', 'skipped', 'late')),
  taken_at timestamptz NOT NULL DEFAULT now(),
  recorded_by_name text NOT NULL DEFAULT 'Idoso',
  recorded_by_role text NOT NULL DEFAULT 'elder',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, medication_id, scheduled_date, scheduled_time)
);

CREATE INDEX IF NOT EXISTS cm_med_logs_tenant_date_idx ON public.cm_medication_logs(tenant_id, elder_id, scheduled_date DESC);

-- 7. Receitas Médicas (com anexo em Supabase Storage cm-media)
CREATE TABLE IF NOT EXISTS public.cm_prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  elder_id uuid NOT NULL REFERENCES public.cm_elders(id) ON DELETE CASCADE,
  title text NOT NULL,
  doctor_name text NOT NULL,
  doctor_crm text NOT NULL DEFAULT '',
  specialty text NOT NULL DEFAULT 'Clínica Geral',
  issued_at date NOT NULL DEFAULT CURRENT_DATE,
  valid_until date,
  medications_summary text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  file_url text,
  file_path text,
  file_mime text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cm_prescriptions_tenant_idx ON public.cm_prescriptions(tenant_id, elder_id, issued_at DESC);

-- 8. Consultas Médicas
CREATE TABLE IF NOT EXISTS public.cm_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  elder_id uuid NOT NULL REFERENCES public.cm_elders(id) ON DELETE CASCADE,
  specialty text NOT NULL,
  doctor_name text NOT NULL,
  clinic_name text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  appointment_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
  preparation_notes text NOT NULL DEFAULT '',
  post_visit_notes text NOT NULL DEFAULT '',
  companion_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cm_appointments_tenant_idx ON public.cm_appointments(tenant_id, elder_id, appointment_at ASC);

-- 9. Consumo de Água / Hidratação
CREATE TABLE IF NOT EXISTS public.cm_water_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  elder_id uuid NOT NULL REFERENCES public.cm_elders(id) ON DELETE CASCADE,
  amount_ml integer NOT NULL CHECK (amount_ml BETWEEN 50 AND 2000),
  container_label text NOT NULL DEFAULT 'Copo (250 ml)',
  logged_at timestamptz NOT NULL DEFAULT now(),
  recorded_by_name text NOT NULL DEFAULT 'Idoso',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cm_water_logs_tenant_idx ON public.cm_water_logs(tenant_id, elder_id, logged_at DESC);

-- 10. Necessidades, Sinais Vitais & Bem-Estar
CREATE TABLE IF NOT EXISTS public.cm_wellness_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  elder_id uuid NOT NULL REFERENCES public.cm_elders(id) ON DELETE CASCADE,
  category text NOT NULL DEFAULT 'necessidade' CHECK (category IN ('pressao', 'glicemia', 'sintoma', 'alimentacao', 'necessidade', 'humor')),
  title text NOT NULL,
  value_text text NOT NULL DEFAULT '',
  severity text NOT NULL DEFAULT 'normal' CHECK (severity IN ('normal', 'atencao', 'urgente')),
  notes text NOT NULL DEFAULT '',
  logged_at timestamptz NOT NULL DEFAULT now(),
  recorded_by_name text NOT NULL DEFAULT 'Idoso',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cm_wellness_logs_tenant_idx ON public.cm_wellness_logs(tenant_id, elder_id, logged_at DESC);

-- 11. Acionamentos de Emergência (Família/Cuidador, SAMU 192, Bombeiros 193)
CREATE TABLE IF NOT EXISTS public.cm_emergency_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.cm_tenants(id) ON DELETE CASCADE,
  elder_id uuid NOT NULL REFERENCES public.cm_elders(id) ON DELETE CASCADE,
  alert_type text NOT NULL CHECK (alert_type IN ('family', 'samu', 'bombeiros')),
  triggered_by_name text NOT NULL DEFAULT 'Idoso',
  message text NOT NULL,
  location_note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'acknowledged', 'resolved')),
  notified_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

CREATE INDEX IF NOT EXISTS cm_emergency_alerts_tenant_idx ON public.cm_emergency_alerts(tenant_id, created_at DESC);

-- ============================================================================
-- Storage Bucket para Receitas, Fotos de Medicamentos e Perfis (cm-media)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'cm-media',
  'cm-media',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- Row Level Security (RLS) como última linha de defesa multi-tenant
-- Toda operação da aplicação passa por Edge Functions (service_role + JWT).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.cm_is_tenant_member(target_tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.cm_tenant_members m
    WHERE m.tenant_id = target_tenant_id
      AND m.user_id = auth.uid()
  );
$$;

ALTER TABLE public.cm_tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_elders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_caregivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_medication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_water_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_wellness_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cm_emergency_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cm_tenants_member_select ON public.cm_tenants;
CREATE POLICY cm_tenants_member_select ON public.cm_tenants
  FOR SELECT USING (public.cm_is_tenant_member(id));

DROP POLICY IF EXISTS cm_members_self_select ON public.cm_tenant_members;
CREATE POLICY cm_members_self_select ON public.cm_tenant_members
  FOR SELECT USING (user_id = auth.uid() OR public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_elders_tenant_rls ON public.cm_elders;
CREATE POLICY cm_elders_tenant_rls ON public.cm_elders
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_caregivers_tenant_rls ON public.cm_caregivers;
CREATE POLICY cm_caregivers_tenant_rls ON public.cm_caregivers
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_medications_tenant_rls ON public.cm_medications;
CREATE POLICY cm_medications_tenant_rls ON public.cm_medications
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_med_logs_tenant_rls ON public.cm_medication_logs;
CREATE POLICY cm_med_logs_tenant_rls ON public.cm_medication_logs
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_prescriptions_tenant_rls ON public.cm_prescriptions;
CREATE POLICY cm_prescriptions_tenant_rls ON public.cm_prescriptions
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_appointments_tenant_rls ON public.cm_appointments;
CREATE POLICY cm_appointments_tenant_rls ON public.cm_appointments
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_water_logs_tenant_rls ON public.cm_water_logs;
CREATE POLICY cm_water_logs_tenant_rls ON public.cm_water_logs
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_wellness_logs_tenant_rls ON public.cm_wellness_logs;
CREATE POLICY cm_wellness_logs_tenant_rls ON public.cm_wellness_logs
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));

DROP POLICY IF EXISTS cm_emergency_alerts_tenant_rls ON public.cm_emergency_alerts;
CREATE POLICY cm_emergency_alerts_tenant_rls ON public.cm_emergency_alerts
  FOR ALL USING (public.cm_is_tenant_member(tenant_id)) WITH CHECK (public.cm_is_tenant_member(tenant_id));
