import { NextResponse } from "next/server";
import { verifyHermesAuth } from "@/lib/hermes-auth";
import { createAdminSupabase } from "@/lib/supabase-admin";
import { slugify } from "@/lib/utils";
import { sendTelegramNotification } from "@/lib/telegram";

// Hermes mag een kandidaat nooit verder krijgen dan 'prepared' — alles
// na Human Review (approved/contacted/follow_up/onboarded/rejected) is
// uitsluitend een admin-actie via /api/admin/acquisitie/*. Zelfde
// patroon als blog_posts.status, dat Hermes ook nooit voorbij 'draft' krijgt.
const HERMES_WRITABLE_STATUSES = ["discovery", "qualifying", "prepared"] as const;
type HermesWritableStatus = (typeof HERMES_WRITABLE_STATUSES)[number];

function isHermesWritableStatus(value: unknown): value is HermesWritableStatus {
  return typeof value === "string" && (HERMES_WRITABLE_STATUSES as readonly string[]).includes(value);
}

/**
 * Hermes' eigen aangemaakte kandidaten + status, om voortgang te volgen
 * zonder volledige tabeltoegang (geen contactgegevens van andere, al
 * goedgekeurde/afgewezen kandidaten).
 */
export async function GET(request: Request) {
  const authError = verifyHermesAuth(request);
  if (authError) return authError;

  const admin = createAdminSupabase();
  const { data, error } = await admin
    .from("acquisition_candidates")
    .select("id, company_name, city, status, created_at, updated_at")
    .order("updated_at", { ascending: false })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ candidates: data ?? [] });
}

/**
 * Enige manier waarop Hermes kandidaten aanmaakt/bijwerkt. Controleert
 * eerst op een mogelijke dubbele (company_slug + city, of gelijk
 * kvk_number) en geeft dan possible_duplicate terug in plaats van
 * stilzwijgend een tweede rij te maken. Weigert elke schrijfactie op een
 * rij met do_not_contact = true. research_notes/suggested_message komen
 * uit Hermes' eigen webonderzoek — dat is onbetrouwbare, door een mens te
 * lezen tekst, nooit automatisch uitgevoerd of verstuurd.
 */
export async function POST(request: Request) {
  const authError = verifyHermesAuth(request);
  if (authError) return authError;

  const body = await request.json();
  const companyName = String(body.company_name ?? "").trim();
  const city = String(body.city ?? "").trim();

  if (!companyName || !city) {
    return NextResponse.json({ error: "company_name en city zijn verplicht" }, { status: 400 });
  }

  const admin = createAdminSupabase();
  const companySlug = slugify(companyName);
  const kvkNumber = body.kvk_number ? String(body.kvk_number).trim() : null;

  // Kandidaat-ID meegegeven → dit is een update van een bestaande rij,
  // geen dubbele-detectie nodig (dat was al gedaan bij het aanmaken).
  const candidateId = body.id ? String(body.id) : null;

  if (!candidateId) {
    const { data: existing } = await admin
      .from("acquisition_candidates")
      .select("id, company_name, city, status, do_not_contact")
      .or(
        kvkNumber
          ? `and(company_slug.eq.${companySlug},city.eq.${city}),kvk_number.eq.${kvkNumber}`
          : `and(company_slug.eq.${companySlug},city.eq.${city})`
      )
      .limit(1)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ possible_duplicate: true, existing }, { status: 200 });
    }
  }

  // Bij een update eerst de bestaande rij ophalen — nodig voor de
  // do_not_contact-check én om bij een ongeldige status-poging de
  // HUIDIGE status te behouden (nooit terugzetten naar 'discovery',
  // dat zou voortgang laten verdwijnen in plaats van 'm te negeren).
  let currentStatus: HermesWritableStatus | null = null;
  if (candidateId) {
    const { data: current } = await admin
      .from("acquisition_candidates")
      .select("status, do_not_contact")
      .eq("id", candidateId)
      .maybeSingle();

    if (!current) {
      return NextResponse.json({ error: "Kandidaat niet gevonden" }, { status: 404 });
    }
    if (current.do_not_contact) {
      return NextResponse.json({ error: "Deze kandidaat is gemarkeerd als do_not_contact — geschreven acties zijn geweigerd" }, { status: 403 });
    }
    currentStatus = isHermesWritableStatus(current.status) ? current.status : null;
  }

  // Status: Hermes kan nooit voorbij 'prepared'. Een ongeldige/ontbrekende
  // waarde valt terug op de bestaande status bij een update (nooit
  // stilzwijgend verder, maar ook nooit terug), of op 'discovery' bij
  // een nieuwe kandidaat (die heeft nog geen bestaande status).
  const status: HermesWritableStatus = isHermesWritableStatus(body.status)
    ? body.status
    : currentStatus ?? "discovery";

  const patch = {
    company_name: companyName,
    company_slug: companySlug,
    contact_first_name: body.contact_first_name ? String(body.contact_first_name).trim() : null,
    contact_last_name: body.contact_last_name ? String(body.contact_last_name).trim() : null,
    email: body.email ? String(body.email).trim() : null,
    phone: body.phone ? String(body.phone).trim() : null,
    website: body.website ? String(body.website).trim() : null,
    kvk_number: kvkNumber,
    city,
    category_id: body.category_id ? String(body.category_id) : null,
    source: body.source ? String(body.source).trim() : null,
    status,
    research_notes: body.research_notes ? String(body.research_notes) : null,
    suggested_message: body.suggested_message ? String(body.suggested_message) : null,
    assigned_channel: body.assigned_channel ? String(body.assigned_channel) : null,
    updated_at: new Date().toISOString(),
  };

  if (candidateId) {
    const { data, error } = await admin
      .from("acquisition_candidates")
      .update(patch)
      .eq("id", candidateId)
      .select("id, company_name, city, status")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await admin.from("acquisition_events").insert({ candidate_id: data.id, actor: "hermes", action: `update:status=${status}` });
    if (status === "prepared") {
      await sendTelegramNotification(`Kandidaat klaar voor review: ${data.company_name} (${data.city})`);
    }

    return NextResponse.json({ ok: true, candidate: data });
  }

  const { data, error } = await admin.from("acquisition_candidates").insert(patch).select("id, company_name, city, status").single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await admin.from("acquisition_events").insert({ candidate_id: data.id, actor: "hermes", action: `create:status=${status}` });
  if (status === "prepared") {
    await sendTelegramNotification(`Kandidaat klaar voor review: ${data.company_name} (${data.city})`);
  }

  return NextResponse.json({ ok: true, candidate: data }, { status: 201 });
}
