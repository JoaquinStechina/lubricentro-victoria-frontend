# Pantallas

| Ruta | Qué es | Endpoints principales |
|---|---|---|
| `/entrar` | Pantalla para entrar con la clave. Al entrar vuelve a `?volver=`. | `/api/acceso/entrar`, `/api/acceso/estado` |
| `/` | Catálogo y Ofertas, en pestañas. | `/api/productos*`, `/api/ofertas*` |
| `/cargas` | Subir un archivo de proveedor y ver el estado de las cargas. | `/api/uploads` |
| `/cargas/[id]` | Revisión de una carga antes de publicarla. | `/api/uploads/:id`, `/advertencias`, `/confirmar` |
| `/cargas/gestion` | Precio vigente por SKU y ofertas activas; cerrar o reactivar. | `/api/productos`, `/api/ofertas/cerrar\|reactivar` |
| `/cargas/auto-descargas` | ABM de las marcas que se descargan solas y «Probar ahora». | `/api/auto-descargas*` |
| `/equivalencias` | Estado y recálculo de la tabla de equivalencias, búsqueda, alta a mano y descartes. | `/api/equivalencias*` |
| `/stock` | Artículos, Movimientos y Reposición, en pestañas. | `/api/stock*` |
| `/ventas`, `/ventas/nueva` | Ventas y alta de venta. Desde acá se factura. | `/api/ventas*`, `/api/facturacion/comprobantes` |
| `/ventas/ya-facturada` | Registrar una venta que ya se facturó por otro medio. **Nunca va a ARCA.** | `/api/ventas/externas`, `/api/ventas/previsualizar` |
| `/clientes` | Receptores de facturas. | `/api/clientes*` |
| `/facturacion` | Comprobantes emitidos, con filtros. Admite `?ventaId=`. Botón «QR» en los autorizados. | `/api/facturacion/comprobantes`, `.../:id/enlace-publico` |
| `/facturacion/[id]` | Detalle, QR para el cliente, PDF, notas, reconciliación y estado del stock. | `/api/facturacion/comprobantes/:id*` (incl. `/stock` y `/enlace-publico`) |
| `/facturacion/config` | Datos fiscales del emisor y punto de venta. | `/api/facturacion/config` |

Todas las pantallas, salvo `/entrar`, tienen el botón **Salir** al lado del selector de tema.

Las pantallas de facturación comparten `FacturacionNav` (Comprobantes, Ventas, Clientes y Datos fiscales) y el banner de estado de ARCA. Ver [facturacion.md](facturacion.md).

## Catálogo y Ofertas (`/`)

![Búsqueda en todas las columnas, sin distinguir acentos](demo-busqueda.svg)

- **Búsqueda.** El buscador recorre **todas** las columnas, ignora los acentos y resalta las coincidencias.
- **Filtros por columna.** Hay de texto, combobox (Sección), rango (precios y descuentos), igualdad (IVA) y fecha («Válida hasta»). Se combinan con AND.
- **Orden y paginación.** Clic en la columna: ascendente, descendente y orden por defecto. 50, 100 o 200 filas por página.
- **Columnas.** Se pueden mostrar, ocultar, reordenar y redimensionar. Se recuerda por navegador.
- **Exportar.** Excel o CSV del resultado filtrado completo.
- **Selección:**
  - Editar: una fila abre el formulario completo; varias, la edición en lote de campos no identificadores;
  - Eliminar: borrado lógico.
- **Papelera.** «Ver eliminados» muestra solo las filas borradas, con la opción Restaurar.
- **Altas e imagen.** Alta manual («Nuevo producto» / «Nueva oferta») con un combobox de proveedor que crea el proveedor si no existe. La imagen por fila se sube al elegir el archivo.
- **Historial.** El botón ⟳ abre un modal con el gráfico y la tabla del precio de ese SKU (en ofertas, por tramo).
- **Detalle.** Las filas con `raw_data` se expanden para ver las columnas originales del proveedor.
- **Solo en Ofertas:**
  - estado Activa, Cerrada o Vencida;
  - «Ver cerradas/vencidas»;
  - «Marcar agotada» y «Reactivar». Cierran **todos los tramos** del SKU en esa oferta.

