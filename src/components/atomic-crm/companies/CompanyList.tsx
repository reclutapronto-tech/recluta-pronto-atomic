import { useGetIdentity, useListContext, useTranslate } from "ra-core";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { CreateButton } from "@/components/admin/create-button";
import { ExportButton } from "@/components/admin/export-button";
import { List } from "@/components/admin/list";
import { ListPagination } from "@/components/admin/list-pagination";
import { SortButton } from "@/components/admin/sort-button";
import { DataImportButton } from "../dataImport/DataImportButton";
import { TopToolbar } from "../layout/TopToolbar";
import { getSupabaseClient } from "../providers/supabase/supabase";
import { CompanyEmpty } from "./CompanyEmpty";
import { CompanyListFilter } from "./CompanyListFilter";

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

function CompanyGrid() {
  const { data } = useListContext();
  const { data: extra } = useQuery({
    queryKey: ["rp-company-counts"],
    queryFn: async () => {
      const client = getSupabaseClient();
      const [jobs, plants] = await Promise.all([
        client.from("rp_jobs").select("company_id,status"),
        client.from("rp_plant_companies").select("company_id,rp_plants(municipality)"),
      ]);
      const active = new Map<number, number>();
      for (const j of jobs.data ?? []) if (j.status === "active") active.set(j.company_id, (active.get(j.company_id) ?? 0) + 1);
      const plantCount = new Map<number, number>();
      const municipality = new Map<number, string>();
      for (const p of (plants.data ?? []) as any[]) {
        plantCount.set(p.company_id, (plantCount.get(p.company_id) ?? 0) + 1);
        const m = Array.isArray(p.rp_plants) ? p.rp_plants[0]?.municipality : p.rp_plants?.municipality;
        if (m && !municipality.has(p.company_id)) municipality.set(p.company_id, m);
      }
      return { active, plantCount, municipality };
    },
  });
  return (
    <div>
      <p className="mb-3 text-sm text-stone-500">{data?.length ?? 0} empresas registradas</p>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(data ?? []).map((c: any, i: number) => {
          const act = extra?.active.get(c.id) ?? 0;
          const plants = extra?.plantCount.get(c.id) ?? 0;
          const mun = extra?.municipality.get(c.id);
          return (
            <article key={c.id} className="rounded-2xl border bg-white p-5 shadow-sm" style={{ borderTop: `5px solid ${brand(String(c.name)).accent}` }}>
              <div className="mb-2 flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  {brand(String(c.name)).logo ? <img src={brand(String(c.name)).logo} alt={c.name} className="h-12 w-16 rounded-lg border bg-white object-contain p-1" /> : <span className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-200 text-lg font-bold">{String(c.name ?? "?").charAt(0)}</span>}
                  <div>
                    <h2 className="font-bold text-stone-900">{c.name}</h2>
                    <p className="text-sm text-stone-500">{c.sector ?? "Sector por confirmar"}{mun ? ` · ${mun}, N.L.` : ""}</p>
                  </div>
                </div>
                <span className={`rounded-full px-2 py-1 text-xs font-semibold ${act ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-500"}`}>{act ? `${act} activa${act > 1 ? "s" : ""}` : "Sin vacantes"}</span>
              </div>
              <p className="mb-3 text-sm text-stone-600">🏭 {plants} planta{plants === 1 ? "" : "s"} &nbsp; 💼 Vacantes: {act} activa{act === 1 ? "" : "s"}</p>
              <div className="border-t pt-3 text-right"><Link to={`/companies/${c.id}/show`} className="text-sm font-semibold text-teal-800">Ver empresa →</Link></div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
export const CompanyList = () => {
  const { identity } = useGetIdentity();
  if (!identity) return null;
  return (
    <List title={false} perPage={25} sort={{ field: "name", order: "ASC" }} actions={<CompanyListActions />} pagination={<ListPagination rowsPerPageOptions={[10, 25, 50, 100]} />}>
      <CompanyListLayout />
    </List>
  );
};
const CompanyListLayout = () => {
  const { data, isPending, filterValues } = useListContext();
  const hasFilters = filterValues && Object.keys(filterValues).length > 0;
  if (isPending) return null;
  if (!data?.length && !hasFilters) return <CompanyEmpty />;
  return (
    <div className="flex w-full flex-row gap-8">
      <CompanyListFilter />
      <div className="flex flex-1 flex-col gap-4"><CompanyGrid /></div>
    </div>
  );
};
const CompanyListActions = () => {
  const translate = useTranslate();
  return (
    <TopToolbar>
      <SortButton fields={["name", "created_at", "nb_contacts"]} />
      <DataImportButton resource="companies" />
      <ExportButton />
      <CreateButton label={translate("resources.companies.action.new", { _: "New Company" })} />
    </TopToolbar>
  );
};
