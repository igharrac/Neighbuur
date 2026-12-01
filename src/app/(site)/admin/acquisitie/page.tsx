import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase-server";
import { createAdminSupabase } from "@/lib/supabase-admin";
import { AcquisitionCandidateList } from "@/components/admin/AcquisitionCandidateList";
import type { AcquisitionCandidate } from "@/types";

export default async function AdminAcquisitiePage() {
  const supabase = createServerSupabase();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/");

  const { data: profiel } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profiel?.role !== "admin") redirect("/");

  // acquisition_candidates heeft bewust géén RLS-policy, ook niet voor
  // admins — uitsluitend de service-role-client komt erbij, pas nadat
  // hierboven al is vastgesteld dat deze gebruiker echt admin is.
  const admin = createAdminSupabase();
  const { data: candidates } = await admin
    .from("acquisition_candidates")
    .select("*")
    .order("updated_at", { ascending: false });

  return <AcquisitionCandidateList initialCandidates={(candidates ?? []) as AcquisitionCandidate[]} />;
}
