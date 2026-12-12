import { useState } from "react";
import { CanAccess, useGetIdentity } from "ra-core";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "../providers/supabase/supabase";

const statuses = [
  ["active", "Activa"],
  ["pending_validation", "Pendiente de validación"],
  ["suspended", "Suspendida"],
  ["closed", "Cerrada"],
  ["historical", "Histórica"],
] as const;
const labels: Record<string, string> = Object.fromEntries(statuses);
const money = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});
const pageSize = 20;

type Asset = { job_id:number; title:string; category:string; storage_path:string; mime_type:string; url?:string };
type Relation = { name?: string | null; municipality?: string | null };
type Job = {
  id: number;
  title: string;
  status: string;
  category: string | null;
  daily_salary: number | null;
  weekly_base: number | null;
  weekly_gross: number | null;
  weekly_net: number | null;
  weekly_reported_total: number | null;
  salary_note: string | null;
  education: string | null;
  experience_months: number | null;
  reported_openings: number | null;
  openings_reported_on: string | null;
  last_confirmed_on: string | null;
  companies: Relation | Relation[] | null;
  rp_plants: Relation | Relation[] | null;
};
const relation = (value: Relation | Relation[] | null) =>
  Array.isArray(value) ? value[0] : value;
const formatMoney = (value: number | null) =>
  value == null ? "No confirmado" : money.format(value);

