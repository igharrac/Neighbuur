"use client";

import { useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import type { AcquisitionCandidate, AcquisitionStatus } from "@/types";

const STATUS_LABEL: Record<AcquisitionStatus, string> = {
  discovery: "Discovery",
  qualifying: "Kwalificatie",
  prepared: "Voorbereid",
  approved: "Goedgekeurd",
  contacted: "Gecontacteerd",
  follow_up: "Opvolgen",
  onboarded: "Aangemeld",
  rejected: "Afgewezen",
};

const STATUS_BADGE: Record<AcquisitionStatus, string> = {
  discovery: "bg-sand text-warmgrijs-dark",
  qualifying: "bg-sand text-warmgrijs-dark",
  prepared: "bg-oker-light text-oker",
  approved: "bg-groen-light text-groen-dark",
  contacted: "bg-groen-light text-groen-dark",
  follow_up: "bg-oker-light text-oker",
  onboarded: "bg-groen-light text-groen-dark",
  rejected: "bg-rood-light text-rood-dark",
};

/**
 * Lijst + detailpaneel voor de acquisitie-pijplijn. Mutaties gaan via
 * /api/admin/acquisitie/candidates/[id] (PATCH), niet via een directe
 * Supabase-call vanuit de client — acquisition_candidates heeft bewust
 * geen RLS-policy, dus alleen de service-role-route komt erbij.
 */
export function AcquisitionCandidateList({ initialCandidates }: { initialCandidates: AcquisitionCandidate[] }) {
  const { showToast } = useToast();
  const [candidates, setCandidates] = useState(initialCandidates);
  const [search, setSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("alle");
  const [statusFilter, setStatusFilter] = useState<"alle" | AcquisitionStatus>("alle");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);
  const rejectionReasonRef = useRef<HTMLTextAreaElement>(null);
  const onboardIdRef = useRef<HTMLInputElement>(null);

  const cities = useMemo(() => [...new Set(candidates.map((c) => c.city))].sort(), [candidates]);

  const filtered = useMemo(() => {
    return candidates.filter((c) => {
      if (cityFilter !== "alle" && c.city !== cityFilter) return false;
      if (statusFilter !== "alle" && c.status !== statusFilter) return false;
      if (search.trim() && !c.company_name.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [candidates, cityFilter, statusFilter, search]);

  const selected = candidates.find((c) => c.id === selectedId) ?? null;

  async function patch(id: string, body: Record<string, unknown>) {
    setSaving(true);
    const res = await fetch(`/api/admin/acquisitie/candidates/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json();
    setSaving(false);
    if (!res.ok) {
      showToast(json.error ?? "Bijwerken mislukt", "error");
      return false;
    }
    setCandidates((prev) => prev.map((c) => (c.id === id ? (json.candidate as AcquisitionCandidate) : c)));
    setShowRejectForm(false);
    showToast("Bijgewerkt", "success");
    return true;
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 flex flex-col lg:flex-row gap-8">
      <div className="flex-1">
        <h1 className="font-display text-display-sm text-warmzwart mb-5">Acquisitie</h1>

        <div className="flex flex-wrap items-center gap-3 mb-5">
          <input
            placeholder="Zoek op bedrijfsnaam..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input max-w-xs"
          />
          <select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} className="input !w-auto">
            <option value="alle">Alle steden</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "alle" | AcquisitionStatus)}
            className="input !w-auto"
          >
            <option value="alle">Alle statussen</option>
            {(Object.keys(STATUS_LABEL) as AcquisitionStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <span className="text-body-sm text-warmgrijs ml-auto">{filtered.length} resultaten</span>
        </div>

        <div className="card-flat divide-y divide-lijn">
          {filtered.length === 0 && <p className="p-4 text-body-sm text-warmgrijs">Geen kandidaten.</p>}
          {filtered.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                setSelectedId(c.id);
                setShowRejectForm(false);
              }}
              className={`w-full text-left flex items-center justify-between px-4 py-3 hover:bg-sand-light ${
                selectedId === c.id ? "bg-sand-light" : ""
              }`}
            >
              <div>
                <p className="font-semibold text-warmzwart">{c.company_name}</p>
                <p className="text-body-sm text-warmgrijs">{c.city}</p>
              </div>
              <span className={`badge ${STATUS_BADGE[c.status]}`}>{STATUS_LABEL[c.status]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="w-full lg:w-[360px] shrink-0">
        {!selected && (
          <div className="card-flat p-5 text-body-sm text-warmgrijs">Selecteer een kandidaat om te bekijken.</div>
        )}
        {selected && (
          <div className="card-flat p-5 sticky top-6">
            <span className={`badge ${STATUS_BADGE[selected.status]} mb-3 inline-block`}>{STATUS_LABEL[selected.status]}</span>
            <h2 className="font-display font-bold text-[18px] text-warmzwart mb-1">{selected.company_name}</h2>
            <p className="text-body-sm text-warmgrijs mb-3">{selected.city}</p>

            <dl className="text-body-sm text-warmgrijs-dark space-y-1 mb-4">
              {(selected.contact_first_name || selected.contact_last_name) && (
                <p>Contact: {[selected.contact_first_name, selected.contact_last_name].filter(Boolean).join(" ")}</p>
              )}
              {selected.email && <p>E-mail: {selected.email}</p>}
              {selected.phone && <p>Telefoon: {selected.phone}</p>}
              {selected.website && <p>Website: {selected.website}</p>}
              {selected.kvk_number && <p>KvK: {selected.kvk_number}</p>}
              {selected.assigned_channel && <p>Kanaal: {selected.assigned_channel}</p>}
            </dl>

            {selected.research_notes && (
              <div className="mb-3">
                <span className="text-body-xs font-semibold text-warmgrijs-dark block mb-1">Onderzoeksnotities (Hermes)</span>
                <p className="text-body-sm text-warmgrijs-dark p-3 rounded-sm bg-sand-light border border-lijn whitespace-pre-wrap">
                  {selected.research_notes}
                </p>
              </div>
            )}

            {selected.suggested_message && (
              <div className="mb-4">
                <span className="text-body-xs font-semibold text-warmgrijs-dark block mb-1">
                  Conceptbenadering — nooit automatisch verstuurd, kopieer zelf
                </span>
                <p className="text-body-sm text-warmgrijs-dark p-3 rounded-sm bg-sand-light border border-lijn whitespace-pre-wrap">
                  {selected.suggested_message}
                </p>
              </div>
            )}

            {selected.rejection_reason && (
              <div className="mb-4 p-3 rounded-sm bg-rood-light border border-rood text-body-xs text-rood-dark">
                <strong>Afwijsreden:</strong> {selected.rejection_reason}
              </div>
            )}

            <div className="flex flex-col gap-2">
              {selected.status === "prepared" && (
                <button
                  disabled={saving}
                  onClick={() => patch(selected.id, { status: "approved" })}
                  className="btn-primary justify-center disabled:opacity-60"
                >
                  Goedkeuren
                </button>
              )}

              {selected.status === "approved" && (
                <button
                  disabled={saving}
                  onClick={() => patch(selected.id, { status: "contacted" })}
                  className="btn-primary justify-center disabled:opacity-60"
                >
                  Markeer gecontacteerd
                </button>
              )}

              {(selected.status === "contacted" || selected.status === "follow_up") && (
                <>
                  {selected.status === "contacted" && (
                    <button
                      disabled={saving}
                      onClick={() => patch(selected.id, { status: "follow_up" })}
                      className="btn-secondary justify-center disabled:opacity-60"
                    >
                      Opvolgen
                    </button>
                  )}
                  <div className="flex gap-2">
                    <input ref={onboardIdRef} placeholder="ID van professional_profiles" className="input !py-1.5 !text-body-sm flex-1" />
                    <button
                      disabled={saving}
                      onClick={() => {
                        const id = onboardIdRef.current?.value.trim();
                        if (!id) {
                          showToast("Vul het professional-profile-ID in", "error");
                          return;
                        }
                        patch(selected.id, { status: "onboarded", converted_professional_id: id });
                      }}
                      className="btn-secondary !px-3 !py-1.5 !text-body-sm disabled:opacity-60"
                    >
                      Aangemeld
                    </button>
                  </div>
                </>
              )}

              {selected.converted_professional_id && (
                <p className="text-body-xs text-warmgrijs">Gekoppeld profiel: {selected.converted_professional_id}</p>
              )}

              {selected.status !== "onboarded" && selected.status !== "rejected" && !showRejectForm && (
                <button onClick={() => setShowRejectForm(true)} className="text-body-xs text-warmgrijs hover:text-rood-dark text-left">
                  Afwijzen
                </button>
              )}

              {showRejectForm && (
                <div className="flex flex-col gap-2 mt-1">
                  <textarea
                    ref={rejectionReasonRef}
                    placeholder="Reden voor afwijzen (verplicht)"
                    className="input !text-body-sm min-h-[70px]"
                  />
                  <div className="flex gap-2">
                    <button
                      disabled={saving}
                      onClick={() => {
                        const reason = rejectionReasonRef.current?.value.trim();
                        if (!reason) {
                          showToast("Vul een afwijsreden in", "error");
                          return;
                        }
                        patch(selected.id, { status: "rejected", rejection_reason: reason });
                      }}
                      className="btn-secondary !text-body-sm flex-1 justify-center disabled:opacity-60"
                    >
                      Bevestig afwijzen
                    </button>
                    <button onClick={() => setShowRejectForm(false)} className="text-body-xs text-warmgrijs">
                      Annuleer
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
