"use client";

import { contar, contarAvisos } from "@/app/lib/planilla";
import type { VistaPreviaPlanilla } from "@/app/lib/stock";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

// Resumen de una vista previa recién pedida (sin errores), que hay que
// confirmar antes del POST. Mientras se envía no se puede cerrar.
export default function ConfirmarPlanillaDialog({
  abierto,
  vista,
  nota,
  enviando,
  onConfirmar,
  onCancelar,
}: {
  abierto: boolean;
  // Se conserva al cerrar, para que el contenido no desaparezca durante la animación.
  vista: VistaPreviaPlanilla | null;
  nota: string;
  enviando: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const notaLimpia = nota.trim();

  return (
    <Dialog
      open={abierto}
      onOpenChange={(abrir) => {
        if (!abrir && !enviando) onCancelar();
      }}
    >
      <DialogContent showCloseButton={!enviando}>
        <DialogHeader>
          <DialogTitle>¿Confirmar la planilla?</DialogTitle>
          <DialogDescription>
            {vista
              ? `Se graban los ${contar(vista.renglones.length, "renglón", "renglones")} juntos: todos o ninguno.`
              : null}
          </DialogDescription>
        </DialogHeader>

        {vista && (
          <ul className="flex flex-col gap-1">
            <li>
              {`${contar(vista.resumen.salidas, "salida", "salidas")} (${contar(vista.resumen.unidadesQueSalen, "unidad", "unidades")})`}
            </li>
            <li>
              {`${contar(vista.resumen.entradas, "entrada", "entradas")} (${contar(vista.resumen.unidadesQueEntran, "unidad", "unidades")})`}
            </li>
            <li className={cn(vista.resumen.quedanEnNegativo > 0 && "font-medium text-destructive")}>
              {vista.resumen.quedanEnNegativo} {vista.resumen.quedanEnNegativo === 1 ? "queda" : "quedan"} en negativo
            </li>
            <li className={cn(contarAvisos(vista) > 0 && "font-medium text-amber-800 dark:text-amber-300")}>
              {contar(contarAvisos(vista), "aviso", "avisos")} de factura de hoy
            </li>
            {notaLimpia && <li className="text-muted-foreground">Nota: {notaLimpia}</li>}
          </ul>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancelar} disabled={enviando}>
            Cancelar
          </Button>
          <Button type="button" onClick={onConfirmar} disabled={enviando}>
            {enviando ? "Confirmando…" : "Confirmar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
