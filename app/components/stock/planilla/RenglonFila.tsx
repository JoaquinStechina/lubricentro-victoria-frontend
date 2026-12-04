"use client";

import { XIcon } from "lucide-react";
import { motivoPorDefecto, type RenglonBorrador } from "@/app/lib/planilla";
import type { TipoRenglon } from "@/app/lib/stock";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TableCell, TableRow } from "@/components/ui/table";

const OPCIONES: { tipo: TipoRenglon; texto: string }[] = [
  { tipo: "salida", texto: "Sale" },
  { tipo: "entrada", texto: "Entra" },
];

export default function RenglonFila({
  renglon,
  onCambiar,
  onQuitar,
  onEnterCantidad,
  registrarCantidad,
}: {
  renglon: RenglonBorrador;
  onCambiar: (uid: string, cambios: Partial<Omit<RenglonBorrador, "uid" | "articulo">>) => void;
  onQuitar: (uid: string) => void;
  onEnterCantidad: () => void;
  registrarCantidad: (uid: string, el: HTMLInputElement | null) => void;
}) {
  const { uid, articulo, tipo, cantidad, motivo } = renglon;

  function cambiarTipo(nuevo: TipoRenglon) {
    if (nuevo === tipo) return;
    // Si el motivo era el de por defecto, acompaña al tipo; uno escrito a mano se respeta.
    const motivoNuevo = motivo === motivoPorDefecto(tipo) ? motivoPorDefecto(nuevo) : motivo;
    onCambiar(uid, { tipo: nuevo, motivo: motivoNuevo });
  }

  return (
    <TableRow>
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
          onChange={(e) => onCambiar(uid, { motivo: e.target.value })}
          aria-label="Motivo"
          className="min-w-40"
        />
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">sin calcular</TableCell>
      <TableCell>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Quitar renglón" onClick={() => onQuitar(uid)}>
          <XIcon />
        </Button>
      </TableCell>
    </TableRow>
  );
}
