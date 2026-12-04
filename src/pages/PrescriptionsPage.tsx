import React, { useMemo, useState } from "react";
import { FileText, Plus, Upload, Trash2, ExternalLink, Search } from "lucide-react";
import { useApp } from "../contexts/AppContext";
import { ModalDialog } from "../components/ModalDialog";

export function PrescriptionsPage() {
  const { overview, selectedElder, addPrescription, deletePrescription, uploadMediaFile } = useApp();

  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [doctorCrm, setDoctorCrm] = useState("");
  const [specialty, setSpecialty] = useState("Cardiologia");
  const [issuedAt, setIssuedAt] = useState(new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState("");
  const [summary, setSummary] = useState("");
  const [notes, setNotes] = useState("");
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileMime, setFileMime] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const items = useMemo(() => {
    const qLower = query.trim().toLowerCase();
    return overview.prescriptions.filter((p) => {
      if (selectedElder && p.elder_id !== selectedElder.id) return false;
      if (!qLower) return true;
      return (
        p.title.toLowerCase().includes(qLower) ||
        p.doctor_name.toLowerCase().includes(qLower) ||
        p.specialty.toLowerCase().includes(qLower) ||
        p.medications_summary.toLowerCase().includes(qLower)
      );
    });
  }, [overview.prescriptions, query, selectedElder]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadMediaFile(file, "prescriptions");
      if (uploaded) {
        setFileUrl(uploaded.url);
        setFilePath(uploaded.path);
        setFileMime(uploaded.mime);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedElder || !title.trim() || !doctorName.trim()) return;
    setSaving(true);
    try {
      const ok = await addPrescription({
        elder_id: selectedElder.id,
        title: title.trim(),
        doctor_name: doctorName.trim(),
        doctor_crm: doctorCrm.trim(),
        specialty: specialty.trim() || "Clínica Geral",
        issued_at: issuedAt,
        valid_until: validUntil || null,
        medications_summary: summary.trim(),
        notes: notes.trim(),
        file_url: fileUrl,
        file_path: filePath,
        file_mime: fileMime,
      });
      if (ok) {
        setModalOpen(false);
        setTitle("");
        setDoctorName("");
        setDoctorCrm("");
        setSummary("");
        setNotes("");
        setFileUrl(null);
        setFilePath(null);
        setFileMime(null);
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
            Receitas Médicas
          </h1>
          <p className="text-base text-[var(--ink-3)] mt-1">
            Guarde fotos e PDFs das receitas sempre organizados para consultas e farmácia.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="min-h-[54px] px-5 py-3 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-bold text-base inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Adicionar Receita</span>
        </button>
      </div>

      {/* Search bar */}
      <div className="relative max-w-md">
        <Search className="w-5 h-5 text-[var(--ink-3)] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por médico, especialidade ou remédio..."
          className="cm-input pl-11"
        />
      </div>

      {items.length === 0 ? (
        <div className="cm-card p-8 text-center space-y-3">
          <FileText className="w-10 h-10 text-[var(--ink-3)] mx-auto" />
          <p className="text-lg font-semibold text-[var(--ink)]">Nenhuma receita encontrada</p>
          <p className="text-base text-[var(--ink-3)]">
            Cadastre receitas com foto ou PDF para ter acesso rápido durante atendimentos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((rx) => (
            <article key={rx.id} className="cm-card p-5 md:p-6 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="text-sm font-semibold text-[var(--accent)] flex flex-wrap items-center gap-x-2">
                  <span>{rx.specialty}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    Emitida em {new Date(`${rx.issued_at}T12:00:00`).toLocaleDateString("pt-BR")}
                  </span>
                </div>
                <h2 className="font-display font-bold text-xl text-[var(--ink)]">{rx.title}</h2>
                <p className="text-base text-[var(--ink-2)] font-medium">
                  {rx.doctor_name} {rx.doctor_crm ? `· ${rx.doctor_crm}` : ""}
                </p>

                {rx.medications_summary ? (
                  <p className="text-base text-[var(--ink)] bg-[var(--card-2)] p-3.5 rounded-xl leading-relaxed">
                    {rx.medications_summary}
                  </p>
                ) : null}

                {rx.notes ? <p className="text-sm text-[var(--ink-3)]">{rx.notes}</p> : null}

                {rx.file_url && rx.file_mime?.startsWith("image/") ? (
                  <img
                    src={rx.file_url}
                    alt={`Anexo da receita ${rx.title}`}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-52 object-cover rounded-xl border border-[var(--line)] mt-2"
                  />
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--line)]">
                <div className="text-sm text-[var(--ink-3)] font-mono-num">
                  {rx.valid_until
                    ? `Validade: ${new Date(`${rx.valid_until}T12:00:00`).toLocaleDateString("pt-BR")}`
                    : "Uso contínuo / sem validade fixa"}
                </div>

                <div className="flex items-center gap-2">
                  {rx.file_url ? (
                    <a
                      href={rx.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-10 px-4 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] font-semibold text-sm inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Ver Anexo</span>
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => deletePrescription(rx.id)}
                    aria-label={`Excluir receita ${rx.title}`}
                    className="w-10 h-10 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Arquivar Receita Médica"
        subtitle="Anexe foto ou PDF diretamente no cofre seguro do Supabase Storage."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="rx-title" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Título da receita
            </label>
            <input
              id="rx-title"
              className="cm-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Receita Cardiologia — Uso Contínuo"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rx-doc" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Nome do médico
              </label>
              <input
                id="rx-doc"
                className="cm-input"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                placeholder="Ex.: Dr. Roberto Vasconcelos"
                required
              />
            </div>
            <div>
              <label htmlFor="rx-crm" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                CRM / Registro
              </label>
              <input
                id="rx-crm"
                className="cm-input"
                value={doctorCrm}
                onChange={(e) => setDoctorCrm(e.target.value)}
                placeholder="Ex.: CRM-SP 112.489"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="rx-spec" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Especialidade
              </label>
              <input
                id="rx-spec"
                className="cm-input"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="rx-issued" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Data de emissão
              </label>
              <input
                id="rx-issued"
                type="date"
                className="cm-input"
                value={issuedAt}
                onChange={(e) => setIssuedAt(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="rx-valid" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
                Validade (opcional)
              </label>
              <input
                id="rx-valid"
                type="date"
                className="cm-input"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="rx-summary" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Medicamentos e posologia prescritos
            </label>
            <textarea
              id="rx-summary"
              rows={3}
              className="cm-input"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Liste os remédios e orientações principais desta receita..."
            />
          </div>

          <div>
            <label htmlFor="rx-notes" className="block text-sm font-semibold text-[var(--ink-2)] mb-1">
              Observações adicionais
            </label>
            <input
              id="rx-notes"
              className="cm-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Retorno em 90 dias com exame"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-[var(--ink-2)] mb-1.5">
              Foto ou PDF da Receita (Bucket Supabase cm-media · máx. 10 MB)
            </label>
            <label className="flex items-center justify-center gap-2 min-h-[54px] px-4 rounded-xl border border-dashed border-[var(--line-2)] bg-[var(--card-2)] hover:bg-[var(--card-3)] text-sm font-semibold text-[var(--ink)] cursor-pointer">
              <Upload className="w-5 h-5 text-[var(--accent)]" />
              <span>
                {uploading
                  ? "Enviando arquivo..."
                  : fileUrl
                    ? "Arquivo anexado com sucesso (clique para trocar)"
                    : "Selecionar foto ou PDF da receita"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                onChange={handleFileChange}
              />
            </label>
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
              disabled={saving || uploading}
              className="min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? "Salvando..." : "Salvar Receita"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
