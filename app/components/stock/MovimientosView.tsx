"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { XIcon } from "lucide-react";
import { apiFetch } from "@/app/lib/api";
import {
  TIPO_MOVIMIENTO_LABELS,
  type ArticuloStock,
  type MovimientoStock,
  type TipoMovimiento,
} from "@/app/lib/stock";
import TablePaginationBar from "@/app/components/TablePaginationBar";
import ArticuloPicker from "@/app/components/stock/ArticuloPicker";
import MovimientoDialog from "@/app/components/stock/MovimientoDialog";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type ApiResponse = {
  items: MovimientoStock[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

const PAGE_SIZES = [50, 100, 200] as const;

const TIPO_ITEMS: Record<string, string> = {
  "": "Todos",
  entrada: "Entrada",
  salida: "Salida",
  ajuste: "Ajuste",
};

const dateTimeFormatter = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
});

// Formato del delta: el signo es la información principal de la fila, así que
// va explícito y con color, no solo el número.
function DeltaCell({ delta }: { delta: number }) {
  const clase =
    delta > 0
      ? "text-emerald-600 dark:text-emerald-400"
      : delta < 0
        ? "text-destructive"
        : "text-muted-foreground";
  return <span className={cn("font-medium", clase)}>{delta > 0 ? `+${delta}` : String(delta)}</span>;
}

