import React, { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import gsap from "gsap";
import {
  LayoutDashboard,
  Pill,
  FileText,
  CalendarClock,
  Droplets,
  ClipboardList,
  ShieldAlert,
  MessageSquareHeart,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Type,
  LogOut,
  Menu,
  BookOpen,
  ChevronDown,
  Users,
  X,
  HeartHandshake,
} from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useTheme } from "../contexts/ThemeContext";
import { MOTION_DURATION, MOTION_EASE, q } from "../motion/motion.config";

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  group: "rotina" | "saude" | "comunicacao";
}

const NAV_ITEMS: NavItem[] = [
  { to: "/tutor/dashboard", label: "Início", shortLabel: "Início", icon: LayoutDashboard, group: "rotina" },
  { to: "/tutor/medicamentos", label: "Medicamentos", shortLabel: "Remédios", icon: Pill, group: "rotina" },
  { to: "/tutor/hidratacao", label: "Água & Bem-Estar", shortLabel: "Água", icon: Droplets, group: "rotina" },
  { to: "/tutor/emergencia", label: "Emergência", shortLabel: "Emergência", icon: ShieldAlert, group: "rotina" },
  { to: "/tutor/receitas", label: "Receitas Médicas", shortLabel: "Receitas", icon: FileText, group: "saude" },
  { to: "/tutor/consultas", label: "Consultas Médicas", shortLabel: "Consultas", icon: CalendarClock, group: "saude" },
  { to: "/tutor/relatorios", label: "Relatório p/ Consulta", shortLabel: "Relatório", icon: ClipboardList, group: "saude" },
  { to: "/tutor/whatsapp", label: "WhatsApp e IA", shortLabel: "WhatsApp", icon: MessageSquareHeart, group: "comunicacao" },
  { to: "/tutor/configuracoes", label: "Configurações", shortLabel: "Ajustes", icon: Settings, group: "comunicacao" },
];

