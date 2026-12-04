// Borrador de la planilla de movimientos: se guarda en localStorage a medida
// que se carga, para que un cierre del navegador o un corte de luz no pierdan
// lo cargado. No es un dato de negocio hasta que se confirma (tarea siguiente).
import type { ArticuloStock, TipoRenglon } from "@/app/lib/stock";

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
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()}/${d.getMonth() + 1} ${hh}:${mm}`;
}
