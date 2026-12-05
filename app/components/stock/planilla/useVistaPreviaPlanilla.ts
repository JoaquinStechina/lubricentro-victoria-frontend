"use client";

import { useEffect, useState } from "react";
import { claveRenglones, previsualizarPlanilla, type BorradorPlanilla } from "@/app/lib/planilla";
import type { ErrorRenglon, VistaPreviaPlanilla } from "@/app/lib/stock";

const ESPERA_VISTA_PREVIA_MS = 500;

// Resultado etiquetado con la clave de los renglones que lo pidieron
// (claveRenglones). vista null: la vista previa falló, o solo se conocen los
// errores que devolvió confirmar.
type Resultado = { clave: string; vista: VistaPreviaPlanilla | null; errores: ErrorRenglon[] };

// Vista previa de POST /api/stock/planillas/previsualizar, pedida unos 500 ms
// después del último cambio en los renglones (la nota no la dispara). Una
// respuesta solo se muestra mientras su clave sea la de los renglones de
// ahora: si no coincide, se descarta y la columna Stock dice «sin calcular».
//
// Con la planilla trabada no se pide ni se muestra: no se sabe si ya se grabó,
// y el «antes» podría estar contando la planilla dos veces.
//
// `leerActual` devuelve el borrador del momento: el pedido se arma con él
// cuando vence la espera, y se etiqueta con la clave de eso mismo que se manda.
export function useVistaPreviaPlanilla(borrador: BorradorPlanilla, leerActual: () => BorradorPlanilla) {
  const clave = claveRenglones(borrador);
  const claveVigente = borrador.enviando || borrador.renglones.length === 0 ? null : clave;
  const [resultado, setResultado] = useState<Resultado | null>(null);

  useEffect(() => {
    if (claveVigente === null) return;
    let vigente = true;
    const id = setTimeout(() => {
      const b = leerActual();
      const pedida = claveRenglones(b);
      previsualizarPlanilla(b).then(
        (vista) => {
          if (vigente) setResultado({ clave: pedida, vista, errores: vista.errores });
        },
        () => {
          if (vigente) setResultado({ clave: pedida, vista: null, errores: [] });
        },
      );
    }, ESPERA_VISTA_PREVIA_MS);
    return () => {
      vigente = false;
      clearTimeout(id);
    };
  }, [claveVigente, leerActual]);

  const alDia = resultado !== null && claveVigente !== null && resultado.clave === claveVigente;

  return {
    vista: alDia ? resultado.vista : null,
    errores: alDia ? resultado.errores : [],
    calculando: claveVigente !== null && !alDia,
    fallo: alDia && resultado.vista === null && resultado.errores.length === 0,
    // La vista previa nueva que se pide al tocar «Confirmar planilla».
    anotarVista: (claveDeLaVista: string, vista: VistaPreviaPlanilla) =>
      setResultado({ clave: claveDeLaVista, vista, errores: vista.errores }),
    // Los errores por renglón que devolvió confirmar (400).
    anotarErrores: (claveDeLosErrores: string, errores: ErrorRenglon[]) =>
      setResultado({ clave: claveDeLosErrores, vista: null, errores }),
  };
}
