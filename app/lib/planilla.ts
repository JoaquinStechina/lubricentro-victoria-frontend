// Borrador de la planilla de movimientos: se guarda en localStorage a medida
// que se carga, para que un cierre del navegador o un corte de luz no pierdan
// lo cargado. No es un dato de negocio hasta que se confirma con
// confirmarPlanilla (POST /api/stock/planillas).
import { apiFetch, apiJsonInit } from "@/app/lib/api";
import { fetchApi, SesionVencida } from "@/app/lib/sesion";
import type {
  ArticuloStock,
  ErrorRenglon,
  PlanillaStock,
  TipoRenglon,
  VistaPreviaPlanilla,
} from "@/app/lib/stock";

export const CLAVE_BORRADOR = "lubricentro.stock.planillaBorrador";
export const MAX_RESULTADOS_BUSQUEDA = 8;

export type ArticuloDeRenglon = { id: number; marca: string; codigo: string; descripcion: string };
export type RenglonBorrador = {
  uid: string;
  articulo: ArticuloDeRenglon;
  tipo: TipoRenglon;
  cantidad: string;
  motivo: string;
};
export type BorradorPlanilla = {
  claveIdempotencia: string;
  nota: string;
  renglones: RenglonBorrador[];
  actualizadoEn: string;
  enviando: boolean; // la traba: true desde que se manda el POST hasta tener una respuesta definitiva
};

// 32 hex con getRandomValues: el sistema se sirve por HTTP sin TLS, que no es
// un contexto seguro, y ahí crypto.randomUUID no existe.
export function idAlAzar(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function borradorVacio(): BorradorPlanilla {
  return { claveIdempotencia: idAlAzar(), nota: "", renglones: [], actualizadoEn: "", enviando: false };
}

function esArticulo(x: unknown): x is ArticuloDeRenglon {
  if (!x || typeof x !== "object") return false;
  const a = x as Record<string, unknown>;
  return (
    typeof a.id === "number" &&
    typeof a.marca === "string" &&
    typeof a.codigo === "string" &&
    typeof a.descripcion === "string"
  );
}

function esRenglon(x: unknown): x is RenglonBorrador {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  return (
    typeof r.uid === "string" &&
    esArticulo(r.articulo) &&
    (r.tipo === "entrada" || r.tipo === "salida") &&
    typeof r.cantidad === "string" &&
    typeof r.motivo === "string"
  );
}

function esBorrador(x: unknown): x is BorradorPlanilla {
  if (!x || typeof x !== "object") return false;
  const b = x as Record<string, unknown>;
  return (
    typeof b.claveIdempotencia === "string" &&
    b.claveIdempotencia.length > 0 &&
    typeof b.nota === "string" &&
    typeof b.actualizadoEn === "string" &&
    typeof b.enviando === "boolean" &&
    Array.isArray(b.renglones) &&
    b.renglones.every(esRenglon)
  );
}

export function leerBorrador(): BorradorPlanilla | null {
  try {
    const raw = window.localStorage.getItem(CLAVE_BORRADOR);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (esBorrador(parsed)) return parsed;
    window.localStorage.removeItem(CLAVE_BORRADOR);
    return null;
  } catch {
    // JSON roto o localStorage no disponible: se descarta y se arranca vacío.
    try {
      window.localStorage.removeItem(CLAVE_BORRADOR);
    } catch {
      // Sin localStorage no hay nada más que hacer.
    }
    return null;
  }
}

// Estampa actualizadoEn en el objeto que recibe (lo llama el handler con el
// objeto nuevo, antes de ponerlo en el estado) y lo escribe.
export function guardarBorrador(b: BorradorPlanilla): void {
  b.actualizadoEn = new Date().toISOString();
  try {
    window.localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(b));
  } catch {
    // Modo privado o cuota llena: el borrador sigue en memoria, solo no persiste.
  }
}

