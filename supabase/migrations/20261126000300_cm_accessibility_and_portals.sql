-- ============================================================================
-- Migration: 20261126000300_cm_accessibility_and_portals.sql
-- Purpose: Separate Elder Portal (inclusive accessibility) vs Tutor Portal
--          with server-side PIN protection and persistent elder accessibility
--          preferences (text scale, high contrast, voice guidance, reduced
--          motion, and cup-based hydration size).
-- ============================================================================

-- 1. Workspace portal defaults and optional Tutor PIN protection
ALTER TABLE public.cm_tenants
  ADD COLUMN IF NOT EXISTS portal_default TEXT NOT NULL DEFAULT 'elder'
    CHECK (portal_default IN ('elder', 'tutor')),
  ADD COLUMN IF NOT EXISTS tutor_pin_hash TEXT,
  ADD COLUMN IF NOT EXISTS tutor_pin_enabled BOOLEAN NOT NULL DEFAULT false;

-- 2. Individual elder accessibility profile (visual, motor, auditory, cognitive)
ALTER TABLE public.cm_elders
  ADD COLUMN IF NOT EXISTS accessibility_text_scale TEXT NOT NULL DEFAULT 'large'
    CHECK (accessibility_text_scale IN ('normal', 'large', 'xlarge')),
  ADD COLUMN IF NOT EXISTS accessibility_high_contrast BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS accessibility_voice_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS accessibility_reduced_motion BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS accessibility_cup_ml INTEGER NOT NULL DEFAULT 250
    CHECK (accessibility_cup_ml BETWEEN 100 AND 600);

COMMENT ON COLUMN public.cm_tenants.portal_default IS 'Default portal on entry: elder (visual/inclusive) or tutor (clinical management).';
COMMENT ON COLUMN public.cm_tenants.tutor_pin_hash IS 'Salted SHA-256 hash of optional 4-6 digit Tutor PIN. Never exposed to clients.';
COMMENT ON COLUMN public.cm_elders.accessibility_text_scale IS 'Inclusive reading scale for the Elder Portal: normal, large, or xlarge.';
COMMENT ON COLUMN public.cm_elders.accessibility_high_contrast IS 'WCAG AAA high-contrast mode for low-vision users.';
COMMENT ON COLUMN public.cm_elders.accessibility_voice_enabled IS 'Enables pt-BR read-aloud guidance buttons and spoken confirmations.';
COMMENT ON COLUMN public.cm_elders.accessibility_reduced_motion IS 'Disables animations for users sensitive to motion or dizziness.';
COMMENT ON COLUMN public.cm_elders.accessibility_cup_ml IS 'Default glass/cup size in ml for simplified cup-based water tracking.';