const MOBILE_PRIMARY_ROUTES = ["/tutor/dashboard", "/tutor/medicamentos", "/tutor/emergencia", "/tutor/hidratacao"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { tenant, member, isDemo, overview, selectedElder, setSelectedElderId, logout } = useApp();
  const { theme, careMode, sidebarCollapsed, setPortalMode, toggleTheme, toggleCareMode, toggleSidebar } = useTheme();

  useEffect(() => {
    setPortalMode("tutor");
  }, [setPortalMode]);

  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [saudeOpen, setSaudeOpen] = useState(true);
  const [hoveredRailItem, setHoveredRailItem] = useState<{ label: string; top: number } | null>(null);

  const mainContentRef = useRef<HTMLDivElement | null>(null);
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);
  const themeBtnRef = useRef<HTMLButtonElement | null>(null);

  // Smooth GSAP route entrance transition
  useEffect(() => {
    const el = mainContentRef.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: q(MOTION_DURATION.routeEnter, "subtle"),
          ease: MOTION_EASE.archOut,
          clearProps: "transform,opacity",
        },
      );
    }, el);
    return () => ctx.revert();
  }, [location.pathname]);

  // Mobile bottom-sheet GSAP animation
  useEffect(() => {
    if (!mobileMoreOpen || !mobileSheetRef.current) return;
    const el = mobileSheetRef.current;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { y: 40, opacity: 0 },
        { y: 0, opacity: 1, duration: q(0.36), ease: MOTION_EASE.archOut, clearProps: "transform" },
      );
    }, el);
    return () => ctx.revert();
  }, [mobileMoreOpen]);

  const rotinaItems = NAV_ITEMS.filter((i) => i.group === "rotina");
  const saudeItems = NAV_ITEMS.filter((i) => i.group === "saude");
  const commItems = NAV_ITEMS.filter((i) => i.group === "comunicacao");

  const activeAlertsCount = overview.emergency_alerts.filter((a) => a.status === "active").length;

  const renderDesktopNavLink = (item: NavItem) => {
    const Icon = item.icon;
    const isEmergency = item.to === "/tutor/emergencia";

    return (
      <NavLink
        key={item.to}
        to={item.to}
        aria-label={item.label}
        onMouseEnter={(e) => {
          if (!sidebarCollapsed) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setHoveredRailItem({ label: item.label, top: rect.top + rect.height / 2 });
        }}
        onMouseLeave={() => setHoveredRailItem(null)}
        onFocus={(e) => {
          if (!sidebarCollapsed) return;
          const rect = e.currentTarget.getBoundingClientRect();
          setHoveredRailItem({ label: item.label, top: rect.top + rect.height / 2 });
        }}
        onBlur={() => setHoveredRailItem(null)}
        className={({ isActive }) =>
          `relative flex items-center rounded-2xl font-semibold transition-colors ${
            sidebarCollapsed
              ? "justify-center w-12 h-12 mx-auto"
              : "gap-3 px-3.5 py-3 w-full"
          } ${
            isActive
              ? isEmergency
                ? "bg-[#c92a2a] text-white shadow-sm"
                : "bg-[var(--accent)] text-white shadow-sm"
              : isEmergency
                ? "text-[var(--bad)] hover:bg-[var(--bad-soft)]"
                : "text-[var(--ink-2)] hover:bg-[var(--card-2)] hover:text-[var(--ink)]"
          }`
        }
      >
        <Icon className="w-5 h-5 shrink-0" />
        {!sidebarCollapsed ? (
          <span className="truncate text-[0.98rem] leading-none">{item.label}</span>
        ) : null}
        {isEmergency && activeAlertsCount > 0 ? (
          <span
            className={`font-mono-num text-xs font-bold rounded-full flex items-center justify-center bg-[#c92a2a] text-white ${
              sidebarCollapsed ? "absolute -top-1 -right-1 w-5 h-5" : "ml-auto px-2 py-0.5"
            }`}
          >
            {activeAlertsCount}
          </span>
        ) : null}
      </NavLink>
    );
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--ink)]">
      <a href="#tutor-main-content" className="cm-skip-link">
        Pular para o conteúdo principal
      </a>
      {/* =====================================================================
          DESKTOP SIDEBAR (Validated Expanded 256px & Collapsed 78px Rail)
         ===================================================================== */}
      <aside
        aria-label="Menu lateral do tutor"
        data-testid="desktop-sidebar"
        data-collapsed={sidebarCollapsed ? "true" : "false"}
        style={{ width: sidebarCollapsed ? "var(--side-rail)" : "var(--side-w)" }}
        className="no-print hidden md:flex flex-col fixed top-0 left-0 bottom-0 z-40 bg-[var(--card)] border-r border-[var(--line)] transition-[width] duration-300 ease-out"
      >
        {/* Brand Header */}
        <div
          className={`flex items-center h-[72px] border-b border-[var(--line)] shrink-0 ${
            sidebarCollapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          <button
            type="button"
            onClick={() => navigate("/tutor/dashboard")}
            aria-label="Ir para o início do Painel do Tutor"
            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-[var(--accent)] text-white flex items-center justify-center font-display font-extrabold text-xl shrink-0">
              C+
            </div>
            {!sidebarCollapsed ? (
              <span className="font-display font-bold text-lg tracking-tight text-[var(--ink)] whitespace-nowrap truncate">
                RCS Prime Cuidar +
              </span>
            ) : null}
          </button>

          {!sidebarCollapsed ? (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Recolher menu lateral"
              title="Recolher menu ([)"
              className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--ink-3)] hover:text-[var(--ink)] hover:bg-[var(--card-2)] transition-colors shrink-0 cursor-pointer"
            >
              <PanelLeftClose className="w-5 h-5" />
            </button>
          ) : null}
        </div>

        {/* Expand button when collapsed */}
        {sidebarCollapsed ? (
          <div className="py-2.5 flex justify-center border-b border-[var(--line)] shrink-0">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Expandir menu lateral"
              title="Expandir menu ([)"
              className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--card-2)] transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-5 h-5" />
            </button>
          </div>
        ) : null}

        {/* Scrollable Navigation Links */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-5">
          {/* Group 1: Rotina Diária */}
          <div className="space-y-1.5">
            {!sidebarCollapsed ? (
              <div className="px-3 pb-1 text-xs font-semibold text-[var(--ink-3)]">
                Rotina Diária
              </div>
            ) : null}
            {rotinaItems.map(renderDesktopNavLink)}
          </div>

          {/* Group 2: Saúde & Documentos (Accordion when expanded, clean icons when collapsed) */}
          <div className="space-y-1.5">
            {!sidebarCollapsed ? (
              <button
                type="button"
                onClick={() => setSaudeOpen((prev) => !prev)}
                aria-expanded={saudeOpen}
                className="w-full flex items-center justify-between px-3 pb-1 text-xs font-semibold text-[var(--ink-3)] hover:text-[var(--ink)] cursor-pointer"
              >
                <span>Saúde e Documentos</span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${saudeOpen ? "rotate-0" : "-rotate-90"}`}
                />
              </button>
            ) : (
              <div className="mx-3 border-t border-[var(--line)] my-2" />
            )}

            {(sidebarCollapsed || saudeOpen) && saudeItems.map(renderDesktopNavLink)}
          </div>

          {/* Group 3: Comunicação & Ajustes */}
          <div className="space-y-1.5">
            {!sidebarCollapsed ? (
              <div className="px-3 pb-1 text-xs font-semibold text-[var(--ink-3)]">
                Comunicação e Sistema
              </div>
            ) : (
              <div className="mx-3 border-t border-[var(--line)] my-2" />
            )}
            {commItems.map(renderDesktopNavLink)}
          </div>
        </nav>

        {/* Bottom Footer: Guia + User + Logout */}
        <div className="p-3 border-t border-[var(--line)] space-y-2 shrink-0">
          <a
            href="./guia.html"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Abrir Guia de Uso Interativo"
            className={`flex items-center rounded-xl text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--card-2)] font-medium transition-colors ${
              sidebarCollapsed ? "justify-center w-12 h-11 mx-auto" : "gap-2.5 px-3 py-2.5 text-sm"
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed ? <span className="truncate">Guia de Uso</span> : null}
          </a>

          {!sidebarCollapsed ? (
            <div className="px-3 py-2 rounded-xl bg-[var(--card-2)]">
              <div className="text-sm font-semibold text-[var(--ink)] truncate">
                {member?.full_name ?? "Cuidador"}
              </div>
              <div className="text-xs text-[var(--ink-3)] truncate">
                {tenant?.name ?? "RCS Prime Cuidar +"} {isDemo ? "· Demonstração" : ""}
              </div>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => logout()}
            aria-label="Sair da conta"
            className={`flex items-center rounded-xl text-[var(--ink-3)] hover:text-[var(--bad)] hover:bg-[var(--bad-soft)] font-semibold transition-colors cursor-pointer ${
              sidebarCollapsed ? "justify-center w-12 h-11 mx-auto" : "gap-2.5 px-3 py-2.5 w-full text-sm"
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed ? <span>Sair</span> : null}
          </button>
        </div>
      </aside>

      {/* Floating Tooltip Flyout for Collapsed Rail */}
      {sidebarCollapsed && hoveredRailItem ? (
        <div
          style={{
            top: hoveredRailItem.top,
            left: "calc(var(--side-rail) + 10px)",
            transform: "translateY(-50%)",
          }}
          className="no-print hidden md:block fixed z-50 px-3.5 py-2 rounded-xl bg-[var(--noir)] text-[var(--noir-ink)] text-sm font-semibold shadow-lg pointer-events-none whitespace-nowrap"
        >
          {hoveredRailItem.label}
        </div>
      ) : null}

      {/* =====================================================================
          MAIN CONTENT AREA (Auto-reflows with Expanded / Collapsed Sidebar)
         ===================================================================== */}
      <div
        className={`flex-1 flex flex-col min-w-0 min-h-screen transition-[margin-left] duration-300 ease-out ${
          sidebarCollapsed ? "md:ml-[78px]" : "md:ml-[256px]"
        }`}
      >
        {/* Top Context Bar */}
        <header className="no-print sticky top-0 z-30 h-[72px] bg-[var(--bg)]/90 backdrop-blur-md border-b border-[var(--line)] px-4 md:px-7 flex items-center justify-between gap-3">
          {/* Left: Mobile brand OR Elder switcher */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="md:hidden w-9 h-9 rounded-xl bg-[var(--accent)] text-white flex items-center justify-center font-display font-extrabold text-base shrink-0">
              C+
            </div>

            {overview.elders.length > 0 ? (
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 text-[var(--ink-3)] hidden sm:block shrink-0" />
                <label htmlFor="elder-switcher" className="sr-only">
                  Selecionar idoso acompanhado
                </label>
                <select
                  id="elder-switcher"
                  value={selectedElder?.id ?? ""}
                  onChange={(e) => setSelectedElderId(e.target.value)}
                  className="bg-[var(--card)] text-[var(--ink)] border border-[var(--line-2)] rounded-xl px-3 py-2 text-sm md:text-base font-semibold max-w-[180px] sm:max-w-[270px] truncate cursor-pointer"
                >
                  {overview.elders.map((elder) => (
                    <option key={elder.id} value={elder.id}>
                      {elder.full_name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="font-display font-bold text-lg text-[var(--ink)] truncate">
                {tenant?.name ?? "RCS Prime Cuidar +"}
              </span>
            )}
          </div>

          {/* Right: Switch to Elder Portal + Reading Size + Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setPortalMode("elder");
                navigate("/idoso");
              }}
              aria-label="Abrir Tela Fácil do Idoso"
              className="flex items-center gap-2 h-11 px-3.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <HeartHandshake className="w-4 h-4 shrink-0" />
              <span>Tela do Idoso</span>
            </button>

            <button
              type="button"
              onClick={toggleCareMode}
              aria-label={
                careMode === "senior"
                  ? "Alternar para visão compacta de tutor"
                  : "Alternar para letras maiores no painel do tutor"
              }
              className="hidden lg:flex items-center gap-2 h-11 px-3.5 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line)] text-sm font-semibold text-[var(--ink)] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Type className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>{careMode === "senior" ? "Letras Maiores" : "Visão Compacta"}</span>
            </button>

            <button
              ref={themeBtnRef}
              type="button"
              onClick={() => toggleTheme(themeBtnRef.current)}
              aria-label={theme === "light" ? "Ativar modo escuro" : "Ativar modo claro"}
              className="w-11 h-11 rounded-xl flex items-center justify-center bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line)] text-[var(--ink)] shrink-0 transition-colors cursor-pointer"
            >
              {theme === "light" ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </button>
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main
          id="tutor-main-content"
          className="flex-1 px-4 sm:px-6 md:px-8 py-6 pb-28 md:pb-12 max-w-[1440px] w-full mx-auto"
        >
          <div ref={mainContentRef}>{children}</div>
        </main>
      </div>

      {/* =====================================================================
          MOBILE BOTTOM NAVBAR (.tabbar) + "MAIS" DRAWER (100% Responsive)
         ===================================================================== */}
      <nav
        aria-label="Navegação inferior mobile"
        data-testid="mobile-navbar"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[var(--card)]/95 backdrop-blur-md border-t border-[var(--line-2)] px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1 items-center">
          {MOBILE_PRIMARY_ROUTES.map((route) => {
            const item = NAV_ITEMS.find((n) => n.to === route)!;
            const Icon = item.icon;
            const isEmergency = item.to === "/tutor/emergencia";
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMoreOpen(false)}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition-colors ${
                    isActive
                      ? isEmergency
                        ? "bg-[#c92a2a] text-white"
                        : "bg-[var(--accent)] text-white"
                      : isEmergency
                        ? "text-[var(--bad)]"
                        : "text-[var(--ink-3)]"
                  }`
                }
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="truncate max-w-full leading-none">{item.shortLabel}</span>
              </NavLink>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMoreOpen((prev) => !prev)}
            aria-label="Abrir mais opções do menu"
            aria-expanded={mobileMoreOpen}
            className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
              mobileMoreOpen ? "bg-[var(--card-2)] text-[var(--ink)]" : "text-[var(--ink-3)]"
            }`}
          >
            <Menu className="w-5 h-5 shrink-0" />
            <span className="leading-none">Mais</span>
          </button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet (.allpages) */}
      {mobileMoreOpen ? (
        <div
          className="no-print md:hidden fixed inset-0 z-[90] bg-black/50 flex items-end"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMoreOpen(false);
          }}
        >
          <div
            ref={mobileSheetRef}
            className="cm-card w-full rounded-t-3xl rounded-b-none p-5 pb-8 max-h-[82vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <div>
                <h2 className="font-display font-bold text-xl text-[var(--ink)]">Todos os Módulos</h2>
                <p className="text-sm text-[var(--ink-3)]">{tenant?.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Fechar menu"
                className="w-10 h-10 rounded-xl bg-[var(--card-2)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMoreOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 p-3.5 rounded-2xl font-semibold text-sm border transition-colors ${
                        isActive
                          ? "bg-[var(--accent)] text-white border-transparent"
                          : "bg-[var(--card-2)] text-[var(--ink)] border-[var(--line)]"
                      }`
                    }
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="truncate">{item.shortLabel}</span>
                  </NavLink>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 pt-2 border-t border-[var(--line)]">
              <a
                href="./guia.html"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-[var(--card-2)] text-[var(--ink)] font-semibold text-sm"
              >
                <BookOpen className="w-4 h-4" />
                Guia de Uso
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  logout();
                }}
                className="flex-1 flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] font-semibold text-sm cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sair
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