function VacanciesContent() {
  const { identity } = useGetIdentity();
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const { data, isPending, isError, refetch, isFetching } = useQuery({
    queryKey: ["rp-vacancies", identity?.id, status, search, page],
    enabled: !!identity,
    meta: { persist: false },
    staleTime: 0,
    queryFn: async () => {
      // Existing Supabase client; the database enforces administrator-only RLS.
      const client = getSupabaseClient();
      const { data: auth, error: authError } = await client.auth.getUser();
      if (authError || !auth.user) throw new Error("Sesión no válida");
      const { data: staff, error: staffError } = await client
        .from("sales")
        .select("administrator,disabled")
        .eq("user_id", auth.user.id)
        .single();
      if (staffError || !staff || staff.disabled)
        throw new Error("Acceso no autorizado");
      let query = client
        .from("rp_jobs")
        .select(
          "id,title,status,category,daily_salary,weekly_base,weekly_gross,weekly_net,weekly_reported_total,salary_note,education,experience_months,reported_openings,openings_reported_on,last_confirmed_on,companies(name),rp_plants(name,municipality)",
          { count: "exact" },
        )
        .order("title")
        .order("id");
      if (status) query = query.eq("status", status);
      if (search.trim()) query = query.ilike("title", `%${search.trim()}%`);
      const result = await query.range(
        page * pageSize,
        (page + 1) * pageSize - 1,
      );
      if (result.error)
        throw new Error("No se pudo consultar el catálogo de vacantes", {
          cause: result.error,
        });
      const jobs = (result.data ?? []) as unknown as Job[];
      let assets: Asset[] = [];
      if (jobs.length) {
        const { data: assetRows } = await client
          .from("rp_job_assets")
          .select("job_id,title,category,storage_path,mime_type")
          .in("job_id", jobs.map((j) => j.id))
          .eq("approval_status", "approved")
          .eq("active", true);
        assets = (assetRows ?? []) as Asset[];
        const paths = [...new Set(assets.map((a) => a.storage_path))];
        if (paths.length) {
          const { data: signed } = await client.storage
            .from("rp-vacantes-privado")
            .createSignedUrls(paths, 3600);
          const urlByPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
          assets = assets.map((a) => ({ ...a, url: urlByPath.get(a.storage_path) ?? undefined }));
        }
      }
      return { jobs, total: result.count ?? 0, assets };
    },
  });
  return (
    <main className="mx-auto max-w-screen-xl space-y-4 p-4 pb-24 md:pb-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Vacantes</h1>
          <p className="text-sm text-muted-foreground">
            Catálogo industrial · empresas actualizadas a diario
          </p>
        </div>
        <Button
          variant="outline"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          Actualizar
        </Button>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Buscar puesto
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
            className="h-10 rounded-md border bg-background px-3"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Estado
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(0);
            }}
            className="h-10 rounded-md border bg-background px-3"
          >
            <option value="">Todos</option>
            {statuses.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {isPending ? (
        <p role="status">Consultando vacantes…</p>
      ) : isError ? (
        <Card>
          <CardContent className="py-5" role="alert">
            No se pudo consultar el catálogo. Verifica la sesión y la migración
            autorizada.{" "}
            <Button variant="outline" onClick={() => void refetch()}>
              Reintentar
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {data?.total ?? 0} vacantes
          </p>
          {!data?.jobs.length && (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                No hay vacantes registradas que coincidan con la consulta.
              </CardContent>
            </Card>
          )}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data?.jobs.map((job) => (
              <Card key={job.id}>
                <CardHeader>
                  <p className="text-sm text-muted-foreground">
                    {relation(job.companies)?.name ?? "Empresa no disponible"}
                  </p>
                  <CardTitle>{job.title}</CardTitle>
                  <p className="text-sm">
                    {labels[job.status] ?? "Estado no reconocido"}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p>
                    {relation(job.rp_plants)?.name ?? "Planta no confirmada"}{" "}
                    {relation(job.rp_plants)?.municipality ?? ""}
                  </p>
                  <dl className="grid grid-cols-2 gap-2">
                    <dt>Sueldo diario</dt>
                    <dd>{formatMoney(job.daily_salary)}</dd>
                    <dt>Base semanal</dt>
                    <dd>{formatMoney(job.weekly_base)}</dd>
                    <dt>Bruto semanal</dt>
                    <dd>{formatMoney(job.weekly_gross)}</dd>
                    <dt>Neto semanal</dt>
                    <dd>{formatMoney(job.weekly_net)}</dd>
                    <dt>Total reportado</dt>
                    <dd>{formatMoney(job.weekly_reported_total)}</dd>
                    <dt>Escolaridad</dt>
                    <dd>{job.education ?? "No confirmada"}</dd>
                    <dt>Experiencia (meses)</dt>
                    <dd>{job.experience_months ?? "No confirmada"}</dd>
                    <dt>Última confirmación</dt>
                    <dd>{job.last_confirmed_on ?? "Pendiente"}</dd>
                    <dt>Plazas reportadas</dt>
                    <dd>{job.reported_openings ?? "No confirmadas"}</dd>
                    <dt>Fecha del reporte</dt>
                    <dd>{job.openings_reported_on ?? "Pendiente"}</dd>
                  </dl>
                  {job.reported_openings != null && (
                    <p className="text-muted-foreground">
                      Cantidad histórica reportada; reconfirmar disponibilidad.
                    </p>
                  )}
                  {job.salary_note && (
                    <p className="text-muted-foreground">{job.salary_note}</p>
                  )}
                  <div className="space-y-2">
                    <p className="font-medium">Multimedia</p>
                    {(data?.assets ?? []).filter((a) => a.job_id === job.id).length === 0 ? (
                      <p className="text-muted-foreground">Sin multimedia registrada.</p>
                    ) : (
                      <ul className="space-y-1">
                        {(data?.assets ?? [])
                          .filter((a) => a.job_id === job.id)
                          .map((a) => (
                            <li key={a.storage_path + a.category}>
                              {a.url ? (
                                <a className="underline" href={a.url} target="_blank" rel="noreferrer">
                                  {a.title}
                                </a>
                              ) : (
                                a.title
                              )}
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              disabled={(page + 1) * pageSize >= (data?.total ?? 0)}
              onClick={() => setPage((p) => p + 1)}
            >
              Siguiente
            </Button>
          </div>
        </>
      )}
    </main>
  );
}

export const VacanciesPage = () => (
  <CanAccess resource="rp_jobs" action="list">
    <VacanciesContent />
  </CanAccess>
);
