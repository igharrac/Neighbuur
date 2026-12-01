import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase-server";
import { createAdminSupabase } from "@/lib/supabase-admin";
import type { Database } from "@/types/database.types";

type CandidateUpdate = Database["public"]["Tables"]["acquisition_candidates"]["Update"];

// Alles ná Human Review — Hermes kan hier nooit bij, zie
// /api/hermes/acquisition/candidates waar dezelfde lijst de bovengrens is.
const ADMIN_WRITABLE_STATUSES = ["approved", "contacted", "follow_up", "onboarded", "rejected"] as const;
type AdminWritableStatus = (typeof ADMIN_WRITABLE_STATUSES)[number];

function isAdminWritableStatus(value: unknown): value is AdminWritableStatus {
  return typeof value === "string" && (ADMIN_WRITABLE_STATUSES as readonly string[]).includes(value);
}

/**
 * Enige manier waarop een kandidaat voorbij 'prepared' komt. Uitsluitend
 * voor echte admins (geen community-beheerders) — zelfde rolcheck als
 * elke andere /admin/*-pagina, hier herhaald omdat dit een API-route is,
 * niet een server component.
 */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Niet ingelogd" }, { status: 401 });
  }

  const { data: profiel } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profiel?.role !== "admin") {
    return NextResponse.json({ error: "Niet geautoriseerd" }, { status: 403 });
  }

  const body = await request.json();
  const status = body.status;
  if (!isAdminWritableStatus(status)) {
    return NextResponse.json({ error: "Ongeldige status" }, { status: 400 });
  }
  if (status === "rejected" && !String(body.rejection_reason ?? "").trim()) {
    return NextResponse.json({ error: "rejection_reason is verplicht bij afwijzen" }, { status: 400 });
  }
  if (status === "onboarded" && !String(body.converted_professional_id ?? "").trim()) {
    return NextResponse.json({ error: "converted_professional_id is verplicht bij aanmelden" }, { status: 400 });
  }

  const admin = createAdminSupabase();
  const patch: CandidateUpdate = { status, updated_at: new Date().toISOString() };
  if (status === "rejected") patch.rejection_reason = String(body.rejection_reason).trim();
  if (status === "onboarded") patch.converted_professional_id = String(body.converted_professional_id).trim();
  if (typeof body.assigned_channel === "string") patch.assigned_channel = body.assigned_channel;

  const { data, error } = await admin
    .from("acquisition_candidates")
    .update(patch)
    .eq("id", params.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await admin.from("acquisition_events").insert({ candidate_id: params.id, actor: "admin", action: `status_change:${status}` });

  return NextResponse.json({ ok: true, candidate: data });
}
