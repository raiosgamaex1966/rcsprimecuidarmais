// Edge Function: cm-care
// Authoritative server-side CRUD for elders, caregivers, medications, medication logs,
// prescriptions, appointments, water intake, wellness logs, and emergency alerts.
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { requireTenantAuth } from "../_shared/auth.ts";
import { sanitizePhoneNumber } from "../_shared/phone.ts";
import { dispatchEvolutionText, renderTemplate } from "../_shared/evolution.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  const auth = await requireTenantAuth(req);
  if (!auth) {
    return jsonResponse(req, { data: null, error: "Autenticação obrigatória." }, 401);
  }

  const url = new URL(req.url);
  const resource = url.searchParams.get("resource") ?? "overview";
  const id = url.searchParams.get("id");
  const elderIdParam = url.searchParams.get("elder_id");

  try {
    // -------------------------------------------------------------------------
    // OVERVIEW: Aggregated payload for dashboard & clinical reports
    // -------------------------------------------------------------------------
    if (resource === "overview" && req.method === "GET") {
      const [
        eldersRes,
        caregiversRes,
        medsRes,
        medLogsRes,
        prescriptionsRes,
        appointmentsRes,
        waterRes,
        wellnessRes,
        emergencyRes,
      ] = await Promise.all([
        auth.admin.from("cm_elders").select("*").eq("tenant_id", auth.tenantId).order("created_at", { ascending: true }),
        auth.admin.from("cm_caregivers").select("*").eq("tenant_id", auth.tenantId).order("is_emergency_primary", { ascending: false }),
        auth.admin.from("cm_medications").select("*").eq("tenant_id", auth.tenantId).order("created_at", { ascending: false }),
        auth.admin.from("cm_medication_logs").select("*").eq("tenant_id", auth.tenantId).order("taken_at", { ascending: false }).limit(250),
        auth.admin.from("cm_prescriptions").select("*").eq("tenant_id", auth.tenantId).order("issued_at", { ascending: false }),
        auth.admin.from("cm_appointments").select("*").eq("tenant_id", auth.tenantId).order("appointment_at", { ascending: true }),
        auth.admin.from("cm_water_logs").select("*").eq("tenant_id", auth.tenantId).order("logged_at", { ascending: false }).limit(200),
        auth.admin.from("cm_wellness_logs").select("*").eq("tenant_id", auth.tenantId).order("logged_at", { ascending: false }).limit(120),
        auth.admin.from("cm_emergency_alerts").select("*").eq("tenant_id", auth.tenantId).order("created_at", { ascending: false }).limit(60),
      ]);

      return jsonResponse(req, {
        data: {
          elders: eldersRes.data ?? [],
          caregivers: caregiversRes.data ?? [],
          medications: medsRes.data ?? [],
          medication_logs: medLogsRes.data ?? [],
          prescriptions: prescriptionsRes.data ?? [],
          appointments: appointmentsRes.data ?? [],
          water_logs: waterRes.data ?? [],
          wellness_logs: wellnessRes.data ?? [],
          emergency_alerts: emergencyRes.data ?? [],
        },
        error: null,
      });
    }

    // -------------------------------------------------------------------------
    // ELDERS
    // -------------------------------------------------------------------------
    if (resource === "elders") {
      if (req.method === "GET") {
        const { data } = await auth.admin.from("cm_elders").select("*").eq("tenant_id", auth.tenantId).order("created_at");
        return jsonResponse(req, { data: data ?? [], error: null });
      }
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const fullName = String(body.full_name ?? "").trim().slice(0, 100);
        if (fullName.length < 2) {
          return jsonResponse(req, { data: null, error: "Informe o nome completo do idoso." }, 400);
        }
        const goal = Math.min(5000, Math.max(500, Math.round(Number(body.daily_water_goal_ml) || 2000)));
        const textScale =
          body.accessibility_text_scale === "normal" ||
          body.accessibility_text_scale === "large" ||
          body.accessibility_text_scale === "xlarge"
            ? body.accessibility_text_scale
            : "large";
        const cupMl = Math.min(600, Math.max(100, Math.round(Number(body.accessibility_cup_ml) || 250)));
        const { data, error } = await auth.admin
          .from("cm_elders")
          .insert({
            tenant_id: auth.tenantId,
            full_name: fullName,
            birth_date: body.birth_date || null,
            blood_type: String(body.blood_type ?? "").slice(0, 12),
            allergies: String(body.allergies ?? "").slice(0, 400),
            chronic_conditions: String(body.chronic_conditions ?? "").slice(0, 400),
            health_plan: String(body.health_plan ?? "").slice(0, 120),
            emergency_instructions: String(body.emergency_instructions ?? "").slice(0, 500),
            daily_water_goal_ml: goal,
            avatar_url: body.avatar_url || null,
            avatar_path: body.avatar_path || null,
            accessibility_text_scale: textScale,
            accessibility_high_contrast: Boolean(body.accessibility_high_contrast),
            accessibility_voice_enabled: body.accessibility_voice_enabled !== false,
            accessibility_reduced_motion: Boolean(body.accessibility_reduced_motion),
            accessibility_cup_ml: cupMl,
          })
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao cadastrar perfil do idoso." }, 500);
        return jsonResponse(req, { data, error: null }, 201);
      }
      if (req.method === "PATCH" && id) {
        const body = await req.json().catch(() => ({}));
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        const fields = ["full_name", "birth_date", "blood_type", "allergies", "chronic_conditions", "health_plan", "emergency_instructions", "avatar_url", "avatar_path"];
        for (const f of fields) {
          if (body[f] !== undefined) updates[f] = body[f];
        }
        if (body.daily_water_goal_ml !== undefined) {
          updates.daily_water_goal_ml = Math.min(5000, Math.max(500, Math.round(Number(body.daily_water_goal_ml) || 2000)));
        }
        if (
          body.accessibility_text_scale === "normal" ||
          body.accessibility_text_scale === "large" ||
          body.accessibility_text_scale === "xlarge"
        ) {
          updates.accessibility_text_scale = body.accessibility_text_scale;
        }
        if (typeof body.accessibility_high_contrast === "boolean") {
          updates.accessibility_high_contrast = body.accessibility_high_contrast;
        }
        if (typeof body.accessibility_voice_enabled === "boolean") {
          updates.accessibility_voice_enabled = body.accessibility_voice_enabled;
        }
        if (typeof body.accessibility_reduced_motion === "boolean") {
          updates.accessibility_reduced_motion = body.accessibility_reduced_motion;
        }
        if (body.accessibility_cup_ml !== undefined) {
          updates.accessibility_cup_ml = Math.min(600, Math.max(100, Math.round(Number(body.accessibility_cup_ml) || 250)));
        }
        const { data, error } = await auth.admin
          .from("cm_elders")
          .update(updates)
          .eq("id", id)
          .eq("tenant_id", auth.tenantId)
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao atualizar perfil." }, 500);
        return jsonResponse(req, { data, error: null });
      }
    }

    // -------------------------------------------------------------------------
    // CAREGIVERS
    // -------------------------------------------------------------------------
    if (resource === "caregivers") {
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const fullName = String(body.full_name ?? "").trim().slice(0, 100);
        const phoneCheck = sanitizePhoneNumber(String(body.phone_raw ?? ""));
        if (fullName.length < 2) return jsonResponse(req, { data: null, error: "Informe o nome do cuidador." }, 400);
        if (!phoneCheck.valid || !phoneCheck.sanitized) {
          return jsonResponse(req, { data: null, error: phoneCheck.error || "Telefone brasileiro inválido." }, 400);
        }
        const { data, error } = await auth.admin
          .from("cm_caregivers")
          .insert({
            tenant_id: auth.tenantId,
            elder_id: body.elder_id || null,
            full_name: fullName,
            relationship: String(body.relationship ?? "Familiar").slice(0, 60),
            caregiver_type: body.caregiver_type === "private" ? "private" : "family",
            phone_raw: String(body.phone_raw).trim(),
            phone_sanitized: phoneCheck.sanitized,
            email: String(body.email ?? "").trim().slice(0, 120),
            is_emergency_primary: Boolean(body.is_emergency_primary),
            receive_med_alerts: body.receive_med_alerts !== false,
            notes: String(body.notes ?? "").slice(0, 300),
          })
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao cadastrar cuidador." }, 500);
        return jsonResponse(req, { data, error: null }, 201);
      }
      if (req.method === "DELETE" && id) {
        await auth.admin.from("cm_caregivers").delete().eq("id", id).eq("tenant_id", auth.tenantId);
        return jsonResponse(req, { data: { deleted: true }, error: null });
      }
    }

    // -------------------------------------------------------------------------
    // MEDICATIONS
    // -------------------------------------------------------------------------
    if (resource === "medications") {
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const name = String(body.name ?? "").trim().slice(0, 100);
        const dosage = String(body.dosage ?? "").trim().slice(0, 60);
        const times = Array.isArray(body.schedule_times)
          ? body.schedule_times.map((t: unknown) => String(t).trim()).filter((t: string) => /^\d{2}:\d{2}$/.test(t))
          : ["08:00"];
        if (!name || !dosage || !body.elder_id) {
          return jsonResponse(req, { data: null, error: "Preencha nome, dosagem e selecione o idoso." }, 400);
        }
        const { data, error } = await auth.admin
          .from("cm_medications")
          .insert({
            tenant_id: auth.tenantId,
            elder_id: body.elder_id,
            name,
            dosage,
            form: String(body.form ?? "comprimido"),
            schedule_times: times.length > 0 ? times : ["08:00"],
            frequency_label: String(body.frequency_label ?? "Diário").slice(0, 60),
            instructions: String(body.instructions ?? "").slice(0, 300),
            stock_quantity: Math.max(0, Math.round(Number(body.stock_quantity) || 30)),
            stock_alert_threshold: Math.max(0, Math.round(Number(body.stock_alert_threshold) || 7)),
            prescriber_name: String(body.prescriber_name ?? "").slice(0, 100),
            photo_url: body.photo_url || null,
            photo_path: body.photo_path || null,
            is_active: true,
          })
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao salvar medicamento." }, 500);
        return jsonResponse(req, { data, error: null }, 201);
      }
      if (req.method === "PATCH" && id) {
        const body = await req.json().catch(() => ({}));
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const f of ["name", "dosage", "form", "schedule_times", "frequency_label", "instructions", "stock_quantity", "stock_alert_threshold", "prescriber_name", "photo_url", "photo_path", "is_active"]) {
          if (body[f] !== undefined) updates[f] = body[f];
        }
        const { data, error } = await auth.admin
          .from("cm_medications")
          .update(updates)
          .eq("id", id)
          .eq("tenant_id", auth.tenantId)
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao atualizar medicamento." }, 500);
        return jsonResponse(req, { data, error: null });
      }
      if (req.method === "DELETE" && id) {
        await auth.admin.from("cm_medications").delete().eq("id", id).eq("tenant_id", auth.tenantId);
        return jsonResponse(req, { data: { deleted: true }, error: null });
      }
    }

    // -------------------------------------------------------------------------
    // MEDICATION LOGS (Check-in remoto + Notificação automática via Evolution API)
    // -------------------------------------------------------------------------
    if (resource === "medication-logs" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const medicationId = String(body.medication_id ?? "");
      const scheduledTime = String(body.scheduled_time ?? "08:00");
      const scheduledDate = String(body.scheduled_date ?? new Date().toISOString().slice(0, 10));
      const status = ["taken", "skipped", "late"].includes(body.status) ? body.status : "taken";

      const { data: med } = await auth.admin
        .from("cm_medications")
        .select("id, elder_id, name, dosage, stock_quantity")
        .eq("id", medicationId)
        .eq("tenant_id", auth.tenantId)
        .single();

      if (!med) {
        return jsonResponse(req, { data: null, error: "Medicamento não encontrado neste workspace." }, 404);
      }

      const { data: logRow, error } = await auth.admin
        .from("cm_medication_logs")
        .upsert(
          {
            tenant_id: auth.tenantId,
            elder_id: med.elder_id,
            medication_id: med.id,
            scheduled_date: scheduledDate,
            scheduled_time: scheduledTime,
            status,
            taken_at: new Date().toISOString(),
            recorded_by_name: String(body.recorded_by_name ?? auth.memberName).slice(0, 80),
            recorded_by_role: auth.role,
            notes: String(body.notes ?? "").slice(0, 300),
          },
          { onConflict: "tenant_id,medication_id,scheduled_date,scheduled_time" },
        )
        .select("*")
        .single();

      if (error) return jsonResponse(req, { data: null, error: "Erro ao registrar confirmação de dose." }, 500);

      // Decrement stock on taken
      if (status === "taken" && med.stock_quantity > 0) {
        await auth.admin
          .from("cm_medications")
          .update({ stock_quantity: med.stock_quantity - 1 })
          .eq("id", med.id)
          .eq("tenant_id", auth.tenantId);
      }

      // Automatic WhatsApp notification to caregivers (best-effort)
      if (body.notify_caregivers !== false) {
        const [{ data: evoCfg }, { data: elder }, { data: caregivers }] = await Promise.all([
          auth.admin.from("cm_evolution_config").select("*").eq("tenant_id", auth.tenantId).maybeSingle(),
          auth.admin.from("cm_elders").select("full_name").eq("id", med.elder_id).maybeSingle(),
          auth.admin.from("cm_caregivers").select("*").eq("tenant_id", auth.tenantId).eq("receive_med_alerts", true),
        ]);

        const shouldSend =
          (status === "taken" && evoCfg?.auto_on_med_taken) ||
          (status === "skipped" && evoCfg?.auto_on_med_missed);

        if (shouldSend && evoCfg?.base_url && evoCfg?.api_key && evoCfg?.selected_instance && caregivers?.length) {
          const tpl = status === "taken" ? evoCfg.tpl_med_taken : evoCfg.tpl_med_missed;
          const nowTime = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
          for (const cg of caregivers.slice(0, 3)) {
            const text = renderTemplate(tpl, {
              cuidador: cg.full_name,
              idoso: elder?.full_name ?? "Paciente",
              medicamento: med.name,
              dosagem: med.dosage,
              horario: status === "taken" ? nowTime : scheduledTime,
            });
            await dispatchEvolutionText({
              admin: auth.admin,
              tenantId: auth.tenantId,
              phoneRaw: cg.phone_sanitized,
              message: text,
              eventType: status === "taken" ? "med_taken" : "med_missed",
              elderId: med.elder_id,
              caregiverId: cg.id,
              maxRetries: 2,
            });
          }
        }
      }

      return jsonResponse(req, { data: logRow, error: null }, 201);
    }

    // -------------------------------------------------------------------------
    // PRESCRIPTIONS
    // -------------------------------------------------------------------------
    if (resource === "prescriptions") {
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const title = String(body.title ?? "").trim().slice(0, 120);
        const doctorName = String(body.doctor_name ?? "").trim().slice(0, 100);
        if (!title || !doctorName || !body.elder_id) {
          return jsonResponse(req, { data: null, error: "Informe título, médico e paciente da receita." }, 400);
        }
        const { data, error } = await auth.admin
          .from("cm_prescriptions")
          .insert({
            tenant_id: auth.tenantId,
            elder_id: body.elder_id,
            title,
            doctor_name: doctorName,
            doctor_crm: String(body.doctor_crm ?? "").slice(0, 40),
            specialty: String(body.specialty ?? "Clínica Geral").slice(0, 80),
            issued_at: body.issued_at || new Date().toISOString().slice(0, 10),
            valid_until: body.valid_until || null,
            medications_summary: String(body.medications_summary ?? "").slice(0, 500),
            notes: String(body.notes ?? "").slice(0, 500),
            file_url: body.file_url || null,
            file_path: body.file_path || null,
            file_mime: body.file_mime || null,
          })
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao salvar receita." }, 500);
        return jsonResponse(req, { data, error: null }, 201);
      }
      if (req.method === "DELETE" && id) {
        await auth.admin.from("cm_prescriptions").delete().eq("id", id).eq("tenant_id", auth.tenantId);
        return jsonResponse(req, { data: { deleted: true }, error: null });
      }
    }

    // -------------------------------------------------------------------------
    // APPOINTMENTS
    // -------------------------------------------------------------------------
    if (resource === "appointments") {
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const specialty = String(body.specialty ?? "").trim().slice(0, 80);
        const doctorName = String(body.doctor_name ?? "").trim().slice(0, 100);
        if (!specialty || !doctorName || !body.appointment_at || !body.elder_id) {
          return jsonResponse(req, { data: null, error: "Informe especialidade, médico, data/hora e paciente." }, 400);
        }
        const { data, error } = await auth.admin
          .from("cm_appointments")
          .insert({
            tenant_id: auth.tenantId,
            elder_id: body.elder_id,
            specialty,
            doctor_name: doctorName,
            clinic_name: String(body.clinic_name ?? "").slice(0, 120),
            address: String(body.address ?? "").slice(0, 200),
            appointment_at: body.appointment_at,
            status: "scheduled",
            preparation_notes: String(body.preparation_notes ?? "").slice(0, 400),
            post_visit_notes: String(body.post_visit_notes ?? "").slice(0, 500),
            companion_name: String(body.companion_name ?? "").slice(0, 100),
          })
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao agendar consulta." }, 500);
        return jsonResponse(req, { data, error: null }, 201);
      }
      if (req.method === "PATCH" && id) {
        const body = await req.json().catch(() => ({}));
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (["scheduled", "completed", "cancelled"].includes(body.status)) updates.status = body.status;
        if (typeof body.post_visit_notes === "string") updates.post_visit_notes = body.post_visit_notes.slice(0, 500);
        if (typeof body.preparation_notes === "string") updates.preparation_notes = body.preparation_notes.slice(0, 400);
        const { data, error } = await auth.admin
          .from("cm_appointments")
          .update(updates)
          .eq("id", id)
          .eq("tenant_id", auth.tenantId)
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao atualizar consulta." }, 500);
        return jsonResponse(req, { data, error: null });
      }
      if (req.method === "DELETE" && id) {
        await auth.admin.from("cm_appointments").delete().eq("id", id).eq("tenant_id", auth.tenantId);
        return jsonResponse(req, { data: { deleted: true }, error: null });
      }
    }

    // -------------------------------------------------------------------------
    // WATER LOGS
    // -------------------------------------------------------------------------
    if (resource === "water-logs") {
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const amountMl = Math.min(2000, Math.max(50, Math.round(Number(body.amount_ml) || 250)));
        if (!body.elder_id) return jsonResponse(req, { data: null, error: "Paciente não informado." }, 400);
        const { data, error } = await auth.admin
          .from("cm_water_logs")
          .insert({
            tenant_id: auth.tenantId,
            elder_id: body.elder_id,
            amount_ml: amountMl,
            container_label: String(body.container_label ?? `Copo (${amountMl} ml)`).slice(0, 60),
            recorded_by_name: String(body.recorded_by_name ?? auth.memberName).slice(0, 80),
          })
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao registrar água." }, 500);
        return jsonResponse(req, { data, error: null }, 201);
      }
      if (req.method === "DELETE" && id) {
        await auth.admin.from("cm_water_logs").delete().eq("id", id).eq("tenant_id", auth.tenantId);
        return jsonResponse(req, { data: { deleted: true }, error: null });
      }
    }

    // -------------------------------------------------------------------------
    // WELLNESS / NEEDS LOGS
    // -------------------------------------------------------------------------
    if (resource === "wellness-logs") {
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const title = String(body.title ?? "").trim().slice(0, 100);
        if (!title || !body.elder_id) return jsonResponse(req, { data: null, error: "Informe o registro de bem-estar." }, 400);
        const { data, error } = await auth.admin
          .from("cm_wellness_logs")
          .insert({
            tenant_id: auth.tenantId,
            elder_id: body.elder_id,
            category: ["pressao", "glicemia", "sintoma", "alimentacao", "necessidade", "humor"].includes(body.category)
              ? body.category
              : "necessidade",
            title,
            value_text: String(body.value_text ?? "").slice(0, 60),
            severity: ["normal", "atencao", "urgente"].includes(body.severity) ? body.severity : "normal",
            notes: String(body.notes ?? "").slice(0, 400),
            recorded_by_name: String(body.recorded_by_name ?? auth.memberName).slice(0, 80),
          })
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao salvar registro." }, 500);
        return jsonResponse(req, { data, error: null }, 201);
      }
    }

    // -------------------------------------------------------------------------
    // EMERGENCY ALERTS (Família/Cuidador, SAMU 192, Bombeiros 193)
    // -------------------------------------------------------------------------
    if (resource === "emergency-alerts") {
      if (req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const alertType = ["family", "samu", "bombeiros"].includes(body.alert_type) ? body.alert_type : "family";
        const elderId = String(body.elder_id ?? elderIdParam ?? "");
        if (!elderId) return jsonResponse(req, { data: null, error: "Paciente não identificado." }, 400);

        const typeLabelMap: Record<string, string> = {
          family: "Chamado Urgente à Família / Cuidador",
          samu: "Acionamento SAMU (192)",
          bombeiros: "Acionamento Bombeiros (193)",
        };

        const message = String(body.message ?? typeLabelMap[alertType]).trim().slice(0, 400);
        const locationNote = String(body.location_note ?? "").trim().slice(0, 200);

        const [{ data: elder }, { data: caregivers }, { data: evoCfg }] = await Promise.all([
          auth.admin.from("cm_elders").select("full_name").eq("id", elderId).eq("tenant_id", auth.tenantId).single(),
          auth.admin.from("cm_caregivers").select("*").eq("tenant_id", auth.tenantId).order("is_emergency_primary", { ascending: false }),
          auth.admin.from("cm_evolution_config").select("*").eq("tenant_id", auth.tenantId).maybeSingle(),
        ]);

        let notifiedCount = 0;
        if (evoCfg?.auto_on_emergency && evoCfg?.base_url && evoCfg?.api_key && evoCfg?.selected_instance && caregivers?.length) {
          for (const cg of caregivers.slice(0, 5)) {
            const text = renderTemplate(evoCfg.tpl_emergency, {
              cuidador: cg.full_name,
              idoso: elder?.full_name ?? "Paciente",
              tipo_emergencia: typeLabelMap[alertType],
              detalhes: `${message}${locationNote ? ` · Local: ${locationNote}` : ""}`,
            });
            const res = await dispatchEvolutionText({
              admin: auth.admin,
              tenantId: auth.tenantId,
              phoneRaw: cg.phone_sanitized,
              message: text,
              eventType: "emergency",
              elderId,
              caregiverId: cg.id,
              maxRetries: 2,
            });
            if (res.ok) notifiedCount += 1;
          }
        }

        const { data: alertRow, error } = await auth.admin
          .from("cm_emergency_alerts")
          .insert({
            tenant_id: auth.tenantId,
            elder_id: elderId,
            alert_type: alertType,
            triggered_by_name: String(body.triggered_by_name ?? auth.memberName).slice(0, 80),
            message,
            location_note: locationNote,
            status: "active",
            notified_count: notifiedCount,
          })
          .select("*")
          .single();

        if (error) return jsonResponse(req, { data: null, error: "Erro ao registrar emergência." }, 500);
        return jsonResponse(req, { data: alertRow, error: null }, 201);
      }

      if (req.method === "PATCH" && id) {
        const body = await req.json().catch(() => ({}));
        const status = ["active", "acknowledged", "resolved"].includes(body.status) ? body.status : "resolved";
        const { data, error } = await auth.admin
          .from("cm_emergency_alerts")
          .update({
            status,
            resolved_at: status === "resolved" ? new Date().toISOString() : null,
          })
          .eq("id", id)
          .eq("tenant_id", auth.tenantId)
          .select("*")
          .single();
        if (error) return jsonResponse(req, { data: null, error: "Erro ao atualizar alerta." }, 500);
        return jsonResponse(req, { data, error: null });
      }
    }

    return jsonResponse(req, { data: null, error: "Recurso ou método não encontrado." }, 404);
  } catch {
    return jsonResponse(req, { data: null, error: "Erro ao processar solicitação de cuidado." }, 500);
  }
});
