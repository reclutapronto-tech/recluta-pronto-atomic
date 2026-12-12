import { useState } from "react";
import { CanAccess, useGetIdentity } from "ra-core";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "../providers/supabase/supabase";

const statuses = [
  ["active", "Activa"],
  ["pending_validation", "Pendiente validación"],
  ["suspended", "Suspendida"],
  ["closed", "Cerrada"],
  ["historical", "Histórica"],
] as const;
const labels: Record<string, string> = Object.fromEntries(statuses);
const badge: Record<string, string> = {
  active: "bg-emerald-500 text-white",
  suspended: "bg-stone-400 text-white",
  pending_validation: "bg-amber-400 text-stone-900",
  closed: "bg-stone-600 text-white",
  historical: "bg-stone-500 text-white",
};
const money = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const pageSize = 20;
const brand = (name: string) => {
  const n = name.toLowerCase();
  if (n.includes("aam")) return { logo: "/logos/aam.png", accent: "#c8102e" };
  if (n.includes("abb")) return { logo: "/logos/abb.png", accent: "#ff000f" };
  if (n.includes("afl")) return { logo: "/logos/afl.png", accent: "#0057a8" };
  if (n.includes("cadrex")) return { logo: "/logos/cadrex.png", accent: "#7c3aed" };
  if (n.includes("conmet")) return { logo: "/logos/conmet.png", accent: "#003da5" };
  if (n.includes("corning")) return { logo: "/logos/corning.png", accent: "#00539b" };
  if (n.includes("curtidos")) return { logo: "/logos/curtidos.png", accent: "#8a5a2b" };
  if (n.includes("farmacia")) return { logo: "/logos/farmacias.png", accent: "#0072bc" };
  if (n.includes("hisense")) return { logo: "/logos/hisense.png", accent: "#009a8c" };
  if (n.includes("yusung")) return { logo: "/logos/yusung.png", accent: "#1b3a6b" };
  return { logo: "", accent: "#0f766e" };
};


type Asset = { job_id: number; title: string; category: string; storage_path: string; mime_type: string; url?: string };
type Relation = { name?: string | null; municipality?: string | null };
type Job = {
  id: number; title: string; status: string; category: string | null;
  daily_salary: number | null; weekly_base: number | null; weekly_gross: number | null;
  weekly_net: number | null; weekly_reported_total: number | null; salary_note: string | null;
  education: string | null; experience_months: number | null; age_min: number | null; age_max: number | null;
  reported_openings: number | null; openings_reported_on: string | null; last_confirmed_on: string | null;
  compensation_details: unknown; profile_details: unknown; schedule_details: unknown;
  benefits: unknown; required_documents: unknown; hiring_steps: unknown; transport_details: unknown;
  companies: Relation | Relation[] | null; rp_plants: Relation | Relation[] | null;
};
const relation = (v: Relation | Relation[] | null) => (Array.isArray(v) ? v[0] : v);
const fmt = (v: number | null) => (v == null ? "No confirmado" : money.format(v));
const weekly = (j: Job) => j.weekly_net ?? j.weekly_reported_total ?? j.weekly_gross ?? j.weekly_base;
const prettyKey = (k: string) => k.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());

function DetailValue({ value }: { value: unknown }) {
  if (value == null || value === "") return <span className="text-stone-400">No confirmado</span>;
  if (Array.isArray(value))
    return (
      <ul className="list-disc space-y-1 pl-5">
        {value.map((v, i) => (
          <li key={i}><DetailValue value={v} /></li>
        ))}
      </ul>
    );
  if (typeof value === "object")
    return (
      <dl className="space-y-1">
        {Object.entries(value as Record<string, unknown>)
          .filter(([, v]) => v != null && v !== "")
          .map(([k, v]) => (
            <div key={k} className="grid grid-cols-[150px_1fr] gap-2">
              <dt className="font-medium text-stone-500">{prettyKey(k)}</dt>
              <dd><DetailValue value={v} /></dd>
            </div>
          ))}
      </dl>
    );
  if (typeof value === "boolean") return <span>{value ? "Sí" : "No"}</span>;
  return <span>{String(value)}</span>;
}

