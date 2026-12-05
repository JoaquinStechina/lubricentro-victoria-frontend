"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/app/lib/api";
import {
  borradorVacio,
  borrarBorrador,
  claveRenglones,
  confirmarPlanilla,
  formatearBorrador,
  guardarBorrador,
  idAlAzar,
  leerBorrador,
  motivoPorDefecto,
  previsualizarPlanilla,
  textoResumen,
  type BorradorPlanilla,
  type RenglonBorrador,
} from "@/app/lib/planilla";
import { SesionVencida } from "@/app/lib/sesion";
import type { ArticuloStock, PlanillaStock, RenglonPrevisto, TipoRenglon, VistaPreviaPlanilla } from "@/app/lib/stock";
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
import ConfirmarPlanillaDialog from "./ConfirmarPlanillaDialog";
import RenglonFila from "./RenglonFila";
import { useVistaPreviaPlanilla } from "./useVistaPreviaPlanilla";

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

// Cada cambio del borrador (del usuario o de la traba) pasa por acá: guarda
// en localStorage desde el handler (no desde un efecto) y avisa a los
// suscriptores.
function actualizar(cambiar: (b: BorradorPlanilla) => BorradorPlanilla) {
  const next = cambiar(getSnapshot());
  guardarBorrador(next);
  emitir(next);
}

// Lo que edita el usuario. Con la planilla trabada no se toca nada: la
// interfaz ya está deshabilitada, y esto cubre lo que se escape.
function editar(cambiar: (b: BorradorPlanilla) => BorradorPlanilla): boolean {
  if (getSnapshot().enviando) return false;
  actualizar(cambiar);
  return true;
}

// Una respuesta definitiva (no se grabó): la planilla vuelve a ser editable.
function destrabar() {
  if (getSnapshot().enviando) actualizar((b) => ({ ...b, enviando: false }));
}

function mensajeDeError(err: unknown): string {
  // fetch rechazado: apiFetch deja pasar el TypeError («Failed to fetch»).
  if (err instanceof TypeError) return "No se pudo conectar con el servidor. Revisá tu conexión e intentá de nuevo.";
  return err instanceof Error ? err.message : "Error desconocido.";
}

type PaginaStock = { items: ArticuloStock[]; totalPages: number };

type Aviso = { tipo: "error"; texto: string } | { tipo: "conflicto"; planilla: PlanillaStock };

const urlPlanilla = (id: number) => `/stock?tab=movimientos&planilla=${id}`;

