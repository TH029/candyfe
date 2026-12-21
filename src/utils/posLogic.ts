import {
  AbonoFiado,
  CarritoItem,
  CompraProveedor,
  EstadoPedido,
  GastoMenor,
  PedidoLlegada,
  ProductoInterno,
  VentaInterna,
} from '../types/pos';

/**
 * Formatea un consecutivo numérico interno como "Ticket #000126".
 * Nunca usa la palabra "Factura".
 */
export function formatTicketNumber(numero: number): string {
  const safe = Math.max(1, Math.floor(Number.isFinite(numero) ? numero : 1));
  return `Ticket #${String(safe).padStart(6, '0')}`;
}

/**
 * Calcula los totales del carrito SIN discriminar ni sumar IVA.
 * El establecimiento es Código 49 - No responsable de IVA.
 */
export function calculateSaleTotals(items: CarritoItem[]): {
  itemCount: number;
  totalUnits: number;
  totalPagar: number;
} {
  let totalUnits = 0;
  let totalPagar = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.cantidad) || 0);
    const unit = Math.max(0, Math.round(Number(item.valorUnitario) || 0));
    totalUnits += qty;
    totalPagar += Math.round(qty * unit);
  }

  return {
    itemCount: items.length,
    totalUnits,
    totalPagar,
  };
}

/**
 * Calcula automáticamente las vueltas o faltante cuando el pago es en Efectivo.
 */
export function calculateCashChange(
  totalPagar: number,
  montoRecibido: number
): {
  vueltas: number;
  faltante: number;
  suficiente: boolean;
} {
  const total = Math.max(0, Math.round(totalPagar));
  const recibido = Math.max(0, Math.round(Number.isFinite(montoRecibido) ? montoRecibido : 0));
  const vueltas = Math.max(0, recibido - total);
  const faltante = Math.max(0, total - recibido);
  return {
    vueltas,
    faltante,
    suficiente: recibido >= total,
  };
}

/**
 * Cálculo de inventario con factor de conversión para compras a proveedor.
 * El costo total incluye el IVA pagado al proveedor porque al ser No responsable de IVA,
 * ese impuesto forma parte del mayor costo unitario del producto.
 *
 * Ejemplo: 1 caja x 12 marcadores por $28.560 IVA incluido
 *   -> unidadesIngresadas = 12
 *   -> costoUnitarioConIva = 2380
 */
export function calculatePurchaseConversion(
  cantidadEmpaques: number,
  factorConversion: number,
  costoTotalConIva: number
): {
  unidadesIngresadas: number;
  costoUnitarioConIva: number;
  costoPorEmpaque: number;
} {
  const empaques = Math.max(0, Number(cantidadEmpaques) || 0);
  const factor = Math.max(1, Math.floor(Number(factorConversion) || 1));
  const total = Math.max(0, Number(costoTotalConIva) || 0);
  const unidadesIngresadas = empaques * factor;

  if (unidadesIngresadas <= 0) {
    return {
      unidadesIngresadas: 0,
      costoUnitarioConIva: 0,
      costoPorEmpaque: 0,
    };
  }

  return {
    unidadesIngresadas,
    costoUnitarioConIva: Math.round(total / unidadesIngresadas),
    costoPorEmpaque: Math.round(total / empaques),
  };
}

/**
 * Calcula costo promedio ponderado unitario (con IVA incluido) al reabastecer.
 */
export function calculateWeightedAverageCost(
  stockActual: number,
  costoActualConIva: number,
  unidadesNuevas: number,
  costoNuevoUnitarioConIva: number
): number {
  const safeStock = Math.max(0, stockActual);
  const safeNuevas = Math.max(0, unidadesNuevas);
  const totalUnits = safeStock + safeNuevas;
  if (totalUnits <= 0) return Math.round(costoNuevoUnitarioConIva);
  const valorTotal = safeStock * costoActualConIva + safeNuevas * costoNuevoUnitarioConIva;
  return Math.round(valorTotal / totalUnits);
}

/**
 * Calcula el margen de ganancia bruto entre precio de venta final y costo unitario con IVA.
 */
export function calculateUnitMargin(
  precioVentaFinal: number,
  costoUnitarioConIva: number
): {
  gananciaPesos: number;
  margenPorcentaje: number;
} {
  const precio = Math.max(0, Math.round(precioVentaFinal));
  const costo = Math.max(0, Math.round(costoUnitarioConIva));
  const gananciaPesos = precio - costo;
  const margenPorcentaje = precio > 0 ? Number(((gananciaPesos / precio) * 100).toFixed(1)) : 0;
  return { gananciaPesos, margenPorcentaje };
}

/**
 * Compara si una fecha ISO pertenece al día YYYY-MM-DD local indicado.
 */
export function isSameLocalDate(isoDate: string, yyyyMmDd: string): boolean {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return false;
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return local === yyyyMmDd;
}

export function getTodayLocalKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface ResumenCierreCaja {
  totalEfectivo: number;
  totalTransferencia: number;
  totalFiado: number;
  totalVentas: number;
  cantidadTickets: number;
  totalAbonosEfectivo: number;
  totalAbonosTransferencia: number;
  totalGastosMenores: number;
  efectivoEsperado: number;
  diferencia: number;
}

