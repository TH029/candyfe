import {
  AbonoFiado,
  AuditEvent,
  BilleteraTransferencia,
  CarritoItem,
  CarritoPausado,
  CierreCaja,
  ClienteInterno,
  CompraProveedor,
  ConfiguracionNegocio,
  Cotizacion,
  EncargoCliente,
  EstadoPedido,
  GastoMenor,
  IngresoBase,
  MermaInventario,
  MetodoPagoInterno,
  NotaMostrador,
  PedidoLlegada,
  ProductoInterno,
  Proveedor,
  RedondeoCop,
  RelevoTurno,
  RetiroEfectivo,
  UsuarioInterno,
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
 * Normaliza un código de barras o SKU para búsqueda/escáner USB:
 * ignora espacios externos e internos accidentales y mayúsculas/minúsculas.
 */
export function normalizeScanCode(raw: string): string {
  return String(raw ?? '').replace(/\s+/g, '').toUpperCase();
}

/**
 * Resuelve el precio unitario según volumen (mayorista) si aplica.
 * Nunca sobrescribe un precio editado manualmente en el carrito.
 */
export function resolveVolumeUnitPrice(
  product: Pick<ProductoInterno, 'precioVentaFinal' | 'cantidadMinMayorista' | 'precioMayorista'>,
  cantidad: number
): { unitPrice: number; isWholesale: boolean } {
  const base = Math.max(0, Math.round(Number(product.precioVentaFinal) || 0));
  const minQty = Math.floor(Number(product.cantidadMinMayorista) || 0);
  const wholesale = Math.round(Number(product.precioMayorista) || 0);
  if (minQty >= 2 && wholesale > 0 && cantidad >= minQty) {
    return { unitPrice: wholesale, isWholesale: true };
  }
  return { unitPrice: base, isWholesale: false };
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
 * Aplica descuento puntual ($ o %) y redondeo opcional COP (50 o 100).
 * Siempre garantiza total >= 0 y reporta si excede el tope configurado.
 */
export function calculateDiscountAndRounding(params: {
  subtotal: number;
  descuentoTipo?: 'cop' | 'pct';
  descuentoValor?: number;
  redondeoCop?: RedondeoCop;
  topeDescuentoPct?: number;
  topeDescuentoCop?: number;
}): {
  subtotal: number;
  descuentoCop: number;
  trasDescuento: number;
  redondeoCop: number;
  totalPagar: number;
  excedeTope: boolean;
} {
  const subtotal = Math.max(0, Math.round(Number(params.subtotal) || 0));
  const tipo = params.descuentoTipo || 'cop';
  const rawVal = Math.max(0, Number(params.descuentoValor) || 0);
  const topePct = Number.isFinite(params.topeDescuentoPct)
    ? Math.max(0, params.topeDescuentoPct as number)
    : 5;
  const topeCop = Number.isFinite(params.topeDescuentoCop)
    ? Math.max(0, Math.round(params.topeDescuentoCop as number))
    : 1000;

  const descuentoCalculado =
    tipo === 'pct' ? Math.round((subtotal * Math.min(100, rawVal)) / 100) : Math.round(rawVal);
  const descuentoCop = Math.min(subtotal, Math.max(0, descuentoCalculado));
  const trasDescuento = Math.max(0, subtotal - descuentoCop);

  const paso = params.redondeoCop === 50 || params.redondeoCop === 100 ? params.redondeoCop : 0;
  let totalPagar = trasDescuento;
  let redondeoCop = 0;
  if (paso > 0 && trasDescuento > 0) {
    const rounded = Math.round(trasDescuento / paso) * paso;
    redondeoCop = rounded - trasDescuento;
    totalPagar = Math.max(0, rounded);
  }

  const maxPermitidoCop = Math.max(topeCop, Math.round((subtotal * topePct) / 100));
  const excedeTope = descuentoCop > 0 && descuentoCop > maxPermitidoCop;

  return {
    subtotal,
    descuentoCop,
    trasDescuento,
    redondeoCop,
    totalPagar,
    excedeTope,
  };
}

/**
 * Calcula cuántos combos/kits completos se pueden armar según el stock actual de sus componentes.
 */
export function getComboAvailableStock(
  combo: ProductoInterno,
  productos: ProductoInterno[]
): number {
  if (!combo.esCombo || !combo.componentesCombo || combo.componentesCombo.length === 0) {
    return combo.esServicio ? 999999 : Math.max(0, Math.floor(combo.stockActual));
  }
  let minAvailable = Infinity;
  for (const comp of combo.componentesCombo) {
    const target = productos.find((p) => p.id === comp.productId);
    if (!target) {
      minAvailable = 0;
      break;
    }
    if (target.esServicio) continue;
    const req = Math.max(1, Number(comp.cantidad) || 1);
    const possible = Math.floor(Math.max(0, target.stockActual) / req);
    if (possible < minAvailable) minAvailable = possible;
  }
  return minAvailable === Infinity ? 999999 : Math.max(0, minAvailable);
}

/**
 * Expande una línea de venta/carrito en sus movimientos de inventario físico
 * (si es combo, devuelve sus componentes físicos multiplicados por la cantidad vendida).
 */
export function expandStockDeltaItems(
  item: {
    productId: string;
    cantidad: number;
    esItemLibre?: boolean;
    esCombo?: boolean;
    componentesCombo?: Array<{ productId: string; cantidad: number }>;
  },
  productos: ProductoInterno[]
): Array<{ productId: string; cantidad: number }> {
  if (isFreeSaleItem(item)) return [];
  const qty = Math.max(0, Number(item.cantidad) || 0);
  if (qty <= 0) return [];

  const prod = productos.find((p) => p.id === item.productId);
  const isCombo = Boolean(item.esCombo || prod?.esCombo);
  const componentes = item.componentesCombo || prod?.componentesCombo;

  if (isCombo && componentes && componentes.length > 0) {
    return componentes
      .map((c) => ({
        productId: c.productId,
        cantidad: Number((Math.max(0, c.cantidad) * qty).toFixed(2)),
      }))
      .filter((c) => {
        const target = productos.find((p) => p.id === c.productId);
        return target && !target.esServicio && c.cantidad > 0;
      });
  }

  if (prod?.esServicio) return [];
  return [{ productId: item.productId, cantidad: qty }];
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
 * Calcula el costo unitario redondeado a COP (y exacto a 2 decimales) a partir
 * del costo total de una compra por caja/paquete con IVA incluido y el factor de conversión.
 */
export function calculateBoxUnitCost(
  costoTotalCompra: number,
  factorConversion: number
): {
  costoUnitarioRedondeado: number;
  costoUnitarioExacto: number;
} {
  const total = Math.max(0, parseSafeNumber(costoTotalCompra));
  const factor = Math.max(0, Math.floor(parseSafeNumber(factorConversion)));
  if (total <= 0 || factor <= 0) {
    return { costoUnitarioRedondeado: 0, costoUnitarioExacto: 0 };
  }
  const exact = total / factor;
  return {
    costoUnitarioRedondeado: Math.round(exact),
    costoUnitarioExacto: Number(exact.toFixed(2)),
  };
}

/**
 * Calcula ganancia unitaria en COP, margen sobre venta (%), margen sobre costo (%)
 * y ganancia proyectada por caja/paquete según el factor de conversión.
 */
export function calculateProductProfitability(params: {
  precioVentaFinal: number;
  costoUnitarioConIva: number;
  factorConversion: number;
}): {
  gananciaUnitaria: number;
  margenSobreVentaPct: number;
  margenSobreCostoPct: number;
  gananciaPorCaja: number;
  factorUsado: number;
  estado: 'perdida' | 'empate' | 'bajo' | 'ok';
} {
  const precio = Math.max(0, Math.round(parseSafeNumber(params.precioVentaFinal)));
  const costo = Math.max(0, Math.round(parseSafeNumber(params.costoUnitarioConIva)));
  const factorUsado = Math.max(1, Math.floor(parseSafeNumber(params.factorConversion) || 1));
  const gananciaUnitaria = precio - costo;
  const margenSobreVentaPct =
    precio > 0 ? Number(((gananciaUnitaria / precio) * 100).toFixed(1)) : 0;
  const margenSobreCostoPct =
    costo > 0 ? Number(((gananciaUnitaria / costo) * 100).toFixed(1)) : 0;
  const gananciaPorCaja = Math.round(gananciaUnitaria * factorUsado);

  let estado: 'perdida' | 'empate' | 'bajo' | 'ok' = 'ok';
  if (gananciaUnitaria < 0) estado = 'perdida';
  else if (gananciaUnitaria === 0) estado = 'empate';
  else if (margenSobreVentaPct < 15) estado = 'bajo';

  return {
    gananciaUnitaria,
    margenSobreVentaPct,
    margenSobreCostoPct,
    gananciaPorCaja,
    factorUsado,
    estado,
  };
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

export function getLocalDateKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getTodayLocalKey(): string {
  return getLocalDateKey(new Date());
}

export function getPreviousLocalDateKey(refKey = getTodayLocalKey()): string {
  const [y, m, d] = refKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) - 1);
  return getLocalDateKey(dt);
}

export type QuickDateRangeKey = 'hoy' | 'ayer' | 'ultimos7' | 'mes' | 'todo';

export function formatLocalDateDMY(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const [y, m, d] = parts;
  if (!y || !m || !d) return dateKey;
  return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
}

export function getQuickDateRangeBounds(
  preset: QuickDateRangeKey,
  todayKey = getTodayLocalKey()
): { fechaDesde: string; fechaHasta: string } {
  if (preset === 'hoy') {
    return { fechaDesde: todayKey, fechaHasta: todayKey };
  }
  if (preset === 'ayer') {
    const yesterday = getPreviousLocalDateKey(todayKey);
    return { fechaDesde: yesterday, fechaHasta: yesterday };
  }
  if (preset === 'ultimos7') {
    const [y, m, d] = todayKey.split('-').map(Number);
    const start = new Date(y, (m || 1) - 1, (d || 1) - 6);
    return { fechaDesde: getLocalDateKey(start), fechaHasta: todayKey };
  }
  if (preset === 'mes') {
    const [y, m] = todayKey.split('-');
    return { fechaDesde: `${y}-${m}-01`, fechaHasta: todayKey };
  }
  return { fechaDesde: '', fechaHasta: '' };
}

export interface VentasDiaGroup {
  dateKey: string;
  label: string;
  ventas: VentaInterna[];
  cantidadTickets: number;
  totalVendido: number;
}

/**
 * Agrupa comprobantes por fecha calendario local (sin hora), ordenados del día
 * más reciente al más antiguo. Solo suma ventas 'Registrada' en totalVendido
 * y nunca expone costos ni ganancias.
 */
export function groupVentasByLocalDay(
  ventas: VentaInterna[],
  todayKey = getTodayLocalKey()
): VentasDiaGroup[] {
  const yesterdayKey = getPreviousLocalDateKey(todayKey);
  const map = new Map<string, VentaInterna[]>();

  for (const v of ventas) {
    const key = getLocalDateKey(v.fecha) || 'sin-fecha';
    const existing = map.get(key);
    if (existing) existing.push(v);
    else map.set(key, [v]);
  }

  const keys = Array.from(map.keys()).sort((a, b) => {
    if (a === 'sin-fecha') return 1;
    if (b === 'sin-fecha') return -1;
    return b.localeCompare(a);
  });

  return keys.map((dateKey) => {
    const dayVentas = (map.get(dateKey) || []).slice().sort((a, b) => {
      const ta = new Date(a.fecha).getTime() || 0;
      const tb = new Date(b.fecha).getTime() || 0;
      return tb - ta;
    });
    const dmy = dateKey === 'sin-fecha' ? 'Sin fecha' : formatLocalDateDMY(dateKey);
    const label =
      dateKey === todayKey
        ? `Hoy · ${dmy}`
        : dateKey === yesterdayKey
          ? `Ayer · ${dmy}`
          : dmy;
    const totalVendido = dayVentas
      .filter((v) => v.estado === 'Registrada')
      .reduce((sum, v) => sum + v.totalPagar, 0);
    return {
      dateKey,
      label,
      ventas: dayVentas,
      cantidadTickets: dayVentas.length,
      totalVendido,
    };
  });
}

export type DesgloseTransferenciaKey = BilleteraTransferencia | 'Sin especificar';

export interface ResumenCierreCaja {
  totalEfectivo: number;
  totalEfectivoMixto: number;
  totalTransferencia: number;
  totalTransferenciaMixto: number;
  totalFiado: number;
  totalVentas: number;
  cantidadTickets: number;
  totalAbonosEfectivo: number;
  totalAbonosTransferencia: number;
  totalIngresosBase: number;
  totalGastosMenores: number;
  totalRetiros: number;
  totalDevolucionesEfectivo: number;
  totalComprasEfectivoCaja: number;
  efectivoEsperado: number;
  diferencia: number;
  desgloseTransferencias: Record<DesgloseTransferenciaKey, number>;
}

/**
 * FÓRMULA ÚNICA CENTRALIZADA DEL CUADRE DE CAJA:
 * efectivoEsperado =
 *   baseInicial
 *   + ventasEfectivo (incluye porción efectivo de pagos Mixto, sin anuladas)
 *   + abonosEfectivo (incluye abonos/pagos en efectivo de encargos, sin duplicar)
 *   + ingresosBase
 *   - gastosMenores
 *   - retiros
 *   - devolucionesEfectivo
 *   - comprasEfectivoCaja
 */
export function calculateExpectedCash(params: {
  baseInicial: number;
  ventasEfectivo: number;
  abonosEfectivo: number;
  ingresosBase?: number;
  gastosMenores: number;
  retiros?: number;
  devolucionesEfectivo?: number;
  comprasEfectivoCaja?: number;
}): number {
  const base = Math.max(0, Math.round(Number(params.baseInicial) || 0));
  const ve = Math.max(0, Math.round(Number(params.ventasEfectivo) || 0));
  const ae = Math.max(0, Math.round(Number(params.abonosEfectivo) || 0));
  const ib = Math.max(0, Math.round(Number(params.ingresosBase) || 0));
  const gm = Math.max(0, Math.round(Number(params.gastosMenores) || 0));
  const rt = Math.max(0, Math.round(Number(params.retiros) || 0));
  const dev = Math.max(0, Math.round(Number(params.devolucionesEfectivo) || 0));
  const cmp = Math.max(0, Math.round(Number(params.comprasEfectivoCaja) || 0));
  return base + ve + ae + ib - gm - rt - dev - cmp;
}

/**
 * Cuadre automático diario de caja usando la fórmula única centralizada.
 */
export function calculateCashCloseSummary(params: {
  fechaKey: string;
  baseInicial: number;
  efectivoContado: number;
  ventas: VentaInterna[];
  gastos: GastoMenor[];
  abonos: AbonoFiado[];
  retiros?: RetiroEfectivo[];
  ingresosBase?: IngresoBase[];
  compras?: CompraProveedor[];
}): ResumenCierreCaja {
  const {
    fechaKey,
    baseInicial,
    efectivoContado,
    ventas,
    gastos,
    abonos,
    retiros = [],
    ingresosBase = [],
    compras = [],
  } = params;

  const ventasDia = ventas.filter(
    (v) => v.estado === 'Registrada' && isSameLocalDate(v.fecha, fechaKey)
  );
  const gastosDia = gastos.filter((g) => isSameLocalDate(g.fecha, fechaKey));
  const abonosDia = abonos.filter((a) => isSameLocalDate(a.fecha, fechaKey));
  const retirosDia = retiros.filter((r) => isSameLocalDate(r.fecha, fechaKey));
  const ingresosDia = ingresosBase.filter((i) => isSameLocalDate(i.fecha, fechaKey));
  const comprasEfectivoDia = compras.filter(
    (c) => c.origenPago === 'Efectivo de caja' && isSameLocalDate(c.fecha, fechaKey)
  );

  let totalEfectivo = 0;
  let totalEfectivoMixto = 0;
  let totalTransferencia = 0;
  let totalTransferenciaMixto = 0;
  let totalFiado = 0;

  const desgloseTransferencias: Record<DesgloseTransferenciaKey, number> = {
    Nequi: 0,
    Daviplata: 0,
    Bancolombia: 0,
    Otro: 0,
    'Sin especificar': 0,
  };

  const addTransfer = (v: VentaInterna, amount: number) => {
    const key: DesgloseTransferenciaKey =
      v.billeteraTransferencia === 'Nequi' ||
      v.billeteraTransferencia === 'Daviplata' ||
      v.billeteraTransferencia === 'Bancolombia' ||
      v.billeteraTransferencia === 'Otro'
        ? v.billeteraTransferencia
        : 'Sin especificar';
    desgloseTransferencias[key] += amount;
  };

  for (const v of ventasDia) {
    if (v.metodoPago === 'Efectivo') {
      totalEfectivo += v.totalPagar;
    } else if (v.metodoPago === 'Transferencia') {
      totalTransferencia += v.totalPagar;
      addTransfer(v, v.totalPagar);
    } else if (v.metodoPago === 'Fiado') {
      totalFiado += v.totalPagar;
    } else if (v.metodoPago === 'Mixto') {
      const mEf = Math.max(0, Math.round(Number(v.montoEfectivo) || 0));
      const mTr = Math.max(0, Math.round(Number(v.montoTransferencia) || 0));
      totalEfectivo += mEf;
      totalEfectivoMixto += mEf;
      totalTransferencia += mTr;
      totalTransferenciaMixto += mTr;
      if (mTr > 0) addTransfer(v, mTr);
    }
  }

  // Devoluciones parciales pagadas en efectivo ocurridas en este día (sobre cualquier venta registrada)
  let totalDevolucionesEfectivo = 0;
  for (const v of ventas) {
    if (!v.devoluciones || v.devoluciones.length === 0) continue;
    for (const dev of v.devoluciones) {
      if (dev.medioReembolso === 'Efectivo' && isSameLocalDate(dev.fecha, fechaKey)) {
        totalDevolucionesEfectivo += Math.max(0, Math.round(Number(dev.totalDevuelto) || 0));
      }
    }
  }

  const totalAbonosEfectivo = abonosDia
    .filter((a) => a.metodoPago === 'Efectivo')
    .reduce((sum, a) => sum + a.monto, 0);
  const totalAbonosTransferencia = abonosDia
    .filter((a) => a.metodoPago === 'Transferencia')
    .reduce((sum, a) => sum + a.monto, 0);

  const totalGastosMenores = gastosDia.reduce((sum, g) => sum + g.monto, 0);
  const totalRetiros = retirosDia.reduce((sum, r) => sum + r.monto, 0);
  const totalIngresosBase = ingresosDia.reduce((sum, i) => sum + i.monto, 0);
  const totalComprasEfectivoCaja = comprasEfectivoDia.reduce(
    (sum, c) => sum + Math.max(0, Math.round(Number(c.costoTotalConIva) || 0)),
    0
  );

  const safeContado = Math.max(0, Math.round(Number(efectivoContado) || 0));

  const efectivoEsperado = calculateExpectedCash({
    baseInicial,
    ventasEfectivo: totalEfectivo,
    abonosEfectivo: totalAbonosEfectivo,
    ingresosBase: totalIngresosBase,
    gastosMenores: totalGastosMenores,
    retiros: totalRetiros,
    devolucionesEfectivo: totalDevolucionesEfectivo,
    comprasEfectivoCaja: totalComprasEfectivoCaja,
  });

  const diferencia = safeContado - efectivoEsperado;

  return {
    totalEfectivo,
    totalEfectivoMixto,
    totalTransferencia,
    totalTransferenciaMixto,
    totalFiado,
    totalVentas: totalEfectivo + totalTransferencia + totalFiado,
    cantidadTickets: ventasDia.length,
    totalAbonosEfectivo,
    totalAbonosTransferencia,
    totalIngresosBase,
    totalGastosMenores,
    totalRetiros,
    totalDevolucionesEfectivo,
    totalComprasEfectivoCaja,
    efectivoEsperado,
    diferencia,
    desgloseTransferencias,
  };
}

export interface ResumenMensual {
  mes: string; // YYYY-MM
  cantidadTickets: number;
  totalVentasBrutas: number;
  totalEfectivo: number;
  totalTransferencia: number;
  totalFiado: number;
  totalAbonosEfectivo: number;
  totalAbonosTransferencia: number;
  totalIngresosBase: number;
  totalGastosMenores: number;
  totalRetiros: number;
  totalDevolucionesEfectivo: number;
  totalComprasEfectivoCaja: number;
  totalComprasProveedores: number;
  utilidadEstimada: number | null; // null si ningún ítem tiene costo guardado
  diasConVentas: Array<{
    fecha: string;
    tickets: number;
    ventas: number;
    gastos: number;
    retiros: number;
  }>;
}

/**
 * Resumen mensual consolidado (YYYY-MM) respetando la fórmula única.
 */
export function calculateMonthlySummary(params: {
  mesKey: string; // YYYY-MM
  ventas: VentaInterna[];
  gastos: GastoMenor[];
  abonos: AbonoFiado[];
  retiros?: RetiroEfectivo[];
  ingresosBase?: IngresoBase[];
  compras?: CompraProveedor[];
  productos?: ProductoInterno[];
}): ResumenMensual {
  const {
    mesKey,
    ventas,
    gastos,
    abonos,
    retiros = [],
    ingresosBase = [],
    compras = [],
    productos = [],
  } = params;

  const inMonth = (iso: string) => getLocalDateKey(iso).startsWith(mesKey);
  const ventasMes = ventas.filter((v) => v.estado === 'Registrada' && inMonth(v.fecha));
  const gastosMes = gastos.filter((g) => inMonth(g.fecha));
  const abonosMes = abonos.filter((a) => inMonth(a.fecha));
  const retirosMes = retiros.filter((r) => inMonth(r.fecha));
  const ingresosMes = ingresosBase.filter((i) => inMonth(i.fecha));
  const comprasMes = compras.filter((c) => inMonth(c.fecha));

  let totalEfectivo = 0;
  let totalTransferencia = 0;
  let totalFiado = 0;
  let costKnownItems = 0;
  let ventaConCosto = 0;
  let costoConCosto = 0;

  const daysMap = new Map<
    string,
    { fecha: string; tickets: number; ventas: number; gastos: number; retiros: number }
  >();
  const ensureDay = (fecha: string) => {
    let row = daysMap.get(fecha);
    if (!row) {
      row = { fecha, tickets: 0, ventas: 0, gastos: 0, retiros: 0 };
      daysMap.set(fecha, row);
    }
    return row;
  };

  for (const v of ventasMes) {
    const dk = getLocalDateKey(v.fecha);
    const row = ensureDay(dk);
    row.tickets += 1;
    row.ventas += v.totalPagar;

    if (v.metodoPago === 'Efectivo') totalEfectivo += v.totalPagar;
    else if (v.metodoPago === 'Transferencia') totalTransferencia += v.totalPagar;
    else if (v.metodoPago === 'Fiado') totalFiado += v.totalPagar;
    else if (v.metodoPago === 'Mixto') {
      totalEfectivo += Math.max(0, Math.round(Number(v.montoEfectivo) || 0));
      totalTransferencia += Math.max(0, Math.round(Number(v.montoTransferencia) || 0));
    }

    for (const item of v.items) {
      const prod = productos.find((p) => p.id === item.productId);
      const unitCost =
        typeof item.costoUnitarioSnapshot === 'number'
          ? item.costoUnitarioSnapshot
          : prod && !prod.esServicio
            ? prod.costoUnitarioConIva
            : 0;
      if (unitCost > 0) {
        costKnownItems += 1;
        const netQty = Math.max(0, item.cantidad - (item.cantidadDevuelta || 0));
        ventaConCosto += Math.round(netQty * item.valorUnitario);
        costoConCosto += Math.round(netQty * unitCost);
      }
    }
  }

  let totalDevolucionesEfectivo = 0;
  for (const v of ventas) {
    if (!v.devoluciones) continue;
    for (const dev of v.devoluciones) {
      if (dev.medioReembolso === 'Efectivo' && inMonth(dev.fecha)) {
        totalDevolucionesEfectivo += Math.max(0, Math.round(Number(dev.totalDevuelto) || 0));
      }
    }
  }

  for (const g of gastosMes) {
    ensureDay(getLocalDateKey(g.fecha)).gastos += g.monto;
  }
  for (const r of retirosMes) {
    ensureDay(getLocalDateKey(r.fecha)).retiros += r.monto;
  }

  const totalAbonosEfectivo = abonosMes
    .filter((a) => a.metodoPago === 'Efectivo')
    .reduce((s, a) => s + a.monto, 0);
  const totalAbonosTransferencia = abonosMes
    .filter((a) => a.metodoPago === 'Transferencia')
    .reduce((s, a) => s + a.monto, 0);
  const totalIngresosBase = ingresosMes.reduce((s, i) => s + i.monto, 0);
  const totalGastosMenores = gastosMes.reduce((s, g) => s + g.monto, 0);
  const totalRetiros = retirosMes.reduce((s, r) => s + r.monto, 0);
  const totalComprasProveedores = comprasMes.reduce((s, c) => s + c.costoTotalConIva, 0);
  const totalComprasEfectivoCaja = comprasMes
    .filter((c) => c.origenPago === 'Efectivo de caja')
    .reduce((s, c) => s + c.costoTotalConIva, 0);

  return {
    mes: mesKey,
    cantidadTickets: ventasMes.length,
    totalVentasBrutas: totalEfectivo + totalTransferencia + totalFiado,
    totalEfectivo,
    totalTransferencia,
    totalFiado,
    totalAbonosEfectivo,
    totalAbonosTransferencia,
    totalIngresosBase,
    totalGastosMenores,
    totalRetiros,
    totalDevolucionesEfectivo,
    totalComprasEfectivoCaja,
    totalComprasProveedores,
    utilidadEstimada: costKnownItems > 0 ? ventaConCosto - costoConCosto - totalGastosMenores : null,
    diasConVentas: Array.from(daysMap.values()).sort((a, b) => a.fecha.localeCompare(b.fecha)),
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
 * CSV mensual resumido compatible con Excel (UTF-8 con BOM y separador ";").
 */
export function buildMonthlyCsv(params: {
  nombreNegocio: string;
  nit: string;
  resumen: ResumenMensual;
}): string {
  const { nombreNegocio, nit, resumen } = params;
  const lines: string[] = [
    [
      escapeCsvCell(nombreNegocio),
      escapeCsvCell(`NIT: ${nit}`),
      escapeCsvCell(`Resumen mensual ${resumen.mes}`),
      escapeCsvCell('Código 49 - No responsable de IVA'),
    ].join(';'),
    '',
    'INDICADOR;VALOR COP',
    `Tickets registrados;${resumen.cantidadTickets}`,
    `Ventas totales (sin IVA);${resumen.totalVentasBrutas}`,
    `Ventas en efectivo (incl. Mixto);${resumen.totalEfectivo}`,
    `Transferencias (incl. Mixto);${resumen.totalTransferencia}`,
    `Fiados otorgados;${resumen.totalFiado}`,
    `Abonos recibidos en efectivo;${resumen.totalAbonosEfectivo}`,
    `Abonos recibidos por transferencia;${resumen.totalAbonosTransferencia}`,
    `Ingresos / aportes de base;${resumen.totalIngresosBase}`,
    `Gastos menores operativos;-${resumen.totalGastosMenores}`,
    `Retiros / consignaciones;-${resumen.totalRetiros}`,
    `Devoluciones en efectivo;-${resumen.totalDevolucionesEfectivo}`,
    `Compras pagadas de caja;-${resumen.totalComprasEfectivoCaja}`,
    `Total compras proveedores;-${resumen.totalComprasProveedores}`,
    '',
    'FECHA;TICKETS;VENTAS COP;GASTOS COP;RETIROS COP',
    ...resumen.diasConVentas.map((d) =>
      [d.fecha, d.tickets, d.ventas, -d.gastos, -d.retiros].join(';')
    ),
  ];
  return '\uFEFF' + lines.join('\r\n');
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
  retiros?: RetiroEfectivo[];
  ingresosBase?: IngresoBase[];
}): string {
  const {
    nombreNegocio,
    nit,
    ventas,
    gastos,
    compras,
    abonos,
    retiros = [],
    ingresosBase = [],
  } = params;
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
    const extraTransf =
      v.metodoPago === 'Transferencia' || v.metodoPago === 'Mixto'
        ? [v.billeteraTransferencia, v.referenciaTransferencia ? `Ref: ${v.referenciaTransferencia}` : '']
            .filter(Boolean)
            .join(' · ')
        : '';
    const mixtoLabel =
      v.metodoPago === 'Mixto'
        ? `Efec: ${v.montoEfectivo || 0} / Transf: ${v.montoTransferencia || 0}`
        : '';
    const parts = [mixtoLabel, extraTransf].filter(Boolean).join(' · ');
    lines.push(
      [
        'VENTA',
        escapeCsvCell(v.fecha.slice(0, 10)),
        escapeCsvCell(formatTicketNumber(v.numeroTicket)),
        escapeCsvCell(v.clienteNombre),
        escapeCsvCell(
          parts
            ? `Pago: ${v.metodoPago} (${parts}) (Sin IVA)`
            : `Pago: ${v.metodoPago} (Sin IVA)`
        ),
        v.totalPagar,
      ].join(';')
    );

    if (v.devoluciones) {
      for (const dev of v.devoluciones) {
        lines.push(
          [
            'DEVOLUCION PARCIAL',
            escapeCsvCell(dev.fecha.slice(0, 10)),
            escapeCsvCell(formatTicketNumber(v.numeroTicket)),
            escapeCsvCell(v.clienteNombre),
            escapeCsvCell(`${dev.medioReembolso} - ${dev.motivo}`),
            -dev.totalDevuelto,
          ].join(';')
        );
      }
    }
  }

  for (const a of abonos) {
    lines.push(
      [
        a.origenTipo === 'encargo' ? 'ABONO ENCARGO' : 'ABONO FIADO',
        escapeCsvCell(a.fecha.slice(0, 10)),
        escapeCsvCell(a.id),
        escapeCsvCell(a.clienteNombre),
        escapeCsvCell(`${a.metodoPago} - ${a.nota}`),
        a.monto,
      ].join(';')
    );
  }

  for (const i of ingresosBase) {
    lines.push(
      [
        'INGRESO / APORTE BASE',
        escapeCsvCell(i.fecha.slice(0, 10)),
        escapeCsvCell(i.id),
        escapeCsvCell(i.registradoPor),
        escapeCsvCell(i.concepto),
        i.monto,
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

  for (const r of retiros) {
    lines.push(
      [
        'RETIRO / CONSIGNACION',
        escapeCsvCell(r.fecha.slice(0, 10)),
        escapeCsvCell(r.id),
        escapeCsvCell(r.destino),
        escapeCsvCell(`${r.concepto} (${r.registradoPor})`),
        -r.monto,
      ].join(';')
    );
  }

  for (const c of compras) {
    lines.push(
      [
        c.origenPago === 'Efectivo de caja'
          ? 'COMPRA PROVEEDOR (EFECTIVO CAJA)'
          : 'COMPRA PROVEEDOR (IVA INCLUIDO)',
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
 * Analiza rangos de páginas para calculadora rápida de copias (ej. "1-5, 14-47, 50").
 */
export function parseCopyPageRanges(raw: string): {
  totalPaginas: number;
  rangosValidados: number[];
  error?: string;
} {
  const cleaned = String(raw ?? '').trim();
  if (!cleaned) return { totalPaginas: 0, rangosValidados: [] };

  // Si es solo un número entero simple (ej. "25"), tómalo como cantidad total de páginas
  if (/^\d+$/.test(cleaned)) {
    const n = parseInt(cleaned, 10);
    if (n <= 0) return { totalPaginas: 0, rangosValidados: [], error: 'Número de páginas debe ser > 0.' };
    return { totalPaginas: n, rangosValidados: [n] };
  }

  const parts = cleaned.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
  let total = 0;
  const counts: number[] = [];

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (start <= 0 || end <= 0 || end < start) {
        return { totalPaginas: 0, rangosValidados: [], error: `Rango inválido: "${part}"` };
      }
      const count = end - start + 1;
      total += count;
      counts.push(count);
    } else if (/^\d+$/.test(part)) {
      const single = parseInt(part, 10);
      if (single <= 0) {
        return { totalPaginas: 0, rangosValidados: [], error: `Página inválida: "${part}"` };
      }
      total += 1;
      counts.push(1);
    } else {
      return { totalPaginas: 0, rangosValidados: [], error: `Formato no válido: "${part}"` };
    }
  }

  return { totalPaginas: total, rangosValidados: counts };
}

/**
 * Calcula costo total de un trabajo de copias/impresiones según páginas, juegos y doble cara.
 */
export function calculateCopyJobTotal(params: {
  paginas: number;
  juegos: number;
  dobleCara: boolean;
  precioPorCara: number;
}): {
  hojasFisicas: number;
  totalCaras: number;
  totalCop: number;
} {
  const paginas = Math.max(0, Math.floor(Number(params.paginas) || 0));
  const juegos = Math.max(1, Math.floor(Number(params.juegos) || 1));
  const precio = Math.max(0, Math.round(Number(params.precioPorCara) || 0));
  const hojasPorJuego = params.dobleCara ? Math.ceil(paginas / 2) : paginas;
  const hojasFisicas = hojasPorJuego * juegos;
  const totalCaras = paginas * juegos;
  const totalCop = totalCaras * precio;
  return { hojasFisicas, totalCaras, totalCop };
}

/**
 * Calcula cobro de cronómetro opcional de computador / internet.
 */
export function calculateTimerCharge(params: {
  elapsedMs: number;
  tarifaHora: number;
  tarifaMinima: number;
  redondeoCop?: RedondeoCop;
}): { minutos: number; cobroCop: number } {
  const minutos = Math.max(0, Math.ceil(Math.max(0, params.elapsedMs) / 60000));
  const hora = Math.max(0, Math.round(Number(params.tarifaHora) || 0));
  const minCobro = Math.max(0, Math.round(Number(params.tarifaMinima) || 0));
  if (minutos === 0) return { minutos: 0, cobroCop: 0 };
  const raw = Math.max(minCobro, Math.round((minutos / 60) * hora));
  const step = params.redondeoCop === 50 || params.redondeoCop === 100 ? params.redondeoCop : 100;
  const cobroCop = Math.ceil(raw / step) * step;
  return { minutos, cobroCop };
}

/**
 * Calcula total físico del arqueo por denominaciones COP.
 */
export function calculateArqueoTotal(counts: Record<string, number>): number {
  let total = 0;
  for (const [denom, qty] of Object.entries(counts)) {
    const normalizedDenom = denom.replace(/^[BM]:/i, '');
    const d = Math.max(0, Number(normalizedDenom) || 0);
    const q = Math.max(0, Math.floor(Number(qty) || 0));
    total += d * q;
  }
  return Math.round(total);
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
 * Filtra ventas para la vista de Historial / Auditoría interna por búsqueda
 * (ticket, cliente, operador, nombres de productos y monto sin "$" ni puntos),
 * rango de fechas (YYYY-MM-DD local), método de pago y operador que atendió.
 */
export function filterVentasAuditoria(
  ventas: VentaInterna[],
  filtros: {
    busqueda?: string;
    metodoPago?: 'Todos' | MetodoPagoInterno;
    operador?: string;
    fechaDesde?: string;
    fechaHasta?: string;
  }
): VentaInterna[] {
  const q = (filtros.busqueda || '').trim().toLowerCase();
  const qDigits = q.replace(/[$\s.,]/g, '');
  const isAmountQuery = /^\d+$/.test(qDigits) && qDigits.length >= 2;
  const metodo = filtros.metodoPago || 'Todos';
  const operador = (filtros.operador || '').trim();
  const desde = (filtros.fechaDesde || '').trim();
  const hasta = (filtros.fechaHasta || '').trim();

  return ventas.filter((v) => {
    if (metodo !== 'Todos' && v.metodoPago !== metodo) return false;
    if (operador && operador !== 'Todos' && v.atendidoPor !== operador) return false;

    if (desde || hasta) {
      const key = getLocalDateKey(v.fecha);
      if (!key) return false;
      if (desde && key < desde) return false;
      if (hasta && key > hasta) return false;
    }

    if (!q) return true;
    if (formatTicketNumber(v.numeroTicket).toLowerCase().includes(q)) return true;
    if (v.clienteNombre.toLowerCase().includes(q)) return true;
    if (v.atendidoPor.toLowerCase().includes(q)) return true;
    if (v.items.some((i) => i.descripcion.toLowerCase().includes(q))) return true;
    if (isAmountQuery && String(Math.round(v.totalPagar)).includes(qDigits)) return true;
    return false;
  });
}

export interface RotationEntry {
  productId: string;
  nombre: string;
  unidades: number;
  ingresos: number;
  gananciaEstimada: number | null;
}

export interface RotationTotals {
  totalUnidades: number;
  totalIngresos: number;
  utilidadTotal: number | null;
}

/**
 * Construye ranking de rotación de artículos/servicios en hoy, 7d, 30d o todo el historial.
 */
export function buildRotationSummary(params: {
  ventas: VentaInterna[];
  productos: ProductoInterno[];
  periodo: 'hoy' | '7d' | '30d' | 'todo';
  nowMs?: number;
}): RotationEntry[] {
  const now = params.nowMs ?? Date.now();
  const todayKey =
    params.nowMs !== undefined ? getLocalDateKey(new Date(now)) : getTodayLocalKey();
  const cutoffMs =
    params.periodo === '7d'
      ? now - 7 * 86400000
      : params.periodo === '30d'
        ? now - 30 * 86400000
        : 0;

  const map = new Map<string, RotationEntry & { hasCost: boolean; costoTotal: number }>();

  for (const v of params.ventas) {
    if (v.estado !== 'Registrada') continue;
    if (params.periodo === 'hoy') {
      if (getLocalDateKey(v.fecha) !== todayKey) continue;
    } else if (cutoffMs > 0) {
      const t = new Date(v.fecha).getTime();
      if (Number.isNaN(t) || t < cutoffMs) continue;
    }
    for (const item of v.items) {
      const netQty = Math.max(0, item.cantidad - (item.cantidadDevuelta || 0));
      if (netQty <= 0) continue;
      const prod = params.productos.find((p) => p.id === item.productId);
      const unitCost =
        typeof item.costoUnitarioSnapshot === 'number'
          ? item.costoUnitarioSnapshot
          : prod && !prod.esServicio
            ? prod.costoUnitarioConIva
            : 0;
      const prev = map.get(item.productId) || {
        productId: item.productId,
        nombre: item.descripcion,
        unidades: 0,
        ingresos: 0,
        gananciaEstimada: null,
        hasCost: false,
        costoTotal: 0,
      };
      prev.unidades += netQty;
      prev.ingresos += Math.round(netQty * item.valorUnitario);
      if (unitCost > 0) {
        prev.hasCost = true;
        prev.costoTotal += Math.round(netQty * unitCost);
      }
      map.set(item.productId, prev);
    }
  }

  return Array.from(map.values())
    .map((e) => ({
      productId: e.productId,
      nombre: e.nombre,
      unidades: e.unidades,
      ingresos: e.ingresos,
      gananciaEstimada: e.hasCost ? e.ingresos - e.costoTotal : null,
    }))
    .sort((a, b) => b.unidades - a.unidades);
}

/**
 * Resume totales agregados de unidades, facturación y utilidad del ranking.
 */
export function summarizeRotationTotals(entries: RotationEntry[]): RotationTotals {
  let totalUnidades = 0;
  let totalIngresos = 0;
  let hasProfit = false;
  let utilidadTotal = 0;

  for (const e of entries) {
    totalUnidades += e.unidades;
    totalIngresos += e.ingresos;
    if (e.gananciaEstimada !== null) {
      hasProfit = true;
      utilidadTotal += e.gananciaEstimada;
    }
  }

  return {
    totalUnidades,
    totalIngresos,
    utilidadTotal: hasProfit ? utilidadTotal : null,
  };
}

/**
 * Normaliza entradas numéricas (comas/puntos de miles/decimales, $, espacios,
 * strings vacíos, null/undefined o NaN) devolviendo siempre un número finito seguro.
 */
export function parseSafeNumber(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value === null || value === undefined) return 0;
  if (typeof value !== 'string') {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  let cleaned = value.trim().replace(/[\s\u00A0$]/g, '');
  if (!cleaned) return 0;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Formato colombiano/europeo (1.234,56) vs US (1,234.56)
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(/,/g, '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    if (/^-?\d{1,3}(,\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      cleaned = cleaned.replace(/,/g, '.');
    }
  } else if (hasDot) {
    // En COP "1.000" o "12.500" representa separador de miles, no decimal
    if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface InventoryValuation {
  /** Sumatoria de Stock actual * Costo unitario c/IVA (productos físicos activos con stock > 0 y costo > 0). */
  capitalInmovilizado: number;
  /** Sumatoria de Stock actual * Precio venta final único (productos físicos activos con stock > 0 y precio > 0). */
  valorVentaEstimado: number;
  /** Margen bruto potencial (Valor en venta - Capital inmovilizado). */
  margenBrutoPotencial: number;
  /** Cantidad de productos físicos activos con stock > 0 cuyo costo unitario c/IVA es 0 o vacío. */
  sinCostoConStock: number;
  /** Cantidad de productos físicos activos con stock > 0 y (costo <= 0 o precioVenta <= costo). */
  productosConAlerta: number;
}

/**
 * Calcula en tiempo real la valorización del inventario físico activo
 * (no servicios ni combos), tolerando datos legados con activo indefinido
 * o campos numéricos con comas, puntos, string vacío o null.
 */
export function calculateInventoryValuation(productos: ProductoInterno[]): InventoryValuation {
  let capitalTotal = 0;
  let ventaTotal = 0;
  let sinCostoConStock = 0;
  let productosConAlerta = 0;

  for (const p of productos) {
    if (!p || p.activo === false || p.esServicio || p.esCombo) continue;
    const stock = parseSafeNumber(p.stockActual);
    if (stock <= 0) continue;

    const costo = parseSafeNumber(p.costoUnitarioConIva);
    const precio = parseSafeNumber(p.precioVentaFinal);

    if (costo > 0) {
      capitalTotal += stock * costo;
    } else {
      sinCostoConStock += 1;
    }

    if (costo <= 0 || precio <= costo) {
      productosConAlerta += 1;
    }

    if (precio > 0) {
      ventaTotal += stock * precio;
    }
  }

  const capitalInmovilizado = Math.round(capitalTotal);
  const valorVentaEstimado = Math.round(ventaTotal);

  return {
    capitalInmovilizado,
    valorVentaEstimado,
    margenBrutoPotencial: valorVentaEstimado - capitalInmovilizado,
    sinCostoConStock,
    productosConAlerta,
  };
}

/**
 * Calcula en tiempo real el capital inmovilizado (sumatoria de stock * costo)
 * para productos físicos activos (no servicios ni combos).
 */
export function calculateCapitalInmovilizado(productos: ProductoInterno[]): number {
  return calculateInventoryValuation(productos).capitalInmovilizado;
}

/**
 * Resuelve la ubicación física del producto leyendo `ubicacion`, `zona` o `estante`.
 * Devuelve cadena vacía si no tiene ubicación asignada.
 */
export function getProductoUbicacion(
  p: Pick<ProductoInterno, 'ubicacion' | 'zona' | 'estante'> | null | undefined
): string {
  if (!p) return '';
  const direct = typeof p.ubicacion === 'string' ? p.ubicacion.trim() : '';
  if (direct) return direct;
  const zona = typeof p.zona === 'string' ? p.zona.trim() : '';
  const estante = typeof p.estante === 'string' ? p.estante.trim() : '';
  if (zona && estante) return `${zona} · ${estante}`;
  return zona || estante;
}

function normalizeAlertKey(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export interface DuplicateProductGroup {
  key: string;
  label: string;
  motivos: Array<'codigoBarras' | 'sku' | 'nombre'>;
  items: ProductoInterno[];
}

export interface InventoryAlertsReport {
  duplicados: DuplicateProductGroup[];
  duplicadosIds: string[];
  agotados: ProductoInterno[];
  bajoStock: ProductoInterno[];
  sinUbicacion: ProductoInterno[];
  totalAlertas: number;
}

/**
 * Detecta en tiempo real productos repetidos (por código de barras, SKU o nombre normalizado),
 * agotados (stock <= 0), con stock bajo (0 < stock <= stockMinimo) y sin ubicación física asignada.
 */
export function getInventoryAlerts(productos: ProductoInterno[]): InventoryAlertsReport {
  const activos = productos.filter((p) => p && p.activo !== false);

  // Union-Find por índice para fusionar duplicados que coincidan por código, SKU o nombre
  const n = activos.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    let c = x;
    while (parent[c] !== r) {
      const next = parent[c];
      parent[c] = r;
      c = next;
    }
    return r;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const byBarcode = new Map<string, number>();
  const bySku = new Map<string, number>();
  const byName = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const p = activos[i];
    const bc = normalizeAlertKey(p.codigoBarras);
    if (bc) {
      const prev = byBarcode.get(bc);
      if (prev !== undefined) union(prev, i);
      else byBarcode.set(bc, i);
    }
    const sku = normalizeAlertKey(p.sku);
    if (sku) {
      const prev = bySku.get(sku);
      if (prev !== undefined) union(prev, i);
      else bySku.set(sku, i);
    }
    const name = normalizeAlertKey(p.nombre);
    if (name) {
      const prev = byName.get(name);
      if (prev !== undefined) union(prev, i);
      else byName.set(name, i);
    }
  }

  const groupsMap = new Map<number, ProductoInterno[]>();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    const list = groupsMap.get(root);
    if (list) list.push(activos[i]);
    else groupsMap.set(root, [activos[i]]);
  }

  const duplicados: DuplicateProductGroup[] = [];
  const duplicadosIds: string[] = [];

  for (const items of groupsMap.values()) {
    if (items.length < 2) continue;

    const bcCounts = new Map<string, number>();
    const skuCounts = new Map<string, number>();
    const nameCounts = new Map<string, number>();
    for (const it of items) {
      const bc = normalizeAlertKey(it.codigoBarras);
      if (bc) bcCounts.set(bc, (bcCounts.get(bc) || 0) + 1);
      const sku = normalizeAlertKey(it.sku);
      if (sku) skuCounts.set(sku, (skuCounts.get(sku) || 0) + 1);
      const name = normalizeAlertKey(it.nombre);
      if (name) nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
    }

    const motivos: Array<'codigoBarras' | 'sku' | 'nombre'> = [];
    if (Array.from(bcCounts.values()).some((c) => c >= 2)) motivos.push('codigoBarras');
    if (Array.from(skuCounts.values()).some((c) => c >= 2)) motivos.push('sku');
    if (Array.from(nameCounts.values()).some((c) => c >= 2)) motivos.push('nombre');

    const first = items[0];
    duplicados.push({
      key: items.map((i) => i.id).sort().join('|'),
      label: first.nombre,
      motivos,
      items,
    });
    for (const it of items) duplicadosIds.push(it.id);
  }

  const agotados: ProductoInterno[] = [];
  const bajoStock: ProductoInterno[] = [];
  const sinUbicacion: ProductoInterno[] = [];

  for (const p of activos) {
    if (p.esServicio || p.esCombo) continue;
    const stock = parseSafeNumber(p.stockActual);
    const min = parseSafeNumber(p.stockMinimo);

    if (stock <= 0) {
      agotados.push(p);
    } else if (min > 0 && stock <= min) {
      bajoStock.push(p);
    }

    if (!getProductoUbicacion(p)) {
      sinUbicacion.push(p);
    }
  }

  return {
    duplicados,
    duplicadosIds,
    agotados,
    bajoStock,
    sinUbicacion,
    totalAlertas: duplicados.length + agotados.length + bajoStock.length + sinUbicacion.length,
  };
}

/**
 * Encuentra artículos físicos sin ventas en los últimos N días (60 o 90).
 */
export function getDormantProducts(params: {
  productos: ProductoInterno[];
  ventas: VentaInterna[];
  dias: number;
  nowMs?: number;
}): Array<ProductoInterno & { diasSinVenta: number | null }> {
  const now = params.nowMs ?? Date.now();
  const lastSale = new Map<string, number>();
  for (const v of params.ventas) {
    if (v.estado !== 'Registrada') continue;
    const t = new Date(v.fecha).getTime();
    if (Number.isNaN(t)) continue;
    for (const item of v.items) {
      const prev = lastSale.get(item.productId) || 0;
      if (t > prev) lastSale.set(item.productId, t);
    }
  }

  const out: Array<ProductoInterno & { diasSinVenta: number | null }> = [];
  for (const p of params.productos) {
    if (!p.activo || p.esServicio || p.stockActual <= 0) continue;
    const t = lastSale.get(p.id);
    if (!t) {
      out.push({ ...p, diasSinVenta: null });
      continue;
    }
    const diffDays = Math.floor((now - t) / 86400000);
    if (diffDays >= params.dias) {
      out.push({ ...p, diasSinVenta: diffDays });
    }
  }
  return out;
}

/**
 * Clasifica fecha de vencimiento de un producto (vencido / <=15 días / <=30 días).
 */
export function getExpirationStatus(
  fechaVencimiento?: string,
  nowMs = Date.now()
): { status: 'vencido' | 'critico15' | 'proximo30' | 'ok' | 'none'; dias: number | null } {
  if (!fechaVencimiento || !/^\d{4}-\d{2}-\d{2}$/.test(fechaVencimiento)) {
    return { status: 'none', dias: null };
  }
  const [y, m, d] = fechaVencimiento.split('-').map(Number);
  const exp = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59).getTime();
  const dias = Math.floor((exp - nowMs) / 86400000);
  if (dias < 0) return { status: 'vencido', dias };
  if (dias <= 15) return { status: 'critico15', dias };
  if (dias <= 30) return { status: 'proximo30', dias };
  return { status: 'ok', dias };
}

/**
 * Genera pedido sugerido para 15 días combinando rotación reciente y stock mínimo.
 */
export function getSuggestedRestockOrder(params: {
  productos: ProductoInterno[];
  ventas: VentaInterna[];
  diasObjetivo?: number;
  nowMs?: number;
}): Array<{
  producto: ProductoInterno;
  sugeridoUnidades: number;
  motivo: string;
}> {
  const diasObjetivo = params.diasObjetivo || 15;
  const rot30 = buildRotationSummary({
    ventas: params.ventas,
    productos: params.productos,
    periodo: '30d',
    nowMs: params.nowMs,
  });
  const rotMap = new Map(rot30.map((r) => [r.productId, r.unidades]));

  const rows: Array<{ producto: ProductoInterno; sugeridoUnidades: number; motivo: string }> = [];
  for (const p of params.productos) {
    if (!p.activo || p.esServicio || p.esCombo) continue;
    const vendidas30 = rotMap.get(p.id) || 0;
    const demandaProyectada = Math.ceil((vendidas30 / 30) * diasObjetivo);
    const meta = Math.max(p.stockMinimo * 2, demandaProyectada + p.stockMinimo);
    if (p.stockActual <= p.stockMinimo || (demandaProyectada > 0 && p.stockActual < demandaProyectada)) {
      const sugeridoUnidades = Math.max(1, meta - Math.floor(p.stockActual));
      rows.push({
        producto: p,
        sugeridoUnidades,
        motivo:
          p.stockActual <= p.stockMinimo
            ? `Stock bajo (${p.stockActual}/${p.stockMinimo})`
            : `Rotación ${vendidas30} und/30d`,
      });
    }
  }
  return rows.sort((a, b) => b.sugeridoUnidades - a.sugeridoUnidades);
}

/**
 * Genera plantilla CSV para importación/actualización masiva de inventario.
 */
export function buildInventoryCsvTemplate(productos: ProductoInterno[]): string {
  const lines = ['SKU;NOMBRE;CATEGORIA;COSTO_CON_IVA;PRECIO_VENTA;STOCK_ACTUAL;STOCK_MINIMO;CODIGO_BARRAS'];
  for (const p of productos.filter((x) => !x.esCombo)) {
    lines.push(
      [
        escapeCsvCell(p.sku),
        escapeCsvCell(p.nombre),
        escapeCsvCell(p.categoria),
        p.costoUnitarioConIva,
        p.precioVentaFinal,
        p.stockActual,
        p.stockMinimo,
        escapeCsvCell(p.codigoBarras),
      ].join(';')
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}

export interface InventoryCsvDiffRow {
  sku: string;
  nombre: string;
  tipo: 'nuevo' | 'actualizar';
  existingId?: string;
  precioAnterior?: number;
  precioNuevo: number;
  costoNuevo: number;
  stockNuevo: number;
  stockMinimoNuevo: number;
  categoria: string;
  codigoBarras: string;
}

/**
 * Parsea un CSV masivo (separado por ";" o ",") y devuelve el diff previo sin tocar el estado.
 */
export function parseAndDiffInventoryCsv(
  rawText: string,
  productosActuales: ProductoInterno[]
): { ok: true; rows: InventoryCsvDiffRow[]; warnings: string[] } | { ok: false; error: string } {
  const text = rawText.replace(/^\uFEFF/, '').trim();
  if (!text) return { ok: false, error: 'El archivo CSV está vacío.' };
  const rawLines = text.split(/\r?\n/).filter((l) => l.trim());
  if (rawLines.length < 2) {
    return { ok: false, error: 'El archivo debe incluir encabezado y al menos un artículo.' };
  }
  const sep = rawLines[0].includes(';') ? ';' : ',';
  const splitLine = (line: string) =>
    line.split(sep).map((cell) => cell.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));

  const bySku = new Map(productosActuales.map((p) => [normalizeScanCode(p.sku), p]));
  const rows: InventoryCsvDiffRow[] = [];
  const warnings: string[] = [];

  for (let idx = 1; idx < rawLines.length; idx++) {
    const cols = splitLine(rawLines[idx]);
    const sku = (cols[0] || '').trim().toUpperCase();
    const nombre = (cols[1] || '').trim();
    const categoria = (cols[2] || 'Miscelánea').trim();
    const costo = Math.max(0, Math.round(Number(String(cols[3] || '0').replace(/[^\d.-]/g, '')) || 0));
    const precio = Math.max(0, Math.round(Number(String(cols[4] || '0').replace(/[^\d.-]/g, '')) || 0));
    const stock = Math.max(0, Number(String(cols[5] || '0').replace(',', '.')) || 0);
    const minStock = Math.max(0, Number(String(cols[6] || '5').replace(',', '.')) || 0);
    const barcode = (cols[7] || '').trim();

    if (!sku || !nombre || precio <= 0) {
      warnings.push(`Fila ${idx + 1} omitida: SKU, nombre y precio > 0 son obligatorios.`);
      continue;
    }

    const existing = bySku.get(normalizeScanCode(sku));
    if (existing) {
      rows.push({
        sku,
        nombre,
        tipo: 'actualizar',
        existingId: existing.id,
        precioAnterior: existing.precioVentaFinal,
        precioNuevo: precio,
        costoNuevo: costo,
        stockNuevo: stock,
        stockMinimoNuevo: minStock,
        categoria: categoria || existing.categoria,
        codigoBarras: barcode || existing.codigoBarras,
      });
    } else {
      rows.push({
        sku,
        nombre,
        tipo: 'nuevo',
        precioNuevo: precio,
        costoNuevo: costo,
        stockNuevo: stock,
        stockMinimoNuevo: minStock,
        categoria,
        codigoBarras: barcode,
      });
    }
  }

  if (rows.length === 0) {
    return { ok: false, error: warnings[0] || 'No se encontraron filas válidas en el CSV.' };
  }
  return { ok: true, rows, warnings };
}

/**
 * Calcula uso aproximado de localStorage sobre un límite estimado de 5 MB.
 */
export function calculateLocalStorageUsage(
  storage?: Pick<Storage, 'length' | 'key' | 'getItem'>,
  limitBytes = 5 * 1024 * 1024
): {
  usedBytes: number;
  limitBytes: number;
  percent: number;
  warning: boolean;
} {
  let usedBytes = 0;
  try {
    const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (target) {
      for (let i = 0; i < target.length; i++) {
        const k = target.key(i);
        if (!k) continue;
        const v = target.getItem(k) || '';
        usedBytes += (k.length + v.length) * 2;
      }
    }
  } catch {
    usedBytes = 0;
  }
  const percent = limitBytes > 0 ? Math.min(100, Number(((usedBytes / limitBytes) * 100).toFixed(1))) : 0;
  return {
    usedBytes,
    limitBytes,
    percent,
    warning: percent > 75,
  };
}

/**
 * Construye JSON de archivo de un año cerrado (solo años anteriores al actual).
 */
export function buildClosedYearArchive(params: {
  year: number;
  config: ConfiguracionNegocio;
  ventas: VentaInterna[];
  gastos: GastoMenor[];
  abonos: AbonoFiado[];
  cierres: CierreCaja[];
  retiros: RetiroEfectivo[];
  ingresosBase: IngresoBase[];
  relevos: RelevoTurno[];
}): {
  archiveJson: string;
  counts: { ventas: number; gastos: number; abonos: number; cierres: number; retiros: number; ingresosBase: number };
  keep: {
    ventas: VentaInterna[];
    gastos: GastoMenor[];
    abonos: AbonoFiado[];
    cierres: CierreCaja[];
    retiros: RetiroEfectivo[];
    ingresosBase: IngresoBase[];
    relevos: RelevoTurno[];
  };
} {
  const prefix = `${params.year}-`;
  const isYear = (iso: string) => getLocalDateKey(iso).startsWith(prefix);

  const archVentas = params.ventas.filter((x) => isYear(x.fecha));
  const archGastos = params.gastos.filter((x) => isYear(x.fecha));
  const archAbonos = params.abonos.filter((x) => isYear(x.fecha));
  const archCierres = params.cierres.filter((x) => x.fecha.startsWith(prefix));
  const archRetiros = params.retiros.filter((x) => isYear(x.fecha));
  const archIngresos = params.ingresosBase.filter((x) => isYear(x.fecha));
  const archRelevos = params.relevos.filter((x) => isYear(x.fecha));

  const archiveJson = JSON.stringify(
    {
      formato: 'candyfe-archivo-anual',
      anio: params.year,
      archivadoEn: new Date().toISOString(),
      negocio: params.config.nombreComercial,
      nit: params.config.nit,
      ventas: archVentas,
      gastos: archGastos,
      abonos: archAbonos,
      cierres: archCierres,
      retiros: archRetiros,
      ingresosBase: archIngresos,
      relevos: archRelevos,
    },
    null,
    2
  );

  return {
    archiveJson,
    counts: {
      ventas: archVentas.length,
      gastos: archGastos.length,
      abonos: archAbonos.length,
      cierres: archCierres.length,
      retiros: archRetiros.length,
      ingresosBase: archIngresos.length,
    },
    keep: {
      ventas: params.ventas.filter((x) => !isYear(x.fecha)),
      gastos: params.gastos.filter((x) => !isYear(x.fecha)),
      abonos: params.abonos.filter((x) => !isYear(x.fecha)),
      cierres: params.cierres.filter((x) => !x.fecha.startsWith(prefix)),
      retiros: params.retiros.filter((x) => !isYear(x.fecha)),
      ingresosBase: params.ingresosBase.filter((x) => !isYear(x.fecha)),
      relevos: params.relevos.filter((x) => !isYear(x.fecha)),
    },
  };
}

export interface CandyfeBackupMedia {
  productoFotos?: Record<string, string>;
  operadorAvatares?: Record<string, string>;
  pedidoFotos?: Record<string, string>;
}

export interface CandyfeFullBackup {
  formato: 'candyfe-pos-backup';
  versionRespaldo: number;
  appVersion: string;
  generadoEn: string;
  regimen: string;
  incluyeFotos: boolean;
  config: ConfiguracionNegocio;
  productos: ProductoInterno[];
  proveedores: Proveedor[];
  clientes: ClienteInterno[];
  ventas: VentaInterna[];
  compras: CompraProveedor[];
  gastos: GastoMenor[];
  abonos: AbonoFiado[];
  cierres: CierreCaja[];
  pedidos: PedidoLlegada[];
  operadores: UsuarioInterno[];
  carrito: CarritoItem[];
  // Colecciones opcionales v2.0 (retrocompatibles con respaldos v1.2 Bloque A)
  retiros?: RetiroEfectivo[];
  ingresosBase?: IngresoBase[];
  relevos?: RelevoTurno[];
  cotizaciones?: Cotizacion[];
  encargos?: EncargoCliente[];
  mermas?: MermaInventario[];
  auditoria?: AuditEvent[];
  carritosPausados?: CarritoPausado[];
  notasMostrador?: NotaMostrador[];
  media?: CandyfeBackupMedia;
}

/**
 * Construye un respaldo JSON completo de todo el estado de localStorage
 * y opcionalmente incluye las imágenes comprimidas de IndexedDB.
 */
export function buildFullBackupJson(payload: {
  appVersion: string;
  generadoEn?: string;
  config: ConfiguracionNegocio;
  productos: ProductoInterno[];
  proveedores: Proveedor[];
  clientes: ClienteInterno[];
  ventas: VentaInterna[];
  compras: CompraProveedor[];
  gastos: GastoMenor[];
  abonos: AbonoFiado[];
  cierres: CierreCaja[];
  pedidos: PedidoLlegada[];
  operadores: UsuarioInterno[];
  carrito: CarritoItem[];
  retiros?: RetiroEfectivo[];
  ingresosBase?: IngresoBase[];
  relevos?: RelevoTurno[];
  cotizaciones?: Cotizacion[];
  encargos?: EncargoCliente[];
  mermas?: MermaInventario[];
  auditoria?: AuditEvent[];
  carritosPausados?: CarritoPausado[];
  notasMostrador?: NotaMostrador[];
  media?: CandyfeBackupMedia;
}): string {
  const incluyeFotos = Boolean(payload.media);
  const compactOperadores = payload.operadores.map((op) => {
    const { pin: _legacyPin, ...rest } = op;
    void _legacyPin;
    if (rest.hasCustomAvatar && rest.avatar?.startsWith('data:')) {
      return { ...rest, avatar: undefined };
    }
    return rest;
  });

  const backup: CandyfeFullBackup = {
    formato: 'candyfe-pos-backup',
    versionRespaldo: 2,
    appVersion: payload.appVersion,
    generadoEn: payload.generadoEn || new Date().toISOString(),
    regimen: 'Código 49 - No responsable de IVA',
    incluyeFotos,
    config: payload.config,
    productos: payload.productos,
    proveedores: payload.proveedores,
    clientes: payload.clientes,
    ventas: payload.ventas,
    compras: payload.compras,
    gastos: payload.gastos,
    abonos: payload.abonos,
    cierres: payload.cierres,
    pedidos: payload.pedidos,
    operadores: compactOperadores,
    carrito: payload.carrito,
    ...(payload.retiros ? { retiros: payload.retiros } : {}),
    ...(payload.ingresosBase ? { ingresosBase: payload.ingresosBase } : {}),
    ...(payload.relevos ? { relevos: payload.relevos } : {}),
    ...(payload.cotizaciones ? { cotizaciones: payload.cotizaciones } : {}),
    ...(payload.encargos ? { encargos: payload.encargos } : {}),
    ...(payload.mermas ? { mermas: payload.mermas } : {}),
    ...(payload.auditoria ? { auditoria: payload.auditoria } : {}),
    ...(payload.carritosPausados ? { carritosPausados: payload.carritosPausados } : {}),
    ...(payload.notasMostrador ? { notasMostrador: payload.notasMostrador } : {}),
    ...(payload.media ? { media: payload.media } : {}),
  };

  return JSON.stringify(backup, null, 2);
}

/**
 * Valida estrictamente un archivo JSON de respaldo antes de permitir restaurarlo.
 * - Acepta respaldos completos de v1.2 Bloque A (asumiendo [] para colecciones nuevas opcionales).
 * - Rechaza respaldos parciales antiguos para evitar sobrescribir colecciones con undefined o [].
 */
export function validateFullBackupJson(rawText: string):
  | { ok: true; backup: CandyfeFullBackup }
  | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'El archivo no tiene un formato JSON válido.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'El contenido del archivo no corresponde a un respaldo de CandyFe POS.',
    };
  }

  const obj = parsed as Record<string, unknown>;

  const requiredArrays = [
    'productos',
    'proveedores',
    'clientes',
    'ventas',
    'compras',
    'gastos',
    'abonos',
    'cierres',
    'pedidos',
    'operadores',
    'carrito',
  ] as const;

  const missingKeys = requiredArrays.filter((key) => !Array.isArray(obj[key]));
  const hasConfig =
    Boolean(obj.config) && typeof obj.config === 'object' && !Array.isArray(obj.config);

  if (obj.formato !== 'candyfe-pos-backup' || !hasConfig || missingKeys.length > 0) {
    const looksLikeLegacy =
      Array.isArray(obj.ventas) && typeof obj.productosCount === 'number' && !Array.isArray(obj.productos);
    if (looksLikeLegacy) {
      return {
        ok: false,
        error:
          'Este archivo es un respaldo parcial de una versión anterior (solo contiene resumen y conteos). No se restauró para proteger tu inventario, clientes y configuración.',
      };
    }
    return {
      ok: false,
      error:
        'El archivo no es un respaldo completo compatible de CandyFe POS. Faltan colecciones obligatorias y no se realizaron cambios.',
    };
  }

  const configObj = obj.config as Record<string, unknown>;
  if (typeof configObj.nombreComercial !== 'string' || !configObj.nombreComercial.trim()) {
    return {
      ok: false,
      error: 'La configuración del negocio en el respaldo está incompleta o dañada.',
    };
  }

  const safeMedia: CandyfeBackupMedia | undefined =
    obj.media && typeof obj.media === 'object' && !Array.isArray(obj.media)
      ? (() => {
          const m = obj.media as Record<string, unknown>;
          const sanitizeMap = (val: unknown): Record<string, string> | undefined => {
            if (!val || typeof val !== 'object' || Array.isArray(val)) return undefined;
            const out: Record<string, string> = {};
            for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
              if (typeof k === 'string' && typeof v === 'string' && v.startsWith('data:image/')) {
                out[k] = v;
              }
            }
            return out;
          };
          return {
            productoFotos: sanitizeMap(m.productoFotos),
            operadorAvatares: sanitizeMap(m.operadorAvatares),
            pedidoFotos: sanitizeMap(m.pedidoFotos),
          };
        })()
      : undefined;

  const optionalArray = <T,>(val: unknown): T[] => (Array.isArray(val) ? (val as T[]) : []);

  const backup: CandyfeFullBackup = {
    formato: 'candyfe-pos-backup',
    versionRespaldo: Number(obj.versionRespaldo) || 1,
    appVersion: typeof obj.appVersion === 'string' ? obj.appVersion : '1.2.0',
    generadoEn: typeof obj.generadoEn === 'string' ? obj.generadoEn : new Date().toISOString(),
    regimen:
      typeof obj.regimen === 'string' ? obj.regimen : 'Código 49 - No responsable de IVA',
    incluyeFotos: Boolean(obj.incluyeFotos && safeMedia),
    config: obj.config as ConfiguracionNegocio,
    productos: obj.productos as ProductoInterno[],
    proveedores: obj.proveedores as Proveedor[],
    clientes: obj.clientes as ClienteInterno[],
    ventas: obj.ventas as VentaInterna[],
    compras: obj.compras as CompraProveedor[],
    gastos: obj.gastos as GastoMenor[],
    abonos: obj.abonos as AbonoFiado[],
    cierres: obj.cierres as CierreCaja[],
    pedidos: obj.pedidos as PedidoLlegada[],
    operadores: obj.operadores as UsuarioInterno[],
    carrito: obj.carrito as CarritoItem[],
    retiros: optionalArray<RetiroEfectivo>(obj.retiros),
    ingresosBase: optionalArray<IngresoBase>(obj.ingresosBase),
    relevos: optionalArray<RelevoTurno>(obj.relevos),
    cotizaciones: optionalArray<Cotizacion>(obj.cotizaciones),
    encargos: optionalArray<EncargoCliente>(obj.encargos),
    mermas: optionalArray<MermaInventario>(obj.mermas),
    auditoria: optionalArray<AuditEvent>(obj.auditoria),
    carritosPausados: optionalArray<CarritoPausado>(obj.carritosPausados),
    notasMostrador: optionalArray<NotaMostrador>(obj.notasMostrador),
    ...(safeMedia ? { media: safeMedia } : {}),
  };

  return { ok: true, backup };
}

/**
 * Devuelve cuántos días han pasado desde el último respaldo JSON, o null si nunca se ha hecho.
 */
export function getDaysSinceBackup(isoDate?: string, nowMs = Date.now()): number | null {
  if (!isoDate) return null;
  const parsed = new Date(isoDate).getTime();
  if (Number.isNaN(parsed)) return null;
  return Math.max(0, Math.floor((nowMs - parsed) / (1000 * 60 * 60 * 24)));
}

/**
 * Calcula el nuevo saldo fiado de un cliente al eliminar un abono, sin NaN ni negativos.
 */
export function restoreFiadoSaldoAfterAbonoDelete(saldoActual: number, montoAbono: number): number {
  const safeSaldo = Number.isFinite(saldoActual) ? Math.max(0, Math.round(saldoActual)) : 0;
  const safeMonto = Number.isFinite(montoAbono) ? Math.max(0, Math.round(montoAbono)) : 0;
  return safeSaldo + safeMonto;
}

/**
 * Determina si una línea de venta corresponde a un ítem temporal "+ Varios / Libre"
 * que nunca debe descontar ni devolver stock físico.
 */
export function isFreeSaleItem(item: { productId: string; esItemLibre?: boolean }): boolean {
  return Boolean(item.esItemLibre) || item.productId.startsWith('libre-');
}

/**
 * Copia texto al portapapeles con fallback para entornos sin Clipboard API (ej. file:// en Electron).
 */
export async function copyTextWithFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Continuar con fallback textarea
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Construye CSV de la bitácora de auditoría interna.
 */
export function buildAuditCsv(eventos: AuditEvent[]): string {
  const lines = [
    'FECHA;CATEGORIA;ACCION;USUARIO;DETALLE',
    ...eventos.map((e) =>
      [
        escapeCsvCell(e.fecha),
        escapeCsvCell(e.categoria),
        escapeCsvCell(e.accion),
        escapeCsvCell(e.usuario),
        escapeCsvCell(e.detalle),
      ].join(';')
    ),
  ];
  return '\uFEFF' + lines.join('\r\n');
}
