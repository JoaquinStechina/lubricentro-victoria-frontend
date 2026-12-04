"use client";

import { useMemo, useState, type KeyboardEvent, type RefObject } from "react";
import { buscarArticulos } from "@/app/lib/planilla";
import type { ArticuloStock } from "@/app/lib/stock";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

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

  const resultados = useMemo(() => buscarArticulos(articulos, texto), [articulos, texto]);
  const activo = Math.min(seleccion, Math.max(resultados.length - 1, 0));
  const abierto = !deshabilitado && texto.trim() !== "";

  function elegir(articulo: ArticuloStock) {
    if (deshabilitado) return;
    onElegir(articulo);
    setTexto("");
    setSeleccion(0);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (resultados.length) setSeleccion((activo + 1) % resultados.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (resultados.length) setSeleccion((activo - 1 + resultados.length) % resultados.length);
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
        }}
        onKeyDown={handleKeyDown}
        disabled={deshabilitado}
        placeholder={cargando ? "Cargando artículos…" : "Buscar por código, marca o descripción…"}
        aria-label="Buscar artículo"
        role="combobox"
        aria-expanded={abierto && resultados.length > 0}
        aria-controls="planilla-resultados"
        autoComplete="off"
      />
      {abierto && (
        <ul
          id="planilla-resultados"
          role="listbox"
          className="absolute bottom-full z-10 mb-1 w-full overflow-hidden rounded-lg border bg-popover text-popover-foreground shadow-md"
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
                onMouseEnter={() => setSeleccion(i)}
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