/**
 * Cuadre automático diario de caja.
 * efectivoEsperado = baseInicial + ventasEfectivo + abonosEfectivo - gastosMenores
 * diferencia = efectivoContado - efectivoEsperado
 */
export function calculateCashCloseSummary(params: {
  fechaKey: string;
  baseInicial: number;
  efectivoContado: number;
  ventas: VentaInterna[];
  gastos: GastoMenor[];
  abonos: AbonoFiado[];
}): ResumenCierreCaja {
  const { fechaKey, baseInicial, efectivoContado, ventas, gastos, abonos } = params;

  const ventasDia = ventas.filter(
    (v) => v.estado === 'Registrada' && isSameLocalDate(v.fecha, fechaKey)
  );
  const gastosDia = gastos.filter((g) => isSameLocalDate(g.fecha, fechaKey));
  const abonosDia = abonos.filter((a) => isSameLocalDate(a.fecha, fechaKey));

  const totalEfectivo = ventasDia
    .filter((v) => v.metodoPago === 'Efectivo')
    .reduce((sum, v) => sum + v.totalPagar, 0);
  const totalTransferencia = ventasDia
    .filter((v) => v.metodoPago === 'Transferencia')
    .reduce((sum, v) => sum + v.totalPagar, 0);
  const totalFiado = ventasDia
    .filter((v) => v.metodoPago === 'Fiado')
    .reduce((sum, v) => sum + v.totalPagar, 0);

  const totalAbonosEfectivo = abonosDia
    .filter((a) => a.metodoPago === 'Efectivo')
    .reduce((sum, a) => sum + a.monto, 0);
  const totalAbonosTransferencia = abonosDia
    .filter((a) => a.metodoPago === 'Transferencia')
    .reduce((sum, a) => sum + a.monto, 0);

  const totalGastosMenores = gastosDia.reduce((sum, g) => sum + g.monto, 0);

  const safeBase = Math.max(0, Math.round(Number(baseInicial) || 0));
  const safeContado = Math.max(0, Math.round(Number(efectivoContado) || 0));

  const efectivoEsperado = safeBase + totalEfectivo + totalAbonosEfectivo - totalGastosMenores;
  const diferencia = safeContado - efectivoEsperado;

  return {
    totalEfectivo,
    totalTransferencia,
    totalFiado,
    totalVentas: totalEfectivo + totalTransferencia + totalFiado,
    cantidadTickets: ventasDia.length,
    totalAbonosEfectivo,
    totalAbonosTransferencia,
    totalGastosMenores,
    efectivoEsperado,
    diferencia,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[;"\n\r,]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Genera un archivo CSV compatible con Excel (UTF-8 con BOM y separador ";")
 * para entregar al contador. NUNCA incluye columnas ni valores de IVA en ventas.
 */
export function buildAccountingCsv(params: {
  nombreNegocio: string;
  nit: string;
  ventas: VentaInterna[];
  gastos: GastoMenor[];
  compras: CompraProveedor[];
  abonos: AbonoFiado[];
}): string {
  const { nombreNegocio, nit, ventas, gastos, compras, abonos } = params;
  const lines: string[] = [];

  lines.push(
    [
      escapeCsvCell(nombreNegocio),
      escapeCsvCell(`NIT: ${nit}`),
      escapeCsvCell('Código 49 - No responsable de IVA'),
      escapeCsvCell('Resumen interno para contador (NO es facturación electrónica)'),
    ].join(';')
  );
  lines.push('');

  lines.push('TIPO;FECHA;REFERENCIA;TERCERO;CONCEPTO / METODO;VALOR COP');

  for (const v of ventas.filter((x) => x.estado === 'Registrada')) {
    lines.push(
      [
        'VENTA',
        escapeCsvCell(v.fecha.slice(0, 10)),
        escapeCsvCell(formatTicketNumber(v.numeroTicket)),
        escapeCsvCell(v.clienteNombre),
        escapeCsvCell(`Pago: ${v.metodoPago} (Sin IVA)`),
        v.totalPagar,
      ].join(';')
    );
  }

  for (const a of abonos) {
    lines.push(
      [
        'ABONO FIADO',
        escapeCsvCell(a.fecha.slice(0, 10)),
        escapeCsvCell(a.id),
        escapeCsvCell(a.clienteNombre),
        escapeCsvCell(`${a.metodoPago} - ${a.nota}`),
        a.monto,
      ].join(';')
    );
  }

  for (const g of gastos) {
    lines.push(
      [
        'GASTO MENOR',
        escapeCsvCell(g.fecha.slice(0, 10)),
        escapeCsvCell(g.referencia || 'Caja menor'),
        escapeCsvCell('Local'),
        escapeCsvCell(`${g.categoria} - ${g.concepto}`),
        -g.monto,
      ].join(';')
    );
  }

  for (const c of compras) {
    lines.push(
      [
        'COMPRA PROVEEDOR (IVA INCLUIDO)',
        escapeCsvCell(c.fecha.slice(0, 10)),
        escapeCsvCell(c.referencia),
        escapeCsvCell(c.proveedorNombre),
        escapeCsvCell(
          `${c.cantidadEmpaques} ${c.unidadCompra}(s) x ${c.factorConversion} und = ${c.unidadesIngresadas} und de ${c.productoNombre} (costo unit. $${c.costoUnitarioReal})`
        ),
        -c.costoTotalConIva,
      ].join(';')
    );
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function isStockLow(
  stockActual: number,
  stockMinimo: number,
  esServicio?: boolean
): boolean {
  if (esServicio) return false;
  return stockActual <= stockMinimo;
}

/**
 * Valida si un SKU (código interno) ya está ocupado por otro artículo (sin distinguir mayúsculas).
 */
export function isSkuTaken(
  productos: ProductoInterno[],
  candidateSku: string,
  excludeProductId?: string
): boolean {
  const normalized = candidateSku.trim().toUpperCase();
  if (!normalized) return false;
  return productos.some(
    (p) => p.id !== excludeProductId && (p.sku || '').trim().toUpperCase() === normalized
  );
}

/**
 * Genera un código SKU interno automático único cuando el usuario deja el campo vacío.
 */
export function generateUniqueSku(productos: ProductoInterno[], esServicio = false): string {
  const prefix = esServicio ? 'SRV' : 'ART';
  const existing = new Set(productos.map((p) => (p.sku || '').trim().toUpperCase()));
  for (let i = 1; i < 9999; i++) {
    const candidate = `${prefix}-${String(i).padStart(3, '0')}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `${prefix}-${Date.now().toString().slice(-5)}`;
}

/**
 * Valida un precio unitario editado manualmente en el carrito: entero mayor a $0.
 */
export function parseEditableUnitPrice(raw: string): number | null {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (!digits) return null;
  const num = Number(digits);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

/**
 * Filtra pedidos/llegadas por estado, fecha (YYYY-MM-DD) y texto libre.
 */
export function filterPedidos(
  pedidos: PedidoLlegada[],
  filtros: {
    estado?: 'Todos' | EstadoPedido;
    fecha?: string;
    busqueda?: string;
  }
): PedidoLlegada[] {
  const estado = filtros.estado || 'Todos';
  const fecha = (filtros.fecha || '').trim();
  const q = (filtros.busqueda || '').trim().toLowerCase();

  return pedidos.filter((p) => {
    if (estado !== 'Todos' && p.estado !== estado) return false;
    if (fecha && !p.fechaHoraLlegada.startsWith(fecha)) return false;
    if (!q) return true;
    return (
      p.proveedor.toLowerCase().includes(q) ||
      p.productosNotas.toLowerCase().includes(q) ||
      p.creadoPor.toLowerCase().includes(q)
    );
  });
}

/**
 * Valida que el PIN/código de seguridad sea exactamente de 4 dígitos numéricos.
 */
export function isValidPin4(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

/**
 * Filtra ventas para la vista de Historial / Auditoría interna por búsqueda,
 * rango de fechas (YYYY-MM-DD local), método de pago y operador que atendió.
 */
export function filterVentasAuditoria(
  ventas: VentaInterna[],
  filtros: {
    busqueda?: string;
    metodoPago?: 'Todos' | 'Efectivo' | 'Transferencia' | 'Fiado';
    operador?: string;
    fechaDesde?: string;
    fechaHasta?: string;
  }
): VentaInterna[] {
  const q = (filtros.busqueda || '').trim().toLowerCase();
  const metodo = filtros.metodoPago || 'Todos';
  const operador = (filtros.operador || '').trim();
  const desde = (filtros.fechaDesde || '').trim();
  const hasta = (filtros.fechaHasta || '').trim();

  return ventas.filter((v) => {
    if (metodo !== 'Todos' && v.metodoPago !== metodo) return false;
    if (operador && operador !== 'Todos' && v.atendidoPor !== operador) return false;

    if (desde || hasta) {
      const d = new Date(v.fecha);
      if (Number.isNaN(d.getTime())) return false;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (desde && key < desde) return false;
      if (hasta && key > hasta) return false;
    }

    if (!q) return true;
    return (
      formatTicketNumber(v.numeroTicket).toLowerCase().includes(q) ||
      v.clienteNombre.toLowerCase().includes(q) ||
      v.atendidoPor.toLowerCase().includes(q)
    );
  });
}

/**
 * Genera un respaldo JSON legible de todo el estado interno del negocio
 * (sin incluir PINs en texto plano innecesario).
 */
export function buildJsonBackup(payload: {
  negocio: { nombreComercial: string; nit: string; propietarios: string };
  ventas: VentaInterna[];
  gastos: GastoMenor[];
  compras: CompraProveedor[];
  abonos: AbonoFiado[];
  cierresCount: number;
  productosCount: number;
  clientesCount: number;
}): string {
  return JSON.stringify(
    {
      generadoEn: new Date().toISOString(),
      regimen: 'Código 49 - No responsable de IVA',
      ...payload,
    },
    null,
    2
  );
}