// Feed global de movimientos de todos los artículos. No usa useTablaRecurso:
// no tiene filtros por columna, ni selección de filas, ni papelera.
export default function MovimientosView({ planillaInicial = null }: { planillaInicial?: number | null }) {
  const router = useRouter();
  const [articulo, setArticulo] = useState<ArticuloStock | null>(null);
  const [tipo, setTipo] = useState<TipoMovimiento | "">("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [planillaId, setPlanillaId] = useState<number | null>(planillaInicial);

  // La URL manda: si ?planilla= cambia estando acá, el filtro la sigue (ajuste
  // durante el render, no un efecto). Filtrar desde una fila actualiza el
  // estado y la URL a la vez, así que ese cambio no se pisa.
  const [planillaInicialPrev, setPlanillaInicialPrev] = useState(planillaInicial);
  if (planillaInicial !== planillaInicialPrev) {
    setPlanillaInicialPrev(planillaInicial);
    setPlanillaId(planillaInicial);
  }

  // router.replace (no push) para que reload y "atrás" no acumulen entradas.
  function filtrarPorPlanilla(id: number | null) {
    setPlanillaId(id);
    router.replace(id === null ? "/stock?tab=movimientos" : `/stock?tab=movimientos&planilla=${id}`);
  }

  // Cualquier cambio de filtro vuelve a página 1. Ajuste de estado durante el
  // render, no un efecto (ver useTablaRecurso, mismo criterio).
  const filtroKey = `${articulo?.id ?? ""}|${planillaId ?? ""}|${tipo}|${desde}|${hasta}|${pageSize}`;
  const [prevFiltroKey, setPrevFiltroKey] = useState(filtroKey);
  if (filtroKey !== prevFiltroKey) {
    setPrevFiltroKey(filtroKey);
    setPage(1);
  }

  const hayFiltrosActivos = Boolean(articulo || planillaId !== null || tipo || desde || hasta);

  function limpiarFiltros() {
    setArticulo(null);
    setTipo("");
    setDesde("");
    setHasta("");
    if (planillaId !== null) filtrarPorPlanilla(null);
  }

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (articulo) params.set("articuloId", String(articulo.id));
    if (planillaId !== null) params.set("planillaId", String(planillaId));
    if (tipo) params.set("tipo", tipo);
    if (desde) params.set("desde", desde);
    if (hasta) params.set("hasta", hasta);
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));

    async function load() {
      setLoading(true);
      try {
        const json = await apiFetch<ApiResponse>(`/api/stock/movimientos?${params.toString()}`);
        if (active) setData(json);
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [articulo, planillaId, tipo, desde, hasta, page, pageSize, reloadTick]);

  const rangoResultados = data
    ? data.total === 0
      ? "Sin movimientos"
      : `${(data.page - 1) * data.pageSize + 1}–${Math.min(data.page * data.pageSize, data.total)} de ${data.total.toLocaleString("es-AR")}`
    : "";

  return (
    <>
      <section className="mb-4 flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1 text-sm">
            <Label className="text-zinc-600 dark:text-zinc-400">Artículo</Label>
            <ArticuloPicker elegido={articulo} onChange={setArticulo} incluirOpcionTodos placeholder="Todos los artículos" />
          </div>

          <div className="flex flex-col gap-1 text-sm">
            <Label className="text-zinc-600 dark:text-zinc-400">Tipo</Label>
            <Select
              items={TIPO_ITEMS}
              value={tipo}
              onValueChange={(v) => setTipo(v as TipoMovimiento | "")}
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(TIPO_ITEMS).map(([value, label]) => (
                  <SelectItem key={value || "todos"} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1 text-sm">
            <Label htmlFor="mov-desde" className="text-zinc-600 dark:text-zinc-400">
              Desde
            </Label>
            <Input
              id="mov-desde"
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className="w-40"
            />
          </div>

          <div className="flex flex-col gap-1 text-sm">
            <Label htmlFor="mov-hasta" className="text-zinc-600 dark:text-zinc-400">
              Hasta
            </Label>
            <Input
              id="mov-hasta"
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              className="w-40"
            />
          </div>

          {planillaId !== null && (
            <Button variant="secondary" onClick={() => filtrarPorPlanilla(null)} aria-label={`Quitar filtro de la planilla #${planillaId}`}>
              Planilla #{planillaId}
              <XIcon data-icon="inline-end" />
            </Button>
          )}

          {hayFiltrosActivos && (
            <Button variant="outline" onClick={limpiarFiltros}>
              Limpiar filtros
            </Button>
          )}

          {/* Registrar desde acá además de desde la fila en Artículos: esta
              es la pestaña a la que se entra pensando "quiero anotar un
              movimiento", y sin este botón era solo de lectura. */}
          <div className="ml-auto">
            <MovimientoDialog
              articulo={null}
              variant="boton"
              onRegistrado={() => setReloadTick((t) => t + 1)}
            />
          </div>
        </div>
      </section>

      {planillaId !== null && data?.items[0]?.planilla?.nota && (
        <p className="mb-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
          <span className="font-medium">Nota de la planilla:</span> {data.items[0].planilla.nota}
        </p>
      )}

      <TablePaginationBar
        loading={loading}
        data={data}
        rangoResultados={rangoResultados}
        pageSizeOptions={PAGE_SIZES}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        className="mb-2"
      />

      <div className="rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <Table>
          <TableHeader>
            <TableRow className="text-xs uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              <TableHead className="w-40">Fecha</TableHead>
              <TableHead>Artículo</TableHead>
              <TableHead className="w-28">Tipo</TableHead>
              <TableHead className="w-24 text-right">Cambio</TableHead>
              <TableHead className="w-28 text-right">Resultante</TableHead>
              <TableHead>Motivo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-zinc-500 dark:text-zinc-400">
                  Cargando…
                </TableCell>
              </TableRow>
            ) : !data || data.items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-zinc-500 dark:text-zinc-400">
                  {hayFiltrosActivos
                    ? "Ningún movimiento coincide con los filtros."
                    : "Todavía no se registraron movimientos."}
                </TableCell>
              </TableRow>
            ) : (
              data.items.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="text-xs text-zinc-600 dark:text-zinc-400">
                    {dateTimeFormatter.format(new Date(m.createdAt))}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <span className="text-zinc-900 dark:text-zinc-100">
                      {m.articulo?.marca} <span className="font-mono text-xs">{m.articulo?.codigo}</span>
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {m.articulo?.descripcion}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">{TIPO_MOVIMIENTO_LABELS[m.tipo]}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <DeltaCell delta={m.delta} />
                  </TableCell>
                  <TableCell className="text-right">
                    <span
                      className={
                        m.cantidadResultante < 0
                          ? "font-medium text-destructive"
                          : "text-zinc-900 dark:text-zinc-100"
                      }
                    >
                      {m.cantidadResultante}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-normal text-zinc-700 dark:text-zinc-300">
                    {m.motivo ?? "—"}
                    {m.planillaId !== null && (
                      <Badge
                        variant="outline"
                        className="ml-2 cursor-pointer hover:bg-muted"
                        render={<button type="button" onClick={() => filtrarPorPlanilla(m.planillaId)} />}
                      >
                        Planilla #{m.planillaId}
                      </Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
