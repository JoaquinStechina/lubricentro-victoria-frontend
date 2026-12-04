"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { apiFetch } from "@/app/lib/api";
import {
  borradorVacio,
  borrarBorrador,
  formatearBorrador,
  guardarBorrador,
  idAlAzar,
  leerBorrador,
  motivoPorDefecto,
  type BorradorPlanilla,
  type RenglonBorrador,
} from "@/app/lib/planilla";
import type { ArticuloStock, TipoRenglon } from "@/app/lib/stock";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import BuscadorArticulo from "./BuscadorArticulo";
import RenglonFila from "./RenglonFila";

// Borrador como store externo (mismo criterio que useColumnPrefs): el render
// de servidor no tiene localStorage, así que getServerSnapshot devuelve un
// borrador vacío fijo para el primer paint y, ya en el cliente, React pasa
// solo al valor leído de localStorage, sin useEffect+setState. El cache en
// memoria mantiene estable la referencia que pide useSyncExternalStore.
let cache: BorradorPlanilla | null = null;
let serverSnapshot: BorradorPlanilla | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): BorradorPlanilla {
  if (!cache) cache = leerBorrador() ?? borradorVacio();
  return cache;
}

function getServerSnapshot(): BorradorPlanilla {
  if (!serverSnapshot) serverSnapshot = borradorVacio();
  return serverSnapshot;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitir(next: BorradorPlanilla) {
  cache = next;
  listeners.forEach((l) => l());
}

// Cada cambio del usuario pasa por acá: guarda en localStorage desde el
// handler (no desde un efecto) y avisa a los suscriptores.
function actualizar(cambiar: (b: BorradorPlanilla) => BorradorPlanilla) {
  const next = cambiar(getSnapshot());
  guardarBorrador(next);
  emitir(next);
}

type PaginaStock = { items: ArticuloStock[]; totalPages: number };

export default function PlanillaView() {
  const borrador = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [articulos, setArticulos] = useState<ArticuloStock[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const buscadorRef = useRef<HTMLInputElement | null>(null);
  const cantidadRefs = useRef(new Map<string, HTMLInputElement>());
  const enfocarUid = useRef<string | null>(null);

  // Trae los artículos página por página y los va mostrando a medida que
  // llegan: si falla la página 2, la 1 no se pierde. `cancelado` evita pisar
  // el estado de una carga vieja (desmontaje o reintento).
  const cargarArticulos = useCallback(async (cancelado: () => boolean) => {
    try {
      let pagina = 1;
      let totalPages = 1;
      do {
        const json = await apiFetch<PaginaStock>(`/api/stock?pageSize=500&page=${pagina}`);
        if (cancelado()) return;
        // `actual` y no `pagina`: el updater puede correr después del pagina++.
        const actual = pagina;
        setArticulos((prev) => (actual === 1 ? json.items : [...prev, ...json.items]));
        totalPages = json.totalPages;
        pagina++;
      } while (pagina <= totalPages);
    } catch (err) {
      if (!cancelado()) setErrorCarga(err instanceof Error ? err.message : "No se pudieron cargar los artículos");
    } finally {
      if (!cancelado()) setCargando(false);
    }
  }, []);

  const cargaVigente = useRef(0);

  const invalidarCarga = useCallback(() => {
    cargaVigente.current++;
  }, []);

  useEffect(() => {
    const id = ++cargaVigente.current;
    cargarArticulos(() => cargaVigente.current !== id);
    return invalidarCarga;
  }, [cargarArticulos, invalidarCarga]);

  function reintentar() {
    const id = ++cargaVigente.current;
    setErrorCarga(null);
    setCargando(true);
    cargarArticulos(() => cargaVigente.current !== id);
  }

  const registrarCantidad = useCallback((uid: string, el: HTMLInputElement | null) => {
    if (!el) {
      cantidadRefs.current.delete(uid);
      return;
    }
    cantidadRefs.current.set(uid, el);
    // Renglón recién agregado: el foco va a su cantidad apenas se monta.
    if (enfocarUid.current === uid) {
      enfocarUid.current = null;
      el.focus();
    }
  }, []);

  function agregarRenglon(articulo: ArticuloStock) {
    const ultimo = borrador.renglones[borrador.renglones.length - 1];
    const tipo: TipoRenglon = ultimo ? ultimo.tipo : "salida";
    const nuevo: RenglonBorrador = {
      uid: idAlAzar(),
      articulo: { id: articulo.id, marca: articulo.marca, codigo: articulo.codigo, descripcion: articulo.descripcion },
      tipo,
      cantidad: "",
      motivo: motivoPorDefecto(tipo),
    };
    enfocarUid.current = nuevo.uid;
    actualizar((b) => ({ ...b, renglones: [...b.renglones, nuevo] }));
  }

  function cambiarRenglon(uid: string, cambios: Partial<Omit<RenglonBorrador, "uid" | "articulo">>) {
    actualizar((b) => ({
      ...b,
      renglones: b.renglones.map((r) => (r.uid === uid ? { ...r, ...cambios } : r)),
    }));
  }

  function quitarRenglon(uid: string) {
    actualizar((b) => ({ ...b, renglones: b.renglones.filter((r) => r.uid !== uid) }));
  }

  function descartar() {
    borrarBorrador();
    emitir(borradorVacio());
    setConfirmando(false);
    buscadorRef.current?.focus();
  }

  const hayAlgo = borrador.renglones.length > 0 || borrador.nota.trim() !== "";
  const fechaBorrador = borrador.actualizadoEn ? formatearBorrador(borrador.actualizadoEn) : "";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          {fechaBorrador ? `Borrador del ${fechaBorrador}` : "Sin borrador"}
        </p>
        <Button type="button" variant="outline" disabled={!hayAlgo} onClick={() => setConfirmando(true)}>
          Descartar
        </Button>
      </div>

      <BuscadorArticulo
        articulos={articulos}
        cargando={cargando}
        error={errorCarga}
        onElegir={agregarRenglon}
        inputRef={buscadorRef}
      />
      {errorCarga && (
        <div className="flex items-center gap-3">
          <p className="text-sm text-destructive">{errorCarga}</p>
          <Button type="button" variant="outline" size="sm" onClick={reintentar}>
            Reintentar
          </Button>
        </div>
      )}

      {borrador.renglones.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Buscá un artículo, elegilo con Enter y escribí la cantidad. Cada renglón queda guardado en el borrador.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Artículo</TableHead>
              <TableHead>Movimiento</TableHead>
              <TableHead>Cantidad</TableHead>
              <TableHead>Motivo</TableHead>
              <TableHead>Stock</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {borrador.renglones.map((r) => (
              <RenglonFila
                key={r.uid}
                renglon={r}
                onCambiar={cambiarRenglon}
                onQuitar={quitarRenglon}
                onEnterCantidad={() => buscadorRef.current?.focus()}
                registrarCantidad={registrarCantidad}
              />
            ))}
          </TableBody>
        </Table>
      )}

      <div className="flex max-w-xl flex-col gap-1.5">
        <Label htmlFor="planilla-nota">Nota (opcional)</Label>
        <Input
          id="planilla-nota"
          value={borrador.nota}
          onChange={(e) => {
            const nota = e.target.value;
            actualizar((b) => ({ ...b, nota }));
          }}
        />
      </div>

      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Descartar el borrador?</DialogTitle>
            <DialogDescription>
              Se borran los renglones y la nota que cargaste. No se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={descartar}>
              Descartar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
