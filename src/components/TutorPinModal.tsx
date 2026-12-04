import React, { useState } from "react";
import { Lock, Delete, ShieldCheck } from "lucide-react";
import { ModalDialog } from "./ModalDialog";
import { useApp } from "../contexts/AppContext";

interface TutorPinModalProps {
  open: boolean;
  onClose: () => void;
  onUnlocked: () => void;
}

export function TutorPinModal({ open, onClose, onUnlocked }: TutorPinModalProps) {
  const { isDemo, verifyTutorPin } = useApp();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  const handleDigit = (digit: string) => {
    if (pin.length >= 6) return;
    setError("");
    setPin((prev) => prev + digit);
  };

  const handleBackspace = () => {
    setError("");
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (pin.trim().length < 4) {
      setError("Digite pelo menos 4 números.");
      return;
    }
    setChecking(true);
    try {
      const res = await verifyTutorPin(pin);
      if (!res.ok) {
        setError(res.error || "Código incorreto. Tente novamente.");
        setPin("");
        return;
      }
      setPin("");
      setError("");
      onUnlocked();
    } finally {
      setChecking(false);
    }
  };

  const handleClose = () => {
    setPin("");
    setError("");
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={handleClose}
      title="Entrar na Área do Tutor"
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-[var(--card-2)]">
          <Lock className="w-6 h-6 text-[var(--accent)] shrink-0 mt-0.5" />
          <div className="text-sm text-[var(--ink-2)] leading-relaxed">
            <p className="font-semibold text-[var(--ink)]">Área reservada para familiares e cuidadores</p>
            <p className="mt-0.5">
              Digite o código numérico do tutor para acessar cadastros, receitas, relatórios e configurações.
            </p>
            {isDemo ? (
              <p className="mt-1.5 font-mono-num font-bold text-[var(--accent)]">
                Código da demonstração: 1234
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <label htmlFor="tutor-pin-input" className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
            Código do Tutor (4 a 6 números)
          </label>
          <input
            id="tutor-pin-input"
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={pin}
            onChange={(e) => {
              setError("");
              setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
            }}
            placeholder="••••"
            className="cm-input text-center font-mono-num text-2xl tracking-[0.45em] min-h-[58px]"
            autoFocus
          />
        </div>

        {error ? (
          <div role="alert" className="p-3.5 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] font-semibold text-sm">
            {error}
          </div>
        ) : null}

        {/* Large accessible touch numeric keypad */}
        <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Teclado numérico do código do tutor">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="min-h-[56px] rounded-2xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border border-[var(--line)] font-mono-num font-bold text-xl text-[var(--ink)] transition-colors cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setPin("");
              setError("");
            }}
            className="min-h-[56px] rounded-2xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border border-[var(--line)] font-semibold text-sm text-[var(--ink-2)] cursor-pointer"
          >
            Limpar
          </button>
          <button
            type="button"
            onClick={() => handleDigit("0")}
            className="min-h-[56px] rounded-2xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border border-[var(--line)] font-mono-num font-bold text-xl text-[var(--ink)] cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Apagar último número"
            className="min-h-[56px] rounded-2xl bg-[var(--card-2)] hover:bg-[var(--card-3)] border border-[var(--line)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 min-h-[54px] rounded-2xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] font-bold text-base cursor-pointer"
          >
            Voltar
          </button>
          <button
            type="submit"
            disabled={checking || pin.length < 4}
            className="flex-1 min-h-[54px] rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <ShieldCheck className="w-5 h-5" />
            <span>{checking ? "Verificando..." : "Desbloquear"}</span>
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