- **Equivalencias.** Bajo la tabla, si lo buscado parece un código (3 caracteres o más y un dígito), aparece «EQUIVALENCIAS DE <código>». Cada fila muestra marca, código, producto, precio, stock y «Por qué». «vía <marca> <código>» indica un salto intermedio y «posible», una confianza media. Un clic en el código lo busca en el Catálogo. Si la tabla queda vacía y ningún producto tiene ese código, la sección lo dice («Ningún producto del catálogo tiene el código …»); con la tabla llena (por ejemplo «10w40») no.

## Ctrl + K (en cualquier pantalla)

Ventana de búsqueda rápida para el mostrador (`AtajoEquivalencias.tsx`, montada en el layout). Busca el código y lista sus equivalencias, con «Descartar» por fila; si no tiene, dice «Sin equivalencias para <código>». Enter abre el Catálogo con el código de la fila, aunque ya fuera lo buscado: la URL lleva `&k=<número>` para que cuente como una búsqueda nueva. El pie lleva a `/equivalencias?agregar=<código>` para agregar una a mano.

## Cargas (`/cargas`, `/cargas/[id]`)

- **Subida (`UploadForm.tsx`).** Recibe excel, PDF o imagen, con proveedor y tipo (Catálogo u Oferta). Para ofertas, el switch «Hasta agotar stock» manda `sinFechaLimite`.
- **Revisión (`ReviewTable.tsx` / `ReviewTableOfertas.tsx`).** Permite:
  - corregir el mapeo de columnas, con un select primario y otro secundario por columna para mapear a dos destinos;
  - editar cualquier valor;
  - ver advertencias ⚠ (solo informativas);
  - completar el IVA por defecto del proveedor y calcular el precio con IVA, el sugerido (con el % de ganancia) y el de lista con IVA.
- **Ninguna carga se publica sin «Confirmar carga».**

## Auto-descargas (`/cargas/auto-descargas`)

ABM con proveedor, marca, % de ganancia y un switch de activo. «Probar ahora» corre la fila en el momento. El resultado `carga_creada` o `publicado_automaticamente` lleva un link a la carga.

## Stock (`/stock`)

- **Artículos.** Tabla con filtros, papelera, alta, edición, movimiento (entrada, salida o ajuste) e historial.
- **Movimientos.** Historial de todos los artículos, con filtros. Los movimientos de una planilla llevan la etiqueta «Planilla #N» en el motivo; al hacer clic se filtra por esa planilla (chip «Planilla #N ×» para quitarlo, y la nota de la planilla arriba de la tabla). La URL `/stock?tab=movimientos&planilla=N` abre el filtro directo; un valor inválido se ignora.
- **Reposición.** Artículos en el mínimo o por debajo, con el proveedor más barato del catálogo.

El botón «Cargar planilla» del encabezado (visible en las tres pestañas) lleva a `/stock/planilla`. La URL también acepta `?tab=articulos|movimientos|reposicion`.

### Cargar planilla (`/stock/planilla`)

Carga varios movimientos de stock juntos. Se arma una lista de renglones (artículo, tipo, cantidad y motivo), con una nota opcional; antes de confirmar hay una vista previa con el resultado de cada renglón. Mientras se carga, el borrador se guarda en el navegador, así que un reload no lo pierde. Al confirmar, la planilla queda trabada: si la respuesta se pierde o se cierra la pestaña, al volver solo se ofrece «Reintentar» con el mismo contenido, y un conflicto muestra un enlace a los movimientos ya registrados. Al confirmar, redirige a Movimientos filtrado por la planilla creada.

## Equivalencias (`/equivalencias`)

Se entra con el botón «Equivalencias» del encabezado del Catálogo.

- **Estado.** «Actualizada hace N min · X equivalencias», el último error si hubo y «Recalcular ahora» (queda deshabilitado mientras el backend reconstruye la tabla).
- **Buscar.** Misma lista que el Catálogo, con «Descartar» por fila: el par deja de mostrarse y el recálculo no lo trae de vuelta.
- **Agregar equivalencia.** Marca + código ≡ marca + código. Con `?agregar=` llega el código A prellenado.
- **Agregadas a mano.** Tabla con «Borrar».
- **Descartadas.** Tabla con «Restaurar».

Los errores se muestran con el mensaje del backend.