export default function PlanillaView() {
  const router = useRouter();
  const borrador = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const vistaPrevia = useVistaPreviaPlanilla(borrador, getSnapshot);
  const [articulos, setArticulos] = useState<ArticuloStock[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [descartando, setDescartando] = useState(false);
  // Confirmar: la vista previa nueva que resume el diálogo (se conserva al
  // cerrarlo, por la animación), si está abierto, y si hay un POST en vuelo.
  const [resumenDialogo, setResumenDialogo] = useState<VistaPreviaPlanilla | null>(null);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const [preparando, setPreparando] = useState(false);
  const [enviandoPost, setEnviandoPost] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [grabada, setGrabada] = useState<PlanillaStock | null>(null);
  // Freno a un doble clic dentro del mismo tick (el estado llega en el render siguiente).
  const postEnCurso = useRef(false);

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
      if (!cancelado()) setErrorCarga(mensajeDeError(err));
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

  // Un cambio del usuario deja viejo el mensaje de error del último intento
  // (el de conflicto no: la clave ya está usada aunque se edite).
  function editarYOlvidarError(cambiar: (b: BorradorPlanilla) => BorradorPlanilla): boolean {
    const hecho = editar(cambiar);
    if (hecho) setAviso((a) => (a?.tipo === "conflicto" ? a : null));
    return hecho;
  }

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
    if (!editarYOlvidarError((b) => ({ ...b, renglones: [...b.renglones, nuevo] }))) enfocarUid.current = null;
  }

  function cambiarRenglon(uid: string, cambios: Partial<Omit<RenglonBorrador, "uid" | "articulo">>) {
    editarYOlvidarError((b) => ({
      ...b,
      renglones: b.renglones.map((r) => (r.uid === uid ? { ...r, ...cambios } : r)),
    }));
  }

  function quitarRenglon(uid: string) {
    editarYOlvidarError((b) => ({ ...b, renglones: b.renglones.filter((r) => r.uid !== uid) }));
  }

  function descartar() {
    if (getSnapshot().enviando) return;
    borrarBorrador();
    emitir(borradorVacio());
    setDescartando(false);
    setAviso(null);
    buscadorRef.current?.focus();
  }

  // «Confirmar planilla (N)»: pide una vista previa nueva. Con errores no abre
  // el diálogo (quedan marcados en sus renglones); sin errores, abre el
  // diálogo con su resumen.
  async function prepararConfirmacion() {
    const b = getSnapshot();
    if (preparando || postEnCurso.current || b.enviando || b.renglones.length === 0) return;
    const clave = claveRenglones(b);
    setAviso(null);
    setPreparando(true);
    try {
      const vista = await previsualizarPlanilla(b);
      // Si los renglones cambiaron mientras tanto, esta vista ya no los
      // describe: no se anota ni se abre nada y hay que volver a confirmar.
      if (claveRenglones(getSnapshot()) !== clave) return;
      vistaPrevia.anotarVista(clave, vista);
      if (vista.errores.length > 0) {
        setAviso({ tipo: "error", texto: "Hay renglones con errores: corregilos o quitalos antes de confirmar." });
        return;
      }
      setResumenDialogo(vista);
      setDialogoAbierto(true);
    } catch (err) {
      if (err instanceof SesionVencida) return;
      setAviso({ tipo: "error", texto: `No se pudo calcular la vista previa. ${mensajeDeError(err)}` });
    } finally {
      setPreparando(false);
    }
  }

  // Confirmar desde el diálogo y «Reintentar» con la planilla trabada. La
  // traba se escribe en localStorage ANTES del POST: si la respuesta se pierde
  // (o se cierra la pestaña en el medio), al volver la planilla sigue trabada
  // y solo ofrece reintentar, con la misma clave y el mismo contenido.
  async function enviar() {
    if (postEnCurso.current) return;
    const actual = getSnapshot();
    if (actual.renglones.length === 0) return;
    postEnCurso.current = true;
    setEnviandoPost(true);
    setAviso(null);

    // Reintento: la traba viene de un envío anterior cuyo resultado no se sabe.
    const eraReintento = actual.enviando;
    let b = actual;
    if (!eraReintento) {
      b = { ...actual, enviando: true };
      guardarBorrador(b);
      emitir(b);
    }

    try {
      const r = await confirmarPlanilla(b);
      // Destrabar en un reintento solo vale con una respuesta que decide
      // también sobre el envío anterior, con la misma clave y el mismo
      // contenido: 400, 409 o los demás 4xx de este backend (origen, cuerpo
      // mal formado o demasiado grande), que dependen del pedido y no del
      // momento, así que el envío anterior recibió lo mismo. El 401 depende
      // del momento (la sesión vence): ver el catch.
      switch (r.tipo) {
        case "grabada":
          borrarBorrador();
          emitir(borradorVacio());
          setGrabada(r.planilla);
          router.push(urlPlanilla(r.planilla.id));
          break;
        case "sin_respuesta":
          // No se sabe si se grabó: la traba sigue (enviando: true).
          setAviso({ tipo: "error", texto: "No hubo respuesta del servidor." });
          break;
        case "errores":
          destrabar();
          if (r.errores.length > 0) vistaPrevia.anotarErrores(claveRenglones(b), r.errores);
          setAviso({ tipo: "error", texto: r.mensaje });
          break;
        case "conflicto":
          destrabar();
          setAviso({ tipo: "conflicto", planilla: r.planilla });
          break;
        case "error":
          destrabar();
          setAviso({ tipo: "error", texto: r.mensaje });
          break;
      }
    } catch (err) {
      // confirmarPlanilla solo lanza SesionVencida. El 401 lo da el control
      // de acceso antes de llegar a la ruta: prueba que ESTE pedido no grabó
      // nada, pero no dice nada de un envío anterior. Por eso destraba solo
      // si era el primer envío; en un reintento la traba sigue y, al volver a
      // entrar, la planilla ofrece «Reintentar» otra vez. Cualquier otra
      // excepción deja la traba como está.
      if (err instanceof SesionVencida && !eraReintento) destrabar();
    } finally {
      postEnCurso.current = false;
      setEnviandoPost(false);
      setDialogoAbierto(false);
    }
  }

  const bloqueada = borrador.enviando;
  const hayAlgo = borrador.renglones.length > 0 || borrador.nota.trim() !== "";
  const fechaBorrador = borrador.actualizadoEn ? formatearBorrador(borrador.actualizadoEn) : "";

  const previsiones = new Map<number, RenglonPrevisto>();
  for (const p of vistaPrevia.vista?.renglones ?? []) previsiones.set(p.indice, p);
  const errores = new Map<number, string>();
  for (const e of vistaPrevia.errores) {
    const previo = errores.get(e.indice);
    errores.set(e.indice, previo ? `${previo} ${e.mensaje}` : e.mensaje);
  }

  let resumen: string | null = null;
  if (vistaPrevia.vista) resumen = textoResumen(vistaPrevia.vista);
  else if (vistaPrevia.calculando) resumen = "Calculando…";
  else if (vistaPrevia.fallo) resumen = "Stock sin calcular: no se pudo pedir la vista previa.";

  if (grabada) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Planilla #{grabada.id} grabada. Abriendo Movimientos…
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {fechaBorrador ? `Borrador del ${fechaBorrador}` : "Sin borrador"}
      </p>

      <div className="flex max-w-xl flex-col gap-1.5">
        <Label htmlFor="planilla-nota">Nota (opcional)</Label>
        <Input
          id="planilla-nota"
          value={borrador.nota}
          disabled={bloqueada}
          onChange={(e) => {
            const nota = e.target.value;
            editarYOlvidarError((b) => ({ ...b, nota }));
          }}
        />
      </div>

      {borrador.renglones.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Buscá un artículo, elegilo con Enter y escribí la cantidad. Cada renglón queda guardado en el borrador.
        </p>
      ) : (
        // scroll-mb: al pasar el foco de un campo a otro, el navegador lo deja
        // por encima del pie fijo en vez de pegado al borde, donde el pie lo tapa.
        <Table className="[&_button]:scroll-mb-36 [&_input]:scroll-mb-36">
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
            {borrador.renglones.map((r, indice) => {
              const prevision = previsiones.get(indice);
              return (
                <RenglonFila
                  key={r.uid}
                  renglon={r}
                  prevision={prevision && prevision.articulo.id === r.articulo.id ? prevision : null}
                  error={errores.get(indice) ?? null}
                  bloqueado={bloqueada}
                  onCambiar={cambiarRenglon}
                  onQuitar={quitarRenglon}
                  onEnterCantidad={() => buscadorRef.current?.focus()}
                  registrarCantidad={registrarCantidad}
                />
              );
            })}
          </TableBody>
        </Table>
      )}

      <BuscadorArticulo
        articulos={articulos}
        cargando={cargando}
        error={errorCarga}
        onElegir={agregarRenglon}
        inputRef={buscadorRef}
        deshabilitado={bloqueada}
      />
      {errorCarga && (
        <div className="flex items-center gap-3">
          <p className="text-sm text-destructive">{errorCarga}</p>
          <Button type="button" variant="outline" size="sm" onClick={reintentar}>
            Reintentar
          </Button>
        </div>
      )}

      {/* Pie fijo: traba, mensajes, resumen y acciones. */}
      <div className="sticky bottom-0 z-[5] -mx-6 flex flex-col gap-3 border-t border-zinc-200 bg-zinc-50/95 px-6 py-3 backdrop-blur sm:-mx-10 sm:px-10 dark:border-zinc-800 dark:bg-black/95">
        {/* Con el diálogo abierto el primer envío está en curso: el aviso
            aparece si ese envío termina sin respuesta, o al abrir la página
            con un borrador trabado. */}
        {bloqueada && !dialogoAbierto && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
          >
            <p className="flex-1">No sabemos si la planilla se grabó. Reintentá: no se va a cargar dos veces.</p>
            <Button type="button" onClick={enviar} disabled={enviandoPost}>
              {enviandoPost ? "Reintentando…" : "Reintentar"}
            </Button>
          </div>
        )}

        {aviso?.tipo === "error" && (
          <p role="alert" className="text-sm text-destructive">
            {aviso.texto}
          </p>
        )}
        {aviso?.tipo === "conflicto" && (
          <p role="alert" className="text-sm text-destructive">
            Esta planilla ya se había grabado como{" "}
            <Link href={urlPlanilla(aviso.planilla.id)} className="font-medium underline underline-offset-4">
              Planilla #{aviso.planilla.id}
            </Link>
            , con otro contenido. Revisala: si ya está todo ahí, descartá este borrador.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{resumen}</p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!hayAlgo || bloqueada}
              onClick={() => setDescartando(true)}
            >
              Descartar
            </Button>
            {!bloqueada && (
              <Button
                type="button"
                disabled={borrador.renglones.length === 0 || preparando || enviandoPost}
                onClick={prepararConfirmacion}
              >
                Confirmar planilla ({borrador.renglones.length})
              </Button>
            )}
          </div>
        </div>
      </div>

      <ConfirmarPlanillaDialog
        abierto={dialogoAbierto}
        vista={resumenDialogo}
        nota={borrador.nota}
        enviando={enviandoPost}
        onConfirmar={enviar}
        onCancelar={() => setDialogoAbierto(false)}
      />

      <Dialog open={descartando} onOpenChange={setDescartando}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Descartar el borrador?</DialogTitle>
            <DialogDescription>
              Se borran los renglones y la nota que cargaste. No se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDescartando(false)}>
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