export function borrarBorrador(): void {
  try {
    window.localStorage.removeItem(CLAVE_BORRADOR);
  } catch {
    // Ver guardarBorrador().
  }
}

export function motivoPorDefecto(tipo: TipoRenglon): "Venta" | "Compra" {
  return tipo === "salida" ? "Venta" : "Compra";
}

// Minúsculas y sin acentos, para comparar marca/descripción como lo hace la
// búsqueda de /stock (collation unicode_ci del backend).
function plegar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// Igual que el backend (codigoNorm): mayúsculas, sin espacios, guiones, puntos ni barras.
export function normalizarCodigo(codigo: string): string {
  return codigo.toUpperCase().replace(/[\s\-./]/g, "");
}

export function buscarArticulos(articulos: ArticuloStock[], texto: string): ArticuloStock[] {
  const crudo = texto.trim();
  if (!crudo) return [];
  const norm = normalizarCodigo(crudo);
  const minus = plegar(crudo);

  const exactos = norm ? articulos.filter((a) => a.codigoNorm === norm) : [];
  const exacto = exactos.length === 1 ? exactos[0] : null;

  const resto = articulos.filter(
    (a) =>
      a !== exacto &&
      ((norm !== "" && a.codigoNorm.includes(norm)) ||
        plegar(a.marca).includes(minus) ||
        plegar(a.descripcion).includes(minus))
  );
  return (exacto ? [exacto, ...resto] : resto).slice(0, MAX_RESULTADOS_BUSQUEDA);
}

