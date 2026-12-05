"use client";

import { XIcon } from "lucide-react";
import { motivoPorDefecto, textoAvisoFactura, type RenglonBorrador } from "@/app/lib/planilla";
import type { RenglonPrevisto, TipoRenglon } from "@/app/lib/stock";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TableCell, TableRow } from "@/components/ui/table";

const OPCIONES: { tipo: TipoRenglon; texto: string }[] = [
  { tipo: "salida", texto: "Sale" },
  { tipo: "entrada", texto: "Entra" },
];

const COLUMNAS = 6;

export default function RenglonFila({
  renglon,
  prevision,
  error,
  bloqueado,
  onCambiar,
  onQuitar,
  onEnterCantidad,
  registrarCantidad,
}: {
  renglon: RenglonBorrador;
  // La vista previa de este renglón, solo si está al día; null = «sin calcular».
  prevision: RenglonPrevisto | null;
  error: string | null;
  // Planilla trabada (enviando): no se puede editar nada.
  bloqueado: boolean;
  onCambiar: (uid: string, cambios: Partial<Omit<RenglonBorrador, "uid" | "articulo">>) => void;
  onQuitar: (uid: string) => void;
  onEnterCantidad: () => void;
  registrarCantidad: (uid: string, el: HTMLInputElement | null) => void;
}) {
  const { uid, articulo, tipo, cantidad, motivo } = renglon;
  const salidasPorFactura = prevision?.avisos.flatMap((a) => (a.tipo === "factura_hoy" ? a.salidas : [])) ?? [];
  const conNotas = salidasPorFactura.length > 0 || error !== null;

  function cambiarTipo(nuevo: TipoRenglon) {
    if (nuevo === tipo) return;
    // Si el motivo era el de por defecto, acompaña al tipo; uno escrito a mano se respeta.
    const motivoNuevo = motivo === motivoPorDefecto(tipo) ? motivoPorDefecto(nuevo) : motivo;
    onCambiar(uid, { tipo: nuevo, motivo: motivoNuevo });
  }

  return (
    <>
      <TableRow className={cn(conNotas && "border-b-0")}>
        <TableCell className="max-w-xs">
          <div className="truncate">
            {articulo.marca} <span className="font-mono text-xs">{articulo.codigo}</span>
          </div>
          <div className="truncate text-xs text-muted-foreground">{articulo.descripcion}</div>
        </TableCell>
        <TableCell>
          <div role="group" aria-label="Tipo de movimiento" className="inline-flex gap-1">
            {OPCIONES.map((o) => (
              <Button
                key={o.tipo}
                type="button"
                size="sm"
                variant={tipo === o.tipo ? "default" : "outline"}
                aria-pressed={tipo === o.tipo}
                disabled={bloqueado}
                onClick={() => cambiarTipo(o.tipo)}
                className={cn(tipo !== o.tipo && "text-muted-foreground")}
              >
                {o.texto}
              </Button>
            ))}
          </div>
        </TableCell>
        <TableCell>
          <Input
            ref={(el) => registrarCantidad(uid, el)}
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            value={cantidad}
            disabled={bloqueado}
            onChange={(e) => onCambiar(uid, { cantidad: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onEnterCantidad();
              }
            }}
            aria-label="Cantidad"
            className="w-24"
          />
        </TableCell>
        <TableCell>
          <Input
            value={motivo}
            disabled={bloqueado}
            onChange={(e) => onCambiar(uid, { motivo: e.target.value })}
            aria-label="Motivo"
            className="min-w-40"
          />
        </TableCell>
        <TableCell className="text-sm tabular-nums">
          {prevision ? (
            <>
              <span className={cn(prevision.cantidadAntes < 0 && "text-destructive")}>{prevision.cantidadAntes}</span>
              {" → "}
              <span className={cn("font-medium", prevision.cantidadDespues < 0 && "text-destructive")}>
                {prevision.cantidadDespues}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">sin calcular</span>
          )}
        </TableCell>
        <TableCell>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Quitar renglón"
            disabled={bloqueado}
            onClick={() => onQuitar(uid)}
          >
            <XIcon />
          </Button>
        </TableCell>
      </TableRow>
      {conNotas && (
        <TableRow className="hover:bg-transparent">
          <TableCell colSpan={COLUMNAS} className="whitespace-normal pt-0">
            {salidasPorFactura.map((s, i) => (
              <p key={`${s.createdAt}-${i}`} className="text-xs font-medium text-amber-800 dark:text-amber-300">
                {textoAvisoFactura(s)}
              </p>
            ))}
            {error && <p className="text-xs font-medium text-destructive">{error}</p>}
          </TableCell>
        </TableRow>
      )}
    </>
  );
}
