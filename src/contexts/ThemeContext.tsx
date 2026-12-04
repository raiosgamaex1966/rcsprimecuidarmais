import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type {
  AccessibilityTextScale,
  CareDisplayMode,
  PortalMode,
  ThemeMode,
} from "../types/care";
import { runCircularThemeReveal } from "../motion/motion.config";
import { speakPortuguese, stopSpeaking } from "../utils/accessibility";

interface ThemeContextValue {
  theme: ThemeMode;
  careMode: CareDisplayMode;
  portalMode: PortalMode;
  textScale: AccessibilityTextScale;
  highContrast: boolean;
  voiceEnabled: boolean;
  reducedMotion: boolean;
  sidebarCollapsed: boolean;
  toggleTheme: (originEl?: HTMLElement | null) => void;
  setThemeMode: (mode: ThemeMode, originEl?: HTMLElement | null) => void;
  toggleCareMode: () => void;
  setCareMode: (mode: CareDisplayMode) => void;
  setPortalMode: (mode: PortalMode) => void;
  setTextScale: (scale: AccessibilityTextScale) => void;
  cycleTextScale: () => void;
  setHighContrast: (enabled: boolean) => void;
  toggleHighContrast: () => void;
  setVoiceEnabled: (enabled: boolean) => void;
  toggleVoiceEnabled: () => void;
  setReducedMotion: (enabled: boolean) => void;
  toggleReducedMotion: () => void;
  speakIfEnabled: (text: string) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const THEME_KEY = "cm_theme_mode";
const CARE_MODE_KEY = "cm_care_display_mode";
const PORTAL_KEY = "cm_portal_mode";
const SCALE_KEY = "cm_text_scale";
const CONTRAST_KEY = "cm_high_contrast";
const VOICE_KEY = "cm_voice_enabled";
const MOTION_KEY = "cm_reduced_motion";
const SIDEBAR_KEY = "cm_sidebar_collapsed";

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = readStorage(THEME_KEY);
    return saved === "dark" || saved === "light" ? saved : "light";
  });

  const [careMode, setCareModeState] = useState<CareDisplayMode>(() => {
    const saved = readStorage(CARE_MODE_KEY);
    return saved === "senior" || saved === "caregiver" ? saved : "senior";
  });

  const [portalMode, setPortalModeState] = useState<PortalMode>(() => {
    const saved = readStorage(PORTAL_KEY);
    return saved === "elder" || saved === "tutor" ? saved : "elder";
  });

  const [textScale, setTextScaleState] = useState<AccessibilityTextScale>(() => {
    const saved = readStorage(SCALE_KEY);
    return saved === "normal" || saved === "large" || saved === "xlarge" ? saved : "large";
  });

  const [highContrast, setHighContrastState] = useState<boolean>(() => readStorage(CONTRAST_KEY) === "1");
  const [voiceEnabled, setVoiceEnabledState] = useState<boolean>(() => readStorage(VOICE_KEY) !== "0");
  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => readStorage(MOTION_KEY) === "1");
  const [sidebarCollapsed, setSidebarCollapsedState] = useState<boolean>(() => readStorage(SIDEBAR_KEY) === "1");

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
      root.setAttribute("data-theme", "dark");
    } else {
      root.classList.remove("dark");
      root.setAttribute("data-theme", "light");
    }
    writeStorage(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-care-mode", careMode);
    writeStorage(CARE_MODE_KEY, careMode);
  }, [careMode]);

  useEffect(() => {
    document.documentElement.setAttribute("data-portal", portalMode);
    writeStorage(PORTAL_KEY, portalMode);
  }, [portalMode]);

  useEffect(() => {
    document.documentElement.setAttribute("data-text-scale", textScale);
    writeStorage(SCALE_KEY, textScale);
  }, [textScale]);

  useEffect(() => {
    document.documentElement.setAttribute("data-high-contrast", highContrast ? "true" : "false");
    writeStorage(CONTRAST_KEY, highContrast ? "1" : "0");
  }, [highContrast]);

  useEffect(() => {
    writeStorage(VOICE_KEY, voiceEnabled ? "1" : "0");
    if (!voiceEnabled) stopSpeaking();
  }, [voiceEnabled]);

  useEffect(() => {
    document.documentElement.setAttribute("data-reduced-motion", reducedMotion ? "true" : "false");
    writeStorage(MOTION_KEY, reducedMotion ? "1" : "0");
  }, [reducedMotion]);

  const setPortalMode = useCallback((mode: PortalMode) => {
    setPortalModeState(mode);
  }, []);

  const setTextScale = useCallback((scale: AccessibilityTextScale) => {
    setTextScaleState(scale);
  }, []);

  const cycleTextScale = useCallback(() => {
    setTextScaleState((prev) => (prev === "normal" ? "large" : prev === "large" ? "xlarge" : "normal"));
  }, []);

  const setHighContrast = useCallback((enabled: boolean) => {
    setHighContrastState(enabled);
  }, []);

  const toggleHighContrast = useCallback(() => {
    setHighContrastState((prev) => !prev);
  }, []);

  const setVoiceEnabled = useCallback((enabled: boolean) => {
    setVoiceEnabledState(enabled);
  }, []);

  const toggleVoiceEnabled = useCallback(() => {
    setVoiceEnabledState((prev) => !prev);
  }, []);

  const setReducedMotion = useCallback((enabled: boolean) => {
    setReducedMotionState(enabled);
  }, []);

  const toggleReducedMotion = useCallback(() => {
    setReducedMotionState((prev) => !prev);
  }, []);

  const speakIfEnabled = useCallback(
    (text: string) => {
      if (voiceEnabled) {
        speakPortuguese(text);
      }
    },
    [voiceEnabled],
  );

  const setSidebarCollapsed = useCallback((collapsed: boolean) => {
    setSidebarCollapsedState(collapsed);
    writeStorage(SIDEBAR_KEY, collapsed ? "1" : "0");
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsedState((prev) => {
      const next = !prev;
      writeStorage(SIDEBAR_KEY, next ? "1" : "0");
      return next;
    });
  }, []);

  // Keyboard shortcut `[` to collapse/expand Tutor sidebar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (portalMode !== "tutor") return;
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      e.preventDefault();
      toggleSidebar();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [portalMode, toggleSidebar]);

  const setThemeMode = useCallback((mode: ThemeMode, originEl?: HTMLElement | null) => {
    runCircularThemeReveal(originEl ?? null, () => {
      setTheme(mode);
    });
  }, []);

  const toggleTheme = useCallback(
    (originEl?: HTMLElement | null) => {
      setThemeMode(theme === "light" ? "dark" : "light", originEl);
    },
    [theme, setThemeMode],
  );

  const toggleCareMode = useCallback(() => {
    setCareModeState((prev) => (prev === "senior" ? "caregiver" : "senior"));
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        careMode,
        portalMode,
        textScale,
        highContrast,
        voiceEnabled,
        reducedMotion,
        sidebarCollapsed,
        toggleTheme,
        setThemeMode,
        toggleCareMode,
        setCareMode: setCareModeState,
        setPortalMode,
        setTextScale,
        cycleTextScale,
        setHighContrast,
        toggleHighContrast,
        setVoiceEnabled,
        toggleVoiceEnabled,
        setReducedMotion,
        toggleReducedMotion,
        speakIfEnabled,
        toggleSidebar,
        setSidebarCollapsed,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