// «2/12 22:15» (D/M HH:MM, hora local) a partir de actualizadoEn.
export function formatearBorrador(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()}/${d.getMonth() + 1} ${horaLocal(iso)}`;
}

// «14:32» (HH:MM, hora local).
export function horaLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

// --- Vista previa y confirmación -------------------------------------------

export type RenglonParaApi = { articuloId: number; tipo: TipoRenglon; cantidad: number; motivo: string | null };

// Los renglones como los lee el backend (leerRenglones). La cantidad va como
// número aunque esté vacía o mal escrita: "" da 0, y el servidor marca el
// error en su renglón. El motivo va recortado, y vacío da null.
export function renglonesParaApi(b: BorradorPlanilla): RenglonParaApi[] {
  return b.renglones.map((r) => {
    const cantidad = Number(r.cantidad);
    const motivo = r.motivo.trim();
    return {
      articuloId: r.articulo.id,
      tipo: r.tipo,
      cantidad: Number.isFinite(cantidad) ? cantidad : 0,
      motivo: motivo === "" ? null : motivo,
    };
  });
}

// Etiqueta de una vista previa: vale solo mientras los renglones sigan dando
// esta misma clave. La nota no entra, porque no cambia el cálculo.
export function claveRenglones(b: BorradorPlanilla): string {
  return JSON.stringify(renglonesParaApi(b));
}

export function previsualizarPlanilla(b: BorradorPlanilla): Promise<VistaPreviaPlanilla> {
  return apiFetch<VistaPreviaPlanilla>(
    "/api/stock/planillas/previsualizar",
    apiJsonInit({ renglones: renglonesParaApi(b) }),
  );
}

export type ResultadoConfirmar =
  | { tipo: "grabada"; planilla: PlanillaStock } // 201 o 200
  | { tipo: "errores"; mensaje: string; errores: ErrorRenglon[] } // 400
  | { tipo: "conflicto"; mensaje: string; planilla: PlanillaStock } // 409
  | { tipo: "sin_respuesta" } // fetch rechazado (red) o status >= 500
  | { tipo: "error"; mensaje: string }; // cualquier otro status

function comoObjeto(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
}

function leerPlanilla(x: unknown): PlanillaStock | null {
  const p = comoObjeto(x);
  if (typeof p.id !== "number" || !Number.isInteger(p.id) || p.id < 1) return null;
  return {
    id: p.id,
    nota: typeof p.nota === "string" ? p.nota : null,
    createdAt: typeof p.createdAt === "string" ? p.createdAt : "",
  };
}

function leerErrores(x: unknown): ErrorRenglon[] {
  if (!Array.isArray(x)) return [];
  return x.flatMap((item) => {
    const e = comoObjeto(item);
    return typeof e.indice === "number" && typeof e.mensaje === "string" ? [{ indice: e.indice, mensaje: e.mensaje }] : [];
  });
}

// POST /api/stock/planillas. Nunca lanza, salvo SesionVencida (la página ya
// se va a /entrar). Ante cualquier duda de si se grabó devuelve sin_respuesta:
// sin respuesta de red, un 5xx (también el 502/503/504 de nginx mientras
// reinicia el backend) o un 2xx que no se pudo leer. El borrador queda trabado
// y el reintento, con la misma clave y el mismo contenido, no puede duplicar
// la planilla: el backend contesta 200 con la que ya grabó.
export async function confirmarPlanilla(b: BorradorPlanilla): Promise<ResultadoConfirmar> {
  const nota = b.nota.trim();
  let res: Response;
  try {
    res = await fetchApi(
      "/api/stock/planillas",
      apiJsonInit({
        claveIdempotencia: b.claveIdempotencia,
        nota: nota === "" ? null : nota,
        renglones: renglonesParaApi(b),
      }),
    );
  } catch (err) {
    if (err instanceof SesionVencida) throw err;
    return { tipo: "sin_respuesta" };
  }
  if (res.status >= 500) return { tipo: "sin_respuesta" };

  const cuerpo = comoObjeto(await res.json().catch(() => null));
  const mensaje = typeof cuerpo.error === "string" && cuerpo.error ? cuerpo.error : null;

  if (res.ok) {
    const planilla = leerPlanilla(cuerpo.planilla);
    return planilla ? { tipo: "grabada", planilla } : { tipo: "sin_respuesta" };
  }
  if (res.status === 400) {
    // Con `errores` son renglones inválidos; sin ellos (`{ error, detalles }`)
    // es un cuerpo o una clave mal formados: queda solo el mensaje.
    return {
      tipo: "errores",
      mensaje: mensaje ?? "No se pudo confirmar la planilla (error 400).",
      errores: leerErrores(cuerpo.errores),
    };
  }
  if (res.status === 409) {
    const planilla = leerPlanilla(cuerpo.planilla);
    if (planilla) {
      return { tipo: "conflicto", mensaje: mensaje ?? "Esa clave ya se usó para otra planilla.", planilla };
    }
  }
  return { tipo: "error", mensaje: mensaje ?? `No se pudo confirmar la planilla (error ${res.status}).` };
}

// --- Textos ------------------------------------------------------------------

export function contar(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

// Renglones con aviso de factura de hoy (posible doble descuento). El
// negativo no se cuenta acá: tiene su propio número en el resumen.
export function contarAvisos(v: VistaPreviaPlanilla): number {
  return v.renglones.filter((r) => r.avisos.some((a) => a.tipo === "factura_hoy")).length;
}

// «3 salidas · 1 entrada · 1 queda en negativo · 2 avisos»
export function textoResumen(v: VistaPreviaPlanilla): string {
  const { salidas, entradas, quedanEnNegativo } = v.resumen;
  return [
    contar(salidas, "salida", "salidas"),
    contar(entradas, "entrada", "entradas"),
    `${quedanEnNegativo} ${quedanEnNegativo === 1 ? "queda" : "quedan"} en negativo`,
    contar(contarAvisos(v), "aviso", "avisos"),
  ].join(" · ");
}

// «Hoy ya salió 1 por Venta – Factura B 0004-00000012 (14:32). Si esa venta está en la planilla, sacala.»
export function textoAvisoFactura(s: { motivo: string | null; cantidad: number; createdAt: string }): string {
  return `Hoy ya salió ${s.cantidad} por ${s.motivo ?? "una factura"} (${horaLocal(s.createdAt)}). Si esa venta está en la planilla, sacala.`;
}
