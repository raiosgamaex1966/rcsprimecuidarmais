import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarClock,
  Plus,
  MapPin,
  CheckCircle2,
  ClipboardList,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { ModalDialog } from "../components/ModalDialog";

export function AppointmentsPage() {
  const navigate = useNavigate();
  const { overview, selectedElder, addAppointment, updateAppointmentStatus, deleteAppointment } =
    useApp();

  const [filter, setFilter] = useState<"scheduled" | "completed" | "all">("scheduled");
  const [modalOpen, setModalOpen] = useState(false);

  const [specialty, setSpecialty] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [address, setAddress] = useState("");
  const [dateTime, setDateTime] = useState("");
  const [companion, setCompanion] = useState("");
  const [prepNotes, setPrepNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const items = useMemo(() => {
    return overview.appointments.filter((a) => {
      if (selectedElder && a.elder_id !== selectedElder.id) return false;
      if (filter === "all") return true;
      return a.status === filter;
    });
  }, [filter, overview.appointments, selectedElder]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedElder || !specialty.trim() || !doctorName.trim() || !dateTime) return;
    setSaving(true);
    try {
      const ok = await addAppointment({
        elder_id: selectedElder.id,
        specialty: specialty.trim(),
        doctor_name: doctorName.trim(),
        clinic_name: clinicName.trim(),
        address: address.trim(),
        appointment_at: new Date(dateTime).toISOString(),
        preparation_notes: prepNotes.trim(),
        post_visit_notes: "",
        companion_name: companion.trim(),
      });
      if (ok) {
        setModalOpen(false);
        setSpecialty("");
        setDoctorName("");
        setClinicName("");
        setAddress("");
        setDateTime("");
        setCompanion("");
        setPrepNotes("");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-3xl md:text-4xl text-[var(--ink)]">
            Consultas Médicas
          </h1>
          <p className="text-base text-[var(--ink-3)] mt-1">
            Organize datas, acompanhantes, preparo e leve o relatório clínico para o médico.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="min-h-[54px] px-5 py-3 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Agendar Consulta</span>
        </button>
      </div>

      {/* Filter segmented control */}
      <div className="inline-flex p-1.5 rounded-2xl bg-[var(--card)] border border-[var(--line)] gap-1">
        {(
          [
            { id: "scheduled", label: "Próximas" },
            { id: "completed", label: "Realizadas" },
            { id: "all", label: "Todas" },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id)}
            className={`min-h-[44px] px-4 rounded-xl font-semibold text-base transition-colors cursor-pointer ${
              filter === opt.id
                ? "bg-[var(--accent)] text-white"
                : "text-[var(--ink-2)] hover:text-[var(--ink)]"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="cm-card p-8 text-center space-y-3">
          <CalendarClock className="w-10 h-10 text-[var(--ink-3)] mx-auto" />
          <p className="text-lg font-semibold text-[var(--ink)]">
            Nenhuma consulta nesta visualização
          </p>
          <p className="text-base text-[var(--ink-3)]">
            Agende a próxima consulta para manter família e cuidadores alinhados.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((appt) => {
            const dt = new Date(appt.appointment_at);
            return (
              <article
                key={appt.id}
                className="cm-card p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="px-4 py-3 rounded-2xl bg-[var(--card-2)] text-center shrink-0 min-w-[92px]">
                    <div className="font-display font-bold text-2xl text-[var(--ink)] leading-none font-mono-num">
                      {dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
                    </div>
                    <div className="text-sm font-mono-num font-bold text-[var(--accent)] mt-1">
                      {dt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="text-sm font-semibold text-[var(--ink-3)]">
                      {appt.status === "scheduled"
                        ? "Consulta agendada"
                        : appt.status === "completed"
                          ? "Consulta realizada"
                          : "Cancelada"}
                    </div>
                    <h2 className="font-display font-bold text-xl md:text-2xl text-[var(--ink)]">
                      {appt.specialty} · {appt.doctor_name}
                    </h2>
                    {appt.clinic_name || appt.address ? (
                      <p className="text-base text-[var(--ink-2)] flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-[var(--ink-3)] shrink-0" />
                        <span>
                          {appt.clinic_name}
                          {appt.address ? ` — ${appt.address}` : ""}
                        </span>
                      </p>
                    ) : null}
                    {appt.companion_name ? (
                      <p className="text-sm text-[var(--ink-2)] flex items-center gap-1.5 font-medium">
                        <UserCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <span>Acompanhante: {appt.companion_name}</span>
                      </p>
                    ) : null}
                    {appt.preparation_notes ? (
                      <p className="text-sm text-[var(--ink-2)] bg-[var(--card-2)] p-3 rounded-xl mt-2">
                        <strong>Preparo:</strong> {appt.preparation_notes}
                      </p>
                    ) : null}
                    {appt.post_visit_notes ? (
                      <p className="text-sm text-[var(--good)] bg-[var(--good-soft)] p-3 rounded-xl mt-2">
                        <strong>Resumo pós-consulta:</strong> {appt.post_visit_notes}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {appt.status === "scheduled" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => navigate("/tutor/relatorios")}
                        className="min-h-[48px] px-4 rounded-xl bg-[var(--card-2)] hover:bg-[var(--card-3)] text-[var(--ink)] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                      >
                        <ClipboardList className="w-4 h-4 text-[var(--accent)]" />
                        <span>Levar Relatório</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAppointmentStatus(appt.id, "completed")}
                        className="min-h-[48px] px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Concluir</span>
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => deleteAppointment(appt.id)}
                    aria-label={`Excluir consulta de ${appt.specialty}`}
                    className="w-11 h-11 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Agendar Nova Consulta"
        subtitle="Mantenha todos os cuidadores informados sobre data, local e preparo."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ap-spec" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Especialidade
              </label>
              <input
                id="ap-spec"
                className="cm-input"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="Ex.: Cardiologia"
                required
              />
            </div>
            <div>
              <label htmlFor="ap-doc" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Médico(a)
              </label>
              <input
                id="ap-doc"
                className="cm-input"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                placeholder="Ex.: Dr. Roberto Vasconcelos"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ap-dt" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Data e horário
              </label>
              <input
                id="ap-dt"
                type="datetime-local"
                className="cm-input"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="ap-comp" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Acompanhante responsável
              </label>
              <input
                id="ap-comp"
                className="cm-input"
                value={companion}
                onChange={(e) => setCompanion(e.target.value)}
                placeholder="Ex.: Ana Paula (Filha)"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ap-clinic" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Clínica ou Hospital
              </label>
              <input
                id="ap-clinic"
                className="cm-input"
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                placeholder="Ex.: Hospital São Lucas"
              />
            </div>
            <div>
              <label htmlFor="ap-addr" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Endereço
              </label>
              <input
                id="ap-addr"
                className="cm-input"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Rua, número e sala"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ap-prep" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Preparo e documentos para levar
            </label>
            <textarea
              id="ap-prep"
              rows={2}
              className="cm-input"
              value={prepNotes}
              onChange={(e) => setPrepNotes(e.target.value)}
              placeholder="Ex.: Jejum de 8h, levar exames de sangue e relatório de remédios"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[48px] px-5 rounded-xl bg-[var(--card-2)] font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Confirmar Consulta"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
