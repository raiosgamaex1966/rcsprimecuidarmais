import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import gsap from "gsap";
import {
  HeartHandshake,
  ShieldCheck,
  Volume2,
  Sun,
  Moon,
  ArrowRight,
  UserCheck,
  LayoutDashboard,
} from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { useTheme } from "../contexts/ThemeContext";
import { MOTION_DURATION, MOTION_EASE, q } from "../motion/motion.config";

export function LoginPage() {
  const navigate = useNavigate();
  const { loginWithEmail, registerWorkspace, enterDemoMode } = useApp();
  const { theme, toggleTheme, setPortalMode } = useTheme();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [elderName, setElderName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const formCardRef = useRef<HTMLDivElement | null>(null);
  const themeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        el.querySelectorAll(".login-reveal"),
        { y: 20, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: q(MOTION_DURATION.cardEnter),
          stagger: q(0.08),
          ease: MOTION_EASE.archOut,
          clearProps: "transform,opacity",
        },
      );
    }, el);
    return () => ctx.revert();
  }, []);

  const shakeCard = () => {
    if (!formCardRef.current) return;
    gsap.fromTo(
      formCardRef.current,
      { x: 0 },
      {
        keyframes: [{ x: -8 }, { x: 7 }, { x: -5 }, { x: 3 }, { x: 0 }],
        duration: q(MOTION_DURATION.errorShake),
        ease: "power2.out",
      },
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!email.trim() || !password.trim()) {
      setErrorMsg("Por favor, preencha seu e-mail e sua senha.");
      shakeCard();
      return;
    }

    if (mode === "register") {
      if (fullName.trim().length < 2 || workspaceName.trim().length < 2) {
        setErrorMsg("Informe seu nome e o nome da família ou espaço de cuidado.");
        shakeCard();
        return;
      }
      if (password.length < 6) {
        setErrorMsg("Escolha uma senha com pelo menos 6 caracteres.");
        shakeCard();
        return;
      }
    }

    setSubmitting(true);
    try {
      const res =
        mode === "login"
          ? await loginWithEmail(email, password)
          : await registerWorkspace({
              email,
              password,
              fullName,
              workspaceName,
              elderName,
              phone,
            });

      if (!res.ok) {
        setErrorMsg(res.error || "Não foi possível entrar agora. Tente novamente.");
        shakeCard();
        return;
      }
      setPortalMode("tutor");
      navigate("/tutor/dashboard", { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnterDemo = (portal: "elder" | "tutor") => {
    enterDemoMode(portal);
    navigate(portal === "elder" ? "/idoso" : "/tutor/dashboard", { replace: true });
  };

  return (
    <div
      ref={containerRef}
      className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col justify-between p-4 sm:p-8"
    >
      {/* Clean top bar */}
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4 py-2">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center font-display font-extrabold text-xl">
            C+
          </div>
          <span className="font-display font-bold text-2xl tracking-tight text-[var(--ink)]">
            RCS Prime Cuidar +
          </span>
        </div>

        <button
          ref={themeBtnRef}
          type="button"
          onClick={() => toggleTheme(themeBtnRef.current)}
          aria-label={theme === "light" ? "Mudar para modo escuro" : "Mudar para modo claro"}
          className="h-11 px-4 rounded-xl bg-[var(--card)] hover:bg-[var(--card-2)] border border-[var(--line)] flex items-center gap-2 font-semibold text-sm text-[var(--ink)] cursor-pointer transition-colors"
        >
          {theme === "light" ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          <span>{theme === "light" ? "Modo Escuro" : "Modo Claro"}</span>
        </button>
      </header>

      {/* Main Two-Column Friendly Editorial Layout */}
      <main className="max-w-6xl w-full mx-auto my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: Clear Explanation of the Two Dedicated Portals (Idoso vs Tutor) */}
        <section className="lg:col-span-6 space-y-6">
          <div className="login-reveal space-y-4">
            <h1 className="font-display font-bold text-4xl sm:text-5xl leading-[1.12] tracking-tight text-[var(--ink)]">
              Duas telas pensadas com carinho: uma para o idoso, outra para o tutor.
            </h1>
            <p className="text-lg sm:text-xl text-[var(--ink-2)] leading-relaxed max-w-xl">
              Quem recebe o cuidado usa uma tela simples, visual, com letras gigantes e leitura em voz alta. Quem cuida acompanha tudo de longe com precisão.
            </p>
          </div>

          <div className="login-reveal grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="cm-tile-1 p-5 space-y-2">
              <Volume2 className="w-7 h-7 text-[var(--accent)]" />
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                Tela Fácil do Idoso
              </h2>
              <p className="text-sm text-[var(--ink-2)] leading-relaxed">
                Botões gigantes, letras ajustáveis, alto contraste, leitura em voz alta e ajuda em 1 toque (Família, SAMU 192 e Bombeiros 193).
              </p>
            </div>

            <div className="cm-tile-2 p-5 space-y-2">
              <UserCheck className="w-7 h-7 text-[var(--info)]" />
              <h2 className="font-display font-bold text-xl text-[var(--ink)]">
                Painel do Tutor e Cuidador
              </h2>
              <p className="text-sm text-[var(--ink-2)] leading-relaxed">
                Acompanhe remédios, receitas, consultas, consumo de água, relatórios para levar ao médico e avisos no WhatsApp — protegido por código PIN.
              </p>
            </div>

            <div className="cm-tile-4 p-5 space-y-1.5">
              <HeartHandshake className="w-6 h-6 text-[var(--bad)]" />
              <h2 className="font-display font-bold text-lg text-[var(--ink)]">
                Emergência imediata
              </h2>
              <p className="text-sm text-[var(--ink-2)] leading-relaxed">
                Ligação direta e cartão clínico na tela para socorristas e familiares.
              </p>
            </div>

            <div className="cm-tile-3 p-5 space-y-1.5">
              <ShieldCheck className="w-6 h-6 text-[var(--warn)]" />
              <h2 className="font-display font-bold text-lg text-[var(--ink)]">
                Inclusivo para todos
              </h2>
              <p className="text-sm text-[var(--ink-2)] leading-relaxed">
                Projetado para baixa visão, dificuldade motora e uso diário sem termos técnicos.
              </p>
            </div>
          </div>
        </section>

        {/* Right: Login / Registration + Two Crystal-Clear Demo Entry Buttons */}
        <section className="lg:col-span-6">
          <div ref={formCardRef} className="login-reveal cm-card p-6 sm:p-8 space-y-6">
            {/* Quick Try Demo Section at the top or bottom — keep auth clean + two clear portals */}
            <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[var(--card-2)]">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg("");
                }}
                className={`min-h-[48px] rounded-xl font-semibold text-base transition-colors cursor-pointer ${
                  mode === "login"
                    ? "bg-[var(--card)] text-[var(--ink)] shadow-sm"
                    : "text-[var(--ink-3)] hover:text-[var(--ink)]"
                }`}
              >
                Já tenho conta
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMsg("");
                }}
                className={`min-h-[48px] rounded-xl font-semibold text-base transition-colors cursor-pointer ${
                  mode === "register"
                    ? "bg-[var(--card)] text-[var(--ink)] shadow-sm"
                    : "text-[var(--ink-3)] hover:text-[var(--ink)]"
                }`}
              >
                Criar conta familiar
              </button>
            </div>

            <div>
              <h2 className="font-display font-bold text-2xl text-[var(--ink)]">
                {mode === "login" ? "Que bom ver você por aqui" : "Comece a cuidar hoje mesmo"}
              </h2>
              <p className="text-base text-[var(--ink-3)] mt-1">
                {mode === "login"
                  ? "Entre com seu e-mail e senha para acompanhar a rotina."
                  : "Crie o espaço da sua família para organizar remédios, receitas e consultas."}
              </p>
            </div>

            {errorMsg ? (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-[var(--bad-soft)] text-[var(--bad)] font-semibold text-sm leading-relaxed"
              >
                {errorMsg}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "register" ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="reg-name" className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
                        Seu nome completo
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="cm-input"
                        placeholder="Ex.: Ana Paula Oliveira"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-ws" className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
                        Nome da família
                      </label>
                      <input
                        id="reg-ws"
                        type="text"
                        value={workspaceName}
                        onChange={(e) => setWorkspaceName(e.target.value)}
                        className="cm-input"
                        placeholder="Ex.: Família Oliveira"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="reg-elder" className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
                        Nome do idoso acompanhado
                      </label>
                      <input
                        id="reg-elder"
                        type="text"
                        value={elderName}
                        onChange={(e) => setElderName(e.target.value)}
                        className="cm-input"
                        placeholder="Ex.: Dona Maria Helena"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-phone" className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
                        Telefone / WhatsApp
                      </label>
                      <input
                        id="reg-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="cm-input"
                        placeholder="(11) 99999-1234"
                      />
                    </div>
                  </div>
                </>
              ) : null}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
                  Seu e-mail
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="cm-input"
                  placeholder="voce@exemplo.com"
                  required
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
                  Sua senha
                </label>
                <input
                  id="auth-password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="cm-input"
                  placeholder="Digite sua senha"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[56px] rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-lg flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <span>
                  {submitting
                    ? "Carregando..."
                    : mode === "login"
                      ? "Entrar no RCS Prime Cuidar +"
                      : "Criar Espaço e Começar"}
                </span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </form>

            <div className="relative flex items-center py-1">
              <div className="flex-1 border-t border-[var(--line)]" />
              <span className="px-3 text-sm text-[var(--ink-3)] font-medium">ou experimente agora</span>
              <div className="flex-1 border-t border-[var(--line)]" />
            </div>

            {/* Dual Demo Portal Entry Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleEnterDemo("elder")}
                className="min-h-[64px] px-4 py-3 rounded-2xl bg-[var(--tile-1)] hover:brightness-95 border-2 border-[var(--accent)] text-[var(--ink)] font-display font-bold text-base flex items-center justify-center gap-2.5 transition-all cursor-pointer"
              >
                <HeartHandshake className="w-5 h-5 text-[var(--accent)] shrink-0" />
                <span>Tela do Idoso (Fácil)</span>
              </button>

              <button
                type="button"
                onClick={() => handleEnterDemo("tutor")}
                className="min-h-[64px] px-4 py-3 rounded-2xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border-2 border-[var(--line-2)] text-[var(--ink)] font-display font-bold text-base flex items-center justify-center gap-2.5 transition-all cursor-pointer"
              >
                <LayoutDashboard className="w-5 h-5 text-[var(--ink-2)] shrink-0" />
                <span>Painel do Tutor</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="max-w-6xl w-full mx-auto text-center text-sm text-[var(--ink-3)] py-2">
        RCS Prime Cuidar + · Acessibilidade para o idoso e tranquilidade para a família.
      </footer>
    </div>
  );
}
