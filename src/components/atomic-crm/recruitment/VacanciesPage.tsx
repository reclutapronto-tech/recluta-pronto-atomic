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
  if (n.includes("aam")) return { logo: "/logos/aam.png", hero: "/heroes/aam.jpg", accent: "#c8102e" };
  if (n.includes("abb")) return { logo: "/logos/abb.png", hero: "/heroes/abb.jpg", accent: "#ff000f" };
  if (n.includes("afl")) return { logo: "/logos/afl.png", hero: "/heroes/afl.jpg", accent: "#0057a8" };
  if (n.includes("cadrex")) return { logo: "/logos/cadrex.png", hero: "/heroes/cadrex.jpg", accent: "#7c3aed" };
  if (n.includes("conmet")) return { logo: "/logos/conmet.png", hero: "/heroes/conmet.jpg", accent: "#003da5" };
  if (n.includes("corning")) return { logo: "/logos/corning.png", hero: "/heroes/corning.jpg", accent: "#00539b" };
  if (n.includes("curtidos")) return { logo: "/logos/curtidos.png", hero: "/heroes/curtidos.jpg", accent: "#8a5a2b" };
  if (n.includes("farmacia")) return { logo: "/logos/farmacias.png", hero: "/heroes/farmacias.jpg", accent: "#0072bc" };
  if (n.includes("hisense")) return { logo: "/logos/hisense.png", hero: "/heroes/hisense.jpg", accent: "#009a8c" };
  if (n.includes("yusung")) return { logo: "/logos/yusung.png", hero: "/heroes/yusung.jpg", accent: "#1b3a6b" };
  return { logo: "", hero: "", accent: "#0f766e" };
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
    <main className="mx-auto w-full max-w-screen-xl space-y-4 overflow-x-hidden bg-stone-50 p-3 pb-24 sm:p-4 md:pb-4">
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
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data?.jobs.map((job) => {
              const company = relation(job.companies)?.name ?? "Empresa no disponible";
              const plant = relation(job.rp_plants);
              const w = weekly(job);
              const assets = assetsOf(job.id);
              return (
                <article key={job.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-white p-5 shadow-sm" style={{ borderTop: `5px solid ${brand(company).accent}` }}>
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
                  <div className="mb-3 grid grid-cols-2 gap-2 text-sm [&>*]:min-w-0 [&_p]:break-words">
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

      {selected && (() => {
        const company = relation(selected.companies)?.name ?? "Empresa";
        const b = brand(company);
        const assets = assetsOf(selected.id);
        const images = assets.filter((a) => a.url && (a.mime_type?.startsWith("image") || /\.(jpe?g|png|webp)$/i.test(a.title)));
        const pdfs = assets.filter((a) => a.url && (a.mime_type?.includes("pdf") || /\.pdf$/i.test(a.title)));
        const share = async (title: string, url?: string) => {
          const text = `${selected.title} · ${company} · Recluta Pronto`;
          if (navigator.share) { try { await navigator.share({ title, text, url: url ?? window.location.href }); return; } catch {} }
          window.open(`https://wa.me/?text=${encodeURIComponent(text + " " + (url ?? window.location.href))}`, "_blank");
        };
        return (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-white" role="dialog" aria-modal="true">
          <div className="mx-auto max-w-6xl">
            <header className="flex items-center justify-between gap-3 px-5 py-4">
              <div className="flex items-center gap-3">
                {b.logo && <img src={b.logo} alt={company} className="h-12 w-24 object-contain" />}
                <div>
                  <p className="font-extrabold uppercase text-stone-900">{company}</p>
                  <p className="text-sm text-stone-500">{relation(selected.rp_plants)?.name ?? ""}{relation(selected.rp_plants)?.municipality ? ` · ${relation(selected.rp_plants)?.municipality}, N.L.` : ""}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="hidden text-xs font-semibold uppercase tracking-widest text-stone-500 md:block">Recluta Pronto · Connect HR</span>
                <button onClick={() => void share(selected.title)} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Compartir</button>
                <button onClick={() => setSelected(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold">✕ Cerrar</button>
              </div>
            </header>
            <section className="relative overflow-hidden" style={{ background: b.accent }}>
              {b.hero && <img src={b.hero} alt={company} className="absolute inset-0 h-full w-full object-cover opacity-70" />}
              <div className="absolute inset-0" style={{ background: `linear-gradient(90deg, ${b.accent}e6 0%, ${b.accent}99 45%, transparent 100%)` }} />
              <div className="relative px-6 py-14 md:px-12 md:py-20">
                <p className="mb-3 text-sm font-extrabold uppercase tracking-widest text-amber-300">
                  {selected.status === "active" ? "Vacante activa · Contratación inmediata" : selected.status === "suspended" ? "Vacante detenida hasta nuevo aviso" : labels[selected.status] ?? selected.status}
                </p>
                <h2 className="max-w-2xl text-5xl font-extrabold leading-none text-white md:text-7xl">{selected.title}</h2>
                <p className="mt-3 text-lg text-white/90">{company} · {relation(selected.rp_plants)?.municipality ?? "Nuevo León"}, N.L.</p>
                <div className="mt-8 inline-block rounded-2xl bg-[#c8102e] px-6 py-4 text-white shadow-xl">
                  <p className="text-sm font-bold uppercase tracking-wide">Sueldo semanal{selected.weekly_net != null ? " neto" : ""}</p>
                  <p className="text-5xl font-extrabold">{weekly(selected) == null ? "Por confirmar" : money.format(weekly(selected) as number)}</p>
                  <p className="text-sm opacity-90">{fmt(selected.daily_salary)} diarios{selected.salary_note ? ` · ${selected.salary_note}` : ""}</p>
                </div>
              </div>
            </section>
            {selected.status !== "active" && (
              <p className="bg-amber-100 px-6 py-4 text-center font-semibold text-amber-900">
                Reclutamiento detenido hasta nuevo aviso. Plazas por confirmar. No acudir a entrevistas ni puntos de reclutamiento sin confirmación.
              </p>
            )}
            <section className="grid grid-cols-2 divide-x border-b bg-white md:grid-cols-4">
              {[
                ["Edad", selected.age_min == null && selected.age_max == null ? "Por confirmar" : `${selected.age_min ?? "?"} a ${selected.age_max ?? "?"} años`],
                ["Escolaridad", selected.education ?? "Por confirmar"],
                ["Experiencia", selected.experience_months == null ? "Por confirmar" : selected.experience_months === 0 ? "Sin experiencia" : `Mín. ${selected.experience_months} meses`],
                ["Plazas", selected.reported_openings == null ? "Por confirmar" : `${selected.reported_openings} reportadas`],
              ].map(([k, v]) => (
                <div key={k} className="px-5 py-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-stone-500">{k}</p>
                  <p className="mt-1 font-bold text-stone-900">{String(v)}</p>
                </div>
              ))}
            </section>
            <div className="space-y-4 bg-stone-50 px-5 py-6 md:px-10">
              <Section title="Desglose de ingresos" value={{ diario: fmt(selected.daily_salary), base_semanal: fmt(selected.weekly_base), bruto_semanal: fmt(selected.weekly_gross), neto_semanal: fmt(selected.weekly_net), total_reportado: fmt(selected.weekly_reported_total) }} />
              <Section title="Perfil requerido" value={selected.profile_details} />
              <Section title="Horarios" value={selected.schedule_details} />
              <Section title="Compensación y bonos" value={selected.compensation_details} />
              <Section title="Prestaciones y beneficios" value={selected.benefits} />
              <Section title="Transporte y acceso" value={selected.transport_details} />
              <Section title="Documentos" value={selected.required_documents} />
              <Section title="Proceso de contratación" value={selected.hiring_steps} />
              <section className="rounded-xl border bg-white p-4">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-teal-800">Multimedia de la vacante</h3>
                {images.length === 0 ? <p className="text-sm text-stone-400">Sin imágenes registradas.</p> : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {images.map((a) => (
                      <figure key={a.storage_path + a.category} className="overflow-hidden rounded-xl border">
                        <img src={a.url} alt={a.title} className="max-h-[520px] w-full object-contain bg-stone-100" loading="lazy" />
                        <figcaption className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                          <span className="truncate">{a.title}</span>
                          <span className="flex shrink-0 gap-2">
                            <a href={a.url} target="_blank" rel="noreferrer" className="font-semibold text-teal-800">Ver</a>
                            <button onClick={() => void share(a.title, a.url)} className="font-semibold text-emerald-700">Compartir</button>
                          </span>
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </section>
              <section className="rounded-xl border bg-white p-4">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-teal-800">Croquis y rutas en PDF</h3>
                {pdfs.length === 0 ? <p className="text-sm text-stone-400">Sin PDF registrado.</p> : (
                  <div className="space-y-4">
                    {pdfs.map((a) => (
                      <div key={a.storage_path + a.category}>
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <a href={a.url} target="_blank" rel="noreferrer" className="rounded-lg bg-[#c8102e] px-5 py-3 font-bold text-white shadow">
                            📄 Ver croquis / rutas PDF
                          </a>
                          <button onClick={() => void share(a.title, a.url)} className="rounded-lg bg-emerald-600 px-5 py-3 font-bold text-white shadow">Compartir PDF</button>
                          <span className="text-sm text-stone-500">{a.title}</span>
                        </div>
                        <iframe title={a.title} src={a.url} className="h-[560px] w-full rounded-xl border bg-stone-100" />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
        );
      })()}
    </main>
  );
}

export const VacanciesPage = () => (
  <CanAccess resource="rp_jobs" action="list">
    <VacanciesContent />
  </CanAccess>
);