function Section({ title, value }: { title: string; value: unknown }) {
  const empty =
    value == null ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "object" && Object.keys(value as object).length === 0);
  if (empty) return null;
  return (
    <section className="rounded-xl border bg-white p-4">
      <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-teal-800">{title}</h3>
      <div className="text-sm text-stone-800"><DetailValue value={value} /></div>
    </section>
  );
}

function VacanciesContent() {
  const { identity } = useGetIdentity();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Job | null>(null);
  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ["rp-vacancies", identity?.id, status, search, page],
    enabled: !!identity,
    meta: { persist: false },
    staleTime: 0,
    queryFn: async () => {
      const client = getSupabaseClient();
      const { data: auth, error: authError } = await client.auth.getUser();
      if (authError || !auth.user) throw new Error("Sesión no válida");
      const { data: staff, error: staffError } = await client
        .from("sales").select("administrator,disabled").eq("user_id", auth.user.id).single();
      if (staffError || !staff || staff.disabled) throw new Error("Acceso no autorizado");
      let query = client
        .from("rp_jobs")
        .select(
          "id,title,status,category,daily_salary,weekly_base,weekly_gross,weekly_net,weekly_reported_total,salary_note,education,experience_months,age_min,age_max,reported_openings,openings_reported_on,last_confirmed_on,compensation_details,profile_details,schedule_details,benefits,required_documents,hiring_steps,transport_details,companies(name),rp_plants(name,municipality)",
          { count: "exact" },
        )
        .order("title").order("id");
      if (status) query = query.eq("status", status);
      if (search.trim()) query = query.ilike("title", `%${search.trim()}%`);
      const result = await query.range(page * pageSize, (page + 1) * pageSize - 1);
      if (result.error) throw new Error("No se pudo consultar el catálogo", { cause: result.error });
      const jobs = (result.data ?? []) as unknown as Job[];
      let assets: Asset[] = [];
      if (jobs.length) {
        const { data: rows } = await client
          .from("rp_job_assets")
          .select("job_id,title,category,storage_path,mime_type")
          .in("job_id", jobs.map((j) => j.id))
          .eq("approval_status", "approved").eq("active", true);
        assets = (rows ?? []) as Asset[];
        const paths = [...new Set(assets.map((a) => a.storage_path))];
        if (paths.length) {
          const { data: signed } = await client.storage.from("rp-vacantes-privado").createSignedUrls(paths, 3600);
          const byPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
          assets = assets.map((a) => ({ ...a, url: byPath.get(a.storage_path) ?? undefined }));
        }
      }
      return { jobs, total: result.count ?? 0, assets };
    },
  });

  const assetsOf = (id: number) => (data?.assets ?? []).filter((a) => a.job_id === id);

  return (
    <main className="mx-auto max-w-screen-xl space-y-4 bg-stone-50 p-4 pb-24 md:pb-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Vacantes</h1>
          <p className="text-sm text-stone-500">Catálogo industrial · empresas actualizadas a diario</p>
        </div>
        <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>Actualizar</Button>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="search" placeholder="Buscar vacante, puesto o empresa…" value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          className="h-11 rounded-xl border bg-white px-4 shadow-sm"
        />
        <select
          value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }}
          className="h-11 rounded-xl border bg-white px-4 shadow-sm"
        >
          <option value="">Todos los estatus</option>
          {statuses.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {isPending ? (
        <p role="status">Consultando vacantes…</p>
      ) : isError ? (
        <div className="rounded-xl border bg-white p-5" role="alert">
          No se pudo consultar el catálogo.{" "}
          <Button variant="outline" onClick={() => void refetch()}>Reintentar</Button>
        </div>
      ) : (
        <>
          <p className="text-sm text-stone-500">{data?.total ?? 0} vacantes registradas</p>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data?.jobs.map((job) => {
              const company = relation(job.companies)?.name ?? "Empresa no disponible";
              const plant = relation(job.rp_plants);
              const w = weekly(job);
              const assets = assetsOf(job.id);
              return (
                <article key={job.id} className="flex flex-col rounded-2xl border bg-white p-5 shadow-sm" style={{ borderTop: `5px solid ${brand(company).accent}` }}>
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {brand(company).logo ? <img src={brand(company).logo} alt={company} className="h-10 w-14 rounded-lg border bg-white object-contain p-1" /> : <span className="flex h-9 w-9 items-center justify-center rounded-lg border bg-stone-50 text-sm font-bold">{company.charAt(0)}</span>}
                      <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">{company}</span>
                    </div>
                    <span className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase ${badge[job.status] ?? "bg-stone-400 text-white"}`}>
                      {labels[job.status] ?? job.status}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-stone-900">{job.title}</h2>
                  <p className="mb-3 text-sm text-stone-500">
                    📍 {plant?.name ?? "Planta no confirmada"}{plant?.municipality ? ` · ${plant.municipality}, N.L.` : ""}
                  </p>
                  <div className="mb-3 rounded-xl bg-[#c8102e] px-4 py-3 text-white">
                    <p className="text-base font-extrabold uppercase">
                      Sueldo semanal: {w == null ? "No confirmado" : `${money.format(w)}${job.weekly_net != null ? " netos" : ""}`}
                    </p>
                    <p className="text-sm opacity-90">Sueldo diario: {fmt(job.daily_salary)}</p>
                  </div>
                  <div className="mb-3 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-lg border bg-stone-50 px-3 py-2">
                      <p className="text-xs text-stone-500">🎓 Escolaridad</p>
                      <p className="font-medium">{job.education ?? "No confirmada"}</p>
                    </div>
                    <div className="rounded-lg border bg-stone-50 px-3 py-2">
                      <p className="text-xs text-stone-500">💼 Experiencia</p>
                      <p className="font-medium">{job.experience_months == null ? "No confirmada" : job.experience_months === 0 ? "Sin experiencia" : `${job.experience_months} meses`}</p>
                    </div>
                    <div className="rounded-lg border bg-stone-50 px-3 py-2">
                      <p className="text-xs text-stone-500">🚌 Transporte</p>
                      <p className="font-medium">{job.transport_details ? "Rutas incluidas" : "Por confirmar"}</p>
                    </div>
                    <div className="rounded-lg border bg-stone-50 px-3 py-2">
                      <p className="text-xs text-stone-500">👥 Plazas</p>
                      <p className="font-medium">{job.status === "suspended" ? "Detenidas" : job.reported_openings == null ? "Por confirmar" : `${job.reported_openings} reportadas`}</p>
                    </div>
                  </div>
                  <p className="mb-2 text-sm font-semibold text-stone-800">Multimedia / Documentos</p>
                  {assets.length === 0 ? (
                    <p className="mb-3 text-sm text-stone-400">Sin multimedia registrada.</p>
                  ) : (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {assets.slice(0, 4).map((a) =>
                        a.url ? (
                          <a key={a.storage_path + a.category} href={a.url} target="_blank" rel="noreferrer"
                             className="max-w-full truncate rounded-lg border bg-white px-2 py-1 text-xs text-stone-700 shadow-sm">
                            {a.mime_type?.includes("pdf") ? "📄" : "🖼️"} {a.title}
                          </a>
                        ) : (
                          <span key={a.storage_path + a.category} className="rounded-lg border px-2 py-1 text-xs">{a.title}</span>
                        ),
                      )}
                      {assets.length > 4 && <span className="px-1 py-1 text-xs text-stone-500">+{assets.length - 4} más</span>}
                    </div>
                  )}
                  <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                    <span className="text-xs text-stone-500">Última conf: {job.last_confirmed_on ?? "Pendiente"}</span>
                    <button
                      onClick={() => setSelected(job)}
                      className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                    >
                      Ver Ficha Completa →
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
            <Button variant="outline" disabled={(page + 1) * pageSize >= (data?.total ?? 0)} onClick={() => setPage((p) => p + 1)}>Siguiente</Button>
          </div>
        </>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-3 md:p-6" role="dialog" aria-modal="true">
          <div className="mx-auto max-w-3xl space-y-4 rounded-2xl bg-stone-50 p-5 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  {relation(selected.companies)?.name ?? "Empresa"}
                </p>
                <h2 className="text-2xl font-bold text-stone-900">{selected.title}</h2>
                <p className="text-sm text-stone-500">
                  📍 {relation(selected.rp_plants)?.name ?? "Planta no confirmada"}
                  {relation(selected.rp_plants)?.municipality ? ` · ${relation(selected.rp_plants)?.municipality}, N.L.` : ""}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="rounded-lg border bg-white px-3 py-2 text-sm font-semibold">
                ✕ Cerrar
              </button>
            </div>
            <div className="rounded-xl bg-[#c8102e] px-4 py-3 text-white">
              <p className="text-lg font-extrabold uppercase">
                Sueldo semanal: {weekly(selected) == null ? "No confirmado" : money.format(weekly(selected) as number)}
              </p>
              <p className="text-sm opacity-90">
                Diario {fmt(selected.daily_salary)} · Base {fmt(selected.weekly_base)} · Bruto {fmt(selected.weekly_gross)} · Neto {fmt(selected.weekly_net)}
              </p>
              {selected.salary_note && <p className="mt-1 text-sm opacity-90">{selected.salary_note}</p>}
            </div>
            <section className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
              {[
                ["Estado", labels[selected.status] ?? selected.status],
                ["Escolaridad", selected.education ?? "No confirmada"],
                ["Experiencia", selected.experience_months == null ? "No confirmada" : `${selected.experience_months} meses`],
                ["Edad", selected.age_min == null && selected.age_max == null ? "No confirmada" : `${selected.age_min ?? "?"}–${selected.age_max ?? "?"} años`],
                ["Plazas reportadas", selected.reported_openings ?? "No confirmadas"],
                ["Última confirmación", selected.last_confirmed_on ?? "Pendiente"],
                ["Categoría", selected.category ?? "No confirmada"],
                ["Fecha del reporte", selected.openings_reported_on ?? "Pendiente"],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border bg-white px-3 py-2">
                  <p className="text-xs text-stone-500">{k}</p>
                  <p className="font-medium">{String(v)}</p>
                </div>
              ))}
            </section>
            <Section title="Perfil" value={selected.profile_details} />
            <Section title="Horarios y turnos" value={selected.schedule_details} />
            <Section title="Compensación" value={selected.compensation_details} />
            <Section title="Prestaciones" value={selected.benefits} />
            <Section title="Transporte" value={selected.transport_details} />
            <Section title="Documentos requeridos" value={selected.required_documents} />
            <Section title="Proceso de contratación" value={selected.hiring_steps} />
            <section className="rounded-xl border bg-white p-4">
              <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-teal-800">Multimedia / Documentos</h3>
              {assetsOf(selected.id).length === 0 ? (
                <p className="text-sm text-stone-400">Sin multimedia registrada.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {assetsOf(selected.id).map((a) =>
                    a.url ? (
                      <a key={a.storage_path + a.category} href={a.url} target="_blank" rel="noreferrer"
                         className="rounded-lg border px-3 py-2 text-sm text-teal-800 shadow-sm">
                        {a.mime_type?.includes("pdf") ? "📄" : "🖼️"} {a.title}
                      </a>
                    ) : (
                      <span key={a.storage_path + a.category} className="rounded-lg border px-3 py-2 text-sm">{a.title}</span>
                    ),
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </main>
  );
}

export const VacanciesPage = () => (
  <CanAccess resource="rp_jobs" action="list">
    <VacanciesContent />
  </CanAccess>
);
