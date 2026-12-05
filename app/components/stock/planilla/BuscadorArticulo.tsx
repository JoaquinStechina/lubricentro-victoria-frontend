"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { buscarArticulos } from "@/app/lib/planilla";
import type { ArticuloStock } from "@/app/lib/stock";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

// Alto que ocupan los MAX_RESULTADOS_BUSQUEDA resultados (8 de unos 48 px).
const ALTO_LISTA = 390;
// Lo que se deja libre entre la lista y el borde de la ventana.
const MARGEN = 8;
// Con menos lugar que esto, la lista igual muestra unos dos resultados y scrollea.
const ALTO_MINIMO = 100;

type Ubicacion = { haciaArriba: boolean; altoMax: number };

// El buscador está al pie de la tabla. Con pocos renglones queda arriba en la
// pantalla y la lista entra abajo; con muchos, queda junto al pie fijo y la
// lista se abre hacia arriba. Se mide en cada tecla: la página pudo moverse.
function ubicarLista(input: HTMLInputElement | null): Ubicacion {
  if (!input) return { haciaArriba: false, altoMax: ALTO_LISTA };
  const r = input.getBoundingClientRect();
  const abajo = window.innerHeight - r.bottom - MARGEN;
  const arriba = r.top - MARGEN;
  const haciaArriba = abajo < ALTO_LISTA && arriba > abajo;
  const altoMax = Math.max(Math.min(ALTO_LISTA, haciaArriba ? arriba : abajo), ALTO_MINIMO);
  return { haciaArriba, altoMax };
}

// Buscador de la planilla: se busca en memoria sobre todos los artículos
// activos (ya cargados), así cada tecla responde al instante. Todo por teclado:
// flechas mueven la selección, Enter elige, Escape limpia.
export default function BuscadorArticulo({
  articulos,
  cargando,
  error,
  onElegir,
  inputRef,
  deshabilitado = false,
}: {
  articulos: ArticuloStock[];
  cargando: boolean;
  error: string | null;
  onElegir: (articulo: ArticuloStock) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  // Planilla trabada: no se agregan renglones y no se muestran sugerencias.
  deshabilitado?: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [seleccion, setSeleccion] = useState(0);
  const [ubicacion, setUbicacion] = useState<Ubicacion>({ haciaArriba: false, altoMax: ALTO_LISTA });
  const listaRef = useRef<HTMLUListElement>(null);

  const resultados = useMemo(() => buscarArticulos(articulos, texto), [articulos, texto]);
  const activo = Math.min(seleccion, Math.max(resultados.length - 1, 0));
  const abierto = !deshabilitado && texto.trim() !== "";

  function elegir(articulo: ArticuloStock) {
    if (deshabilitado) return;
    onElegir(articulo);
    setTexto("");
    setSeleccion(0);
  }

  // Si la lista scrollea, la opción elegida con las flechas tiene que quedar a la vista.
  function seleccionar(i: number) {
    setSeleccion(i);
    listaRef.current?.children[i]?.scrollIntoView({ block: "nearest" });
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (resultados.length) seleccionar((activo + 1) % resultados.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (resultados.length) seleccionar((activo - 1 + resultados.length) % resultados.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (resultados[activo]) elegir(resultados[activo]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setTexto("");
      setSeleccion(0);
    }
  }

  return (
    <div className="relative max-w-xl">
      <Input
        ref={inputRef}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setSeleccion(0);
          setUbicacion(ubicarLista(e.currentTarget));
        }}
        onKeyDown={handleKeyDown}
        disabled={deshabilitado}
        // Como en la tabla: que al volver el foco acá el pie fijo no tape el campo.
        className="scroll-mb-36"
        placeholder={cargando ? "Cargando artículos…" : "Buscar por código, marca o descripción…"}
        aria-label="Buscar artículo"
        role="combobox"
        aria-expanded={abierto && resultados.length > 0}
        aria-controls="planilla-resultados"
        autoComplete="off"
      />
      {abierto && (
        <ul
          ref={listaRef}
          id="planilla-resultados"
          role="listbox"
          style={{ maxHeight: ubicacion.altoMax }}
          className={cn(
            "absolute z-10 w-full overflow-y-auto rounded-lg border bg-popover text-popover-foreground shadow-md",
            ubicacion.haciaArriba ? "bottom-full mb-1" : "top-full mt-1",
          )}
        >
          {resultados.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">
              {cargando ? "Cargando artículos…" : error ? "No se pudieron cargar los artículos." : "Sin resultados."}
            </li>
          ) : (
            resultados.map((a, i) => (
              <li
                key={a.id}
                role="option"
                aria-selected={i === activo}
                // onMouseDown y no onClick: evita que el input pierda el foco antes de elegir.
                onMouseDown={(e) => {
                  e.preventDefault();
                  elegir(a);
                }}
                // onMouseMove y no onMouseEnter: si la lista scrollea con las flechas,
                // la opción que queda bajo un mouse quieto no le gana a la del teclado.
                onMouseMove={() => {
                  if (i !== activo) setSeleccion(i);
                }}
                className={cn("cursor-pointer px-3 py-1.5 text-sm", i === activo && "bg-muted")}
              >
                {a.marca} <span className="font-mono text-xs">{a.codigo}</span>
                <span className="block text-xs text-muted-foreground">{a.descripcion}</span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
