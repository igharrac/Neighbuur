import { NextResponse } from "next/server";
import { verifyHermesAuth } from "@/lib/hermes-auth";
import { createAdminSupabase } from "@/lib/supabase-admin";

/**
 * Enige bron die Hermes raadpleegt vóór nieuw acquisitie-onderzoek: de
 * regiofocus, het categorieoverzicht en bestaande kandidaten (naam + stad
 * + status), zodat Hermes nooit hetzelfde bedrijf dubbel oppakt.
 */
export async function GET(request: Request) {
  const authError = verifyHermesAuth(request);
  if (authError) return authError;

  const admin = createAdminSupabase();

  const { data: categories } = await admin.from("categories").select("id, name, slug").order("sort_order", { ascending: true });

  const { data: existingCandidates } = await admin
    .from("acquisition_candidates")
    .select("company_name, city, status")
    .order("created_at", { ascending: false })
    .limit(500);

  return NextResponse.json({
    region_focus: ["Zaandam", "Zaanstreek", "Amsterdam"],
    categories: categories ?? [],
    existing_candidates: existingCandidates ?? [],
  });
}
