import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAccountingCsv,
  buildFullBackupJson,
  buildMonthlyCsv,
  buildRotationSummary,
  calculateArqueoTotal,
  calculateBoxUnitCost,
  calculateCapitalInmovilizado,
  calculateCashChange,
  calculateCashCloseSummary,
  calculateCopyJobTotal,
  calculateDiscountAndRounding,
  calculateInventoryValuation,
  calculateLocalStorageUsage,
  calculateMonthlySummary,
  calculateProductProfitability,
  calculatePurchaseConversion,
  calculateSaleTotals,
  calculateTimerCharge,
  calculateUnitMargin,
  calculateWeightedAverageCost,
  expandStockDeltaItems,
  filterPedidos,
  filterVentasAuditoria,
  formatLocalDateDMY,
  formatTicketNumber,
  generateUniqueSku,
  getComboAvailableStock,
  getDaysSinceBackup,
  getDormantProducts,
  getExpirationStatus,
  getInventoryAlerts,
  getProductoUbicacion,
  getQuickDateRangeBounds,
  groupVentasByLocalDay,
  isFreeSaleItem,
  isSkuTaken,
  isStockLow,
  isValidPin4,
  parseAndDiffInventoryCsv,
  parseCopyPageRanges,
  parseEditableUnitPrice,
  parseSafeNumber,
  resolveVolumeUnitPrice,
  restoreFiadoSaldoAfterAbonoDelete,
  summarizeRotationTotals,
  validateFullBackupJson,
} from './posLogic';
import {
  detectDateInText,
  detectTimeInText,
  detectTotalAmountInText,
  getNowColombiaInput,
  parsePedidoOcrText,
} from './pedidoParser';
import {
  getRemainingLockoutSeconds,
  hashPin,
  hashPinSync,
  registerFailedPinAttempt,
  verifyPinAgainstHash,
} from './pinSecurity';
import { CarritoItem, PedidoLlegada, ProductoInterno, VentaInterna } from '../types/pos';

test('formatTicketNumber formats internal consecutive ticket without "Factura"', () => {
  assert.equal(formatTicketNumber(126), 'Ticket #000126');
  assert.equal(formatTicketNumber(1), 'Ticket #000001');
  assert.equal(formatTicketNumber(126).toLowerCase().includes('factura'), false);
});

test('calculateSaleTotals sums final prices with ZERO IVA breakdown', () => {
  const items: CarritoItem[] = [
    {
      productId: 'p1',
      sku: 'MAR-1',
      nombre: 'Marcador permanente',
      unidadVenta: 'Unidad',
      cantidad: 3,
      valorUnitario: 3100,
      stockDisponible: 24,
    },
    {
      productId: 'p2',
      sku: 'CUA-1',
      nombre: 'Cuaderno cosido 100h',
      unidadVenta: 'Unidad',
      cantidad: 2,
      valorUnitario: 5800,
      stockDisponible: 10,
    },
  ];
  const res = calculateSaleTotals(items);
  assert.equal(res.itemCount, 2);
  assert.equal(res.totalUnits, 5);
  assert.equal(res.totalPagar, 20900); // 9300 + 11600, sin IVA
});

test('calculateCashChange computes vueltas and faltante accurately', () => {
  const paidOk = calculateCashChange(14700, 20000);
  assert.equal(paidOk.vueltas, 5300);
  assert.equal(paidOk.faltante, 0);
  assert.equal(paidOk.suficiente, true);

  const short = calculateCashChange(14700, 10000);
  assert.equal(short.vueltas, 0);
  assert.equal(short.faltante, 4700);
  assert.equal(short.suficiente, false);
});

test('calculatePurchaseConversion handles exact example: 1 box of 12 markers at $28.560 IVA included', () => {
  const conv = calculatePurchaseConversion(1, 12, 28560);
  assert.equal(conv.unidadesIngresadas, 12);
  assert.equal(conv.costoUnitarioConIva, 2380);
  assert.equal(conv.costoPorEmpaque, 28560);

  const margin = calculateUnitMargin(3100, conv.costoUnitarioConIva);
  assert.equal(margin.gananciaPesos, 720);
  assert.equal(margin.margenPorcentaje, 23.2);
});

test('calculateWeightedAverageCost blends existing and new IVA-included stock cost', () => {
  assert.equal(calculateWeightedAverageCost(10, 2000, 10, 2400), 2200);
  assert.equal(calculateWeightedAverageCost(0, 0, 12, 2380), 2380);
});

test('calculateCashCloseSummary calculates expected cash and difference correctly', () => {
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const iso = today.toISOString();

  const ventas: VentaInterna[] = [
    {
      id: 'v1',
      numeroTicket: 126,
      fecha: iso,
      clienteNombre: 'Cliente mostrador',
      metodoPago: 'Efectivo',
      items: [],
      totalPagar: 30000,
      montoRecibido: 30000,
      vueltas: 0,
      atendidoPor: 'Candelaria Pérez García',
      estado: 'Registrada',
    },
    {
      id: 'v2',
      numeroTicket: 127,
      fecha: iso,
      clienteNombre: 'Cliente 2',
      metodoPago: 'Transferencia',
      items: [],
      totalPagar: 25000,
      montoRecibido: 25000,
      vueltas: 0,
      atendidoPor: 'Candelaria Pérez García',
      estado: 'Registrada',
    },
    {
      id: 'v3',
      numeroTicket: 128,
      fecha: iso,
      clienteNombre: 'Marta',
      metodoPago: 'Fiado',
      items: [],
      totalPagar: 15000,
      montoRecibido: 0,
      vueltas: 0,
      atendidoPor: 'Candelaria Pérez García',
      estado: 'Registrada',
    },
  ];

  const summary = calculateCashCloseSummary({
    fechaKey: key,
    baseInicial: 100000,
    efectivoContado: 127500,
    ventas,
    gastos: [{ id: 'g1', fecha: iso, concepto: 'Bolsas', categoria: 'Insumos', monto: 12000 }],
    abonos: [{ id: 'a1', clienteId: 'c1', clienteNombre: 'Marta', fecha: iso, monto: 10000, metodoPago: 'Efectivo', nota: 'Abono' }],
  });

  // Esperado: 100000 + 30000 + 10000 - 12000 = 128000
  assert.equal(summary.efectivoEsperado, 128000);
  assert.equal(summary.diferencia, -500);
  assert.equal(summary.totalTransferencia, 25000);
  assert.equal(summary.totalFiado, 15000);
  assert.equal(summary.totalVentas, 70000);
});

test('buildAccountingCsv generates Excel-ready CSV without IVA discrimination on sales', () => {
  const csv = buildAccountingCsv({
    nombreNegocio: 'MISELANEA Y PAPELERIA CANDYFE',
    nit: '30088664-8',
    ventas: [
      {
        id: 'v1',
        numeroTicket: 126,
        fecha: '2026-12-19T14:00:00.000Z',
        clienteNombre: 'Cliente mostrador',
        metodoPago: 'Efectivo',
        items: [],
        totalPagar: 14700,
        montoRecibido: 20000,
        vueltas: 5300,
        atendidoPor: 'Candelaria Pérez García',
        estado: 'Registrada',
      },
    ],
    gastos: [],
    compras: [],
    abonos: [],
  });
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /Ticket #000126/);
  assert.match(csv, /Sin IVA/);
  assert.match(csv, /30088664-8/);
  assert.equal(/IVA 19%/i.test(csv), false);
});

test('isValidPin4 accepts exactly 4 numeric digits', () => {
  assert.equal(isValidPin4('1234'), true);
  assert.equal(isValidPin4('0099'), true);
  assert.equal(isValidPin4('123'), false);
  assert.equal(isValidPin4('12345'), false);
  assert.equal(isValidPin4('12ab'), false);
  assert.equal(isValidPin4(''), false);
});

test('filterVentasAuditoria filters by operator, payment method, and date range', () => {
  const sample = [
    {
      id: 'v1',
      numeroTicket: 124,
      fecha: '2026-12-18T15:00:00.000Z',
      clienteNombre: 'Consumidor final / Mostrador',
      metodoPago: 'Efectivo' as const,
      items: [],
      totalPagar: 10000,
      montoRecibido: 10000,
      vueltas: 0,
      atendidoPor: 'Candelaria Pérez García',
      estado: 'Registrada' as const,
    },
    {
      id: 'v2',
      numeroTicket: 125,
      fecha: '2026-12-19T15:00:00.000Z',
      clienteNombre: 'Colegio San José',
      metodoPago: 'Transferencia' as const,
      items: [],
      totalPagar: 25000,
      montoRecibido: 25000,
      vueltas: 0,
      atendidoPor: 'Mateo Ayudante',
      estado: 'Registrada' as const,
    },
  ];
  assert.equal(filterVentasAuditoria(sample, { operador: 'Mateo Ayudante' }).length, 1);
  assert.equal(filterVentasAuditoria(sample, { metodoPago: 'Efectivo' }).length, 1);
  assert.equal(filterVentasAuditoria(sample, { fechaDesde: '2026-12-19' }).length, 1);
  assert.equal(filterVentasAuditoria(sample, { busqueda: 'san josé' }).length, 1);
});

test('calculateCashCloseSummary breaks down transfers by wallet/bank including legacy unspecified', () => {
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const iso = today.toISOString();

  const summary = calculateCashCloseSummary({
    fechaKey: key,
    baseInicial: 0,
    efectivoContado: 0,
    ventas: [
      {
        id: 't1',
        numeroTicket: 1,
        fecha: iso,
        clienteNombre: 'A',
        metodoPago: 'Transferencia',
        billeteraTransferencia: 'Nequi',
        referenciaTransferencia: 'Ana 310',
        items: [],
        totalPagar: 12000,
        montoRecibido: 12000,
        vueltas: 0,
        atendidoPor: 'Candelaria Pérez García',
        estado: 'Registrada',
      },
      {
        id: 't2',
        numeroTicket: 2,
        fecha: iso,
        clienteNombre: 'B',
        metodoPago: 'Transferencia',
        billeteraTransferencia: 'Bancolombia',
        items: [],
        totalPagar: 8000,
        montoRecibido: 8000,
        vueltas: 0,
        atendidoPor: 'Candelaria Pérez García',
        estado: 'Registrada',
      },
      {
        id: 't3',
        numeroTicket: 3,
        fecha: iso,
        clienteNombre: 'C',
        metodoPago: 'Transferencia',
        items: [],
        totalPagar: 5000,
        montoRecibido: 5000,
        vueltas: 0,
        atendidoPor: 'Candelaria Pérez García',
        estado: 'Registrada',
      },
    ],
    gastos: [],
    abonos: [],
  });

  assert.equal(summary.totalTransferencia, 25000);
  assert.equal(summary.desgloseTransferencias.Nequi, 12000);
  assert.equal(summary.desgloseTransferencias.Bancolombia, 8000);
  assert.equal(summary.desgloseTransferencias['Sin especificar'], 5000);
  assert.equal(summary.desgloseTransferencias.Daviplata, 0);
});

test('buildFullBackupJson & validateFullBackupJson accept valid backups and reject legacy partial backups', () => {
  const raw = buildFullBackupJson({
    appVersion: '1.2.0',
    generadoEn: '2026-12-20T12:00:00.000Z',
    config: {
      nombreComercial: 'MISELANEA Y PAPELERIA CANDYFE',
      propietaria: 'Candelaria Pérez García',
      nit: '30088664-8',
      direccion: 'TV 68 D SUR 44 05, Bogotá D.C.',
      ciudad: 'Bogotá D.C.',
      actividadEconomica: '4761',
      responsabilidadCodigo: '49',
      responsabilidadTexto: 'Código 49 - No responsable de IVA',
      telefono: '310 555 0149',
      consecutivoTicket: 126,
      baseInicialDefecto: 120000,
      leyendaPieTicket: 'Pie',
      alertaDocumentoSoporte: 'Alerta',
    },
    productos: [],
    proveedores: [],
    clientes: [],
    ventas: [],
    compras: [],
    gastos: [],
    abonos: [],
    cierres: [],
    pedidos: [],
    operadores: [],
    carrito: [],
  });

  const okRes = validateFullBackupJson(raw);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.backup.incluyeFotos, false);
    assert.equal(okRes.backup.regimen, 'Código 49 - No responsable de IVA');
  }

  // Legacy partial backup MUST be rejected cleanly
  const legacyRaw = JSON.stringify({
    generadoEn: '2026-12-10T10:00:00.000Z',
    ventas: [],
    gastos: [],
    compras: [],
    abonos: [],
    cierresCount: 1,
    productosCount: 14,
    clientesCount: 3,
  });
  const badRes = validateFullBackupJson(legacyRaw);
  assert.equal(badRes.ok, false);
  if (badRes.ok === false) {
    assert.match(badRes.error, /parcial/i);
  }

  const invalidJson = validateFullBackupJson('{corrupto');
  assert.equal(invalidJson.ok, false);
});

test('getDaysSinceBackup, restoreFiadoSaldoAfterAbonoDelete and isFreeSaleItem behave safely', () => {
  const now = new Date('2026-12-21T12:00:00.000Z').getTime();
  assert.equal(getDaysSinceBackup(undefined, now), null);
  assert.equal(getDaysSinceBackup('2026-12-10T12:00:00.000Z', now), 11);
  assert.equal(getDaysSinceBackup('2026-12-20T12:00:00.000Z', now), 1);

  assert.equal(restoreFiadoSaldoAfterAbonoDelete(18500, 10000), 28500);
  assert.equal(restoreFiadoSaldoAfterAbonoDelete(Number.NaN, 10000), 10000);
  assert.equal(restoreFiadoSaldoAfterAbonoDelete(-500, 10000), 10000);

  assert.equal(isFreeSaleItem({ productId: 'libre-123' }), true);
  assert.equal(isFreeSaleItem({ productId: 'custom-1', esItemLibre: true }), true);
  assert.equal(isFreeSaleItem({ productId: 'prod-marcador' }), false);
});

test('SKU uniqueness, auto-generation, services stock exclusion, and editable prices', () => {
  const catalog: ProductoInterno[] = [
    {
      id: 's1',
      codigoBarras: '',
      sku: 'IMP-COLOR',
      nombre: 'Impresión Color',
      categoria: 'Impresión y Copias',
      proveedorId: 'p1',
      unidadCompra: 'Servicio',
      unidadVenta: 'Impresión',
      factorConversion: 1,
      costoUnitarioConIva: 0,
      precioVentaFinal: 600,
      stockActual: 0,
      stockMinimo: 0,
      esServicio: true,
      precioVariable: true,
      activo: true,
      updatedAt: '',
    },
    {
      id: 'a1',
      codigoBarras: '',
      sku: 'ART-001',
      nombre: 'Esfero',
      categoria: 'Escritura y Marcadores',
      proveedorId: 'p1',
      unidadCompra: 'Caja',
      unidadVenta: 'Unidad',
      factorConversion: 12,
      costoUnitarioConIva: 700,
      precioVentaFinal: 1200,
      stockActual: 2,
      stockMinimo: 5,
      activo: true,
      updatedAt: '',
    },
  ];

  assert.equal(isSkuTaken(catalog, 'imp-color'), true);
  assert.equal(isSkuTaken(catalog, 'IMP-COLOR', 's1'), false);
  assert.equal(isSkuTaken(catalog, 'CUA-100C'), false);
  assert.equal(generateUniqueSku(catalog, false), 'ART-002');
  assert.equal(generateUniqueSku(catalog, true), 'SRV-001');

  assert.equal(isStockLow(0, 0, true), false);
  assert.equal(isStockLow(2, 5, false), true);

  assert.equal(parseEditableUnitPrice('800'), 800);
  assert.equal(parseEditableUnitPrice('$1.000'), 1000);
  assert.equal(parseEditableUnitPrice('0'), null);
  assert.equal(parseEditableUnitPrice(''), null);
});

test('pedidoParser detects Colombia date/time formats and falls back cleanly', () => {
  assert.equal(detectDateInText('Remisión fecha 21/12/2026'), '2026-12-21');
  assert.equal(detectTimeInText('Llegada 10:30 am'), '10:30');
  assert.equal(detectTimeInText('Entrega 2:15 pm'), '14:15');
  assert.equal(detectTimeInText('Hora 14:00'), '14:00');
  assert.equal(detectTotalAmountInText('TOTAL: $185.000'), 185000);

  const detected = parsePedidoOcrText('Distribuidora Escolar\nFecha 21/12/2026 10:30 am\nTotal $45.000');
  assert.equal(detected.origenFecha, 'foto');
  assert.equal(detected.fechaHoraInput, '2026-12-21T10:30');
  assert.equal(detected.valorTotal, 45000);

  const fallback = parsePedidoOcrText('Nota sin fecha legible');
  assert.equal(fallback.origenFecha, 'sistema');
  assert.equal(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(getNowColombiaInput()), true);
});

test('pinSecurity hashes identically via WebCrypto and pure JS fallback and locks after 5 failures', async () => {
  const syncHash = hashPinSync('4829');
  const asyncHash = await hashPin('4829');
  assert.equal(syncHash, asyncHash);
  assert.equal(syncHash.length, 64);
  assert.equal(await verifyPinAgainstHash('4829', asyncHash), true);
  assert.equal(await verifyPinAgainstHash('0000', asyncHash), false);

  let state = { failedAttempts: 0, lockedUntil: 0 };
  for (let i = 0; i < 4; i++) {
    state = registerFailedPinAttempt(state, 1000);
    assert.equal(getRemainingLockoutSeconds(state, 1000), 0);
  }
  state = registerFailedPinAttempt(state, 1000);
  assert.equal(getRemainingLockoutSeconds(state, 1000), 30);
});

test('filterPedidos filters by status, date, and search query', () => {
  const list: PedidoLlegada[] = [
    {
      id: '1',
      proveedor: 'Papelera Central',
      productosNotas: '5 resmas carta',
      fechaHoraLlegada: '2026-12-21T10:30',
      origenFecha: 'foto',
      estado: 'Pendiente / En camino',
      creadoPor: 'Candelaria Pérez García',
      creadoEn: '',
    },
    {
      id: '2',
      proveedor: 'La Escolar',
      productosNotas: '2 cajas marcadores',
      fechaHoraLlegada: '2026-12-20T14:00',
      origenFecha: 'sistema',
      estado: 'Recibido',
      creadoPor: 'Mateo',
      creadoEn: '',
    },
  ];
  assert.equal(filterPedidos(list, { estado: 'Recibido' }).length, 1);
  assert.equal(filterPedidos(list, { fecha: '2026-12-21' }).length, 1);
  assert.equal(filterPedidos(list, { busqueda: 'resmas' }).length, 1);
});

test('calculateCashCloseSummary applies unified v2.0 formula with Mixto, retiros, ingresosBase, devoluciones, and comprasEfectivoCaja', () => {
  const fechaKey = '2026-12-21';
  const iso = '2026-12-21T15:00:00.000Z';

  const summary = calculateCashCloseSummary({
    fechaKey,
    baseInicial: 100000,
    efectivoContado: 138000,
    ventas: [
      {
        id: 'v-ef',
        numeroTicket: 10,
        fecha: iso,
        clienteNombre: 'Mostrador',
        metodoPago: 'Efectivo',
        items: [],
        totalPagar: 20000,
        montoRecibido: 20000,
        vueltas: 0,
        atendidoPor: 'Candelaria',
        estado: 'Registrada',
      },
      {
        id: 'v-mix',
        numeroTicket: 11,
        fecha: iso,
        clienteNombre: 'Ana',
        metodoPago: 'Mixto',
        montoEfectivo: 15000,
        montoTransferencia: 10000,
        billeteraTransferencia: 'Nequi',
        items: [],
        totalPagar: 25000,
        montoRecibido: 15000,
        vueltas: 0,
        atendidoPor: 'Candelaria',
        estado: 'Registrada',
        devoluciones: [
          {
            id: 'd1',
            fecha: iso,
            items: [{ productId: 'p1', descripcion: 'Cuaderno', cantidad: 1, valorUnitario: 5000, subtotal: 5000 }],
            totalDevuelto: 5000,
            medioReembolso: 'Efectivo',
            motivo: 'Defecto',
            atendidoPor: 'Candelaria',
          },
        ],
      },
      {
        id: 'v-an',
        numeroTicket: 12,
        fecha: iso,
        clienteNombre: 'Anulado',
        metodoPago: 'Efectivo',
        items: [],
        totalPagar: 99000,
        montoRecibido: 99000,
        vueltas: 0,
        atendidoPor: 'Candelaria',
        estado: 'Anulada',
      },
    ],
    gastos: [{ id: 'g1', fecha: iso, concepto: 'Bolsas', categoria: 'Insumos', monto: 4000 }],
    abonos: [
      {
        id: 'a1',
        clienteId: 'c1',
        clienteNombre: 'Ana',
        fecha: iso,
        monto: 10000,
        metodoPago: 'Efectivo',
        nota: 'Abono encargo',
        origenTipo: 'encargo',
      },
    ],
    ingresosBase: [{ id: 'i1', fecha: iso, concepto: 'Cambio', monto: 30000, registradoPor: 'Candelaria' }],
    retiros: [{ id: 'r1', fecha: iso, concepto: 'Consignación', destino: 'Banco', monto: 20000, registradoPor: 'Candelaria' }],
    compras: [
      {
        id: 'cmp1',
        fecha: iso,
        proveedorId: 'prov1',
        proveedorNombre: 'Central',
        productoId: 'p1',
        productoNombre: 'Resma',
        cantidadEmpaques: 1,
        unidadCompra: 'Caja',
        factorConversion: 10,
        unidadesIngresadas: 10,
        costoTotalConIva: 8000,
        costoUnitarioReal: 800,
        referencia: 'R-1',
        origenPago: 'Efectivo de caja',
      },
    ],
  });

  // 100000 + (20000 + 15000) + 10000 + 30000 - 4000 - 20000 - 5000 - 8000 = 138000
  assert.equal(summary.totalEfectivo, 35000);
  assert.equal(summary.totalEfectivoMixto, 15000);
  assert.equal(summary.totalTransferencia, 10000);
  assert.equal(summary.totalTransferenciaMixto, 10000);
  assert.equal(summary.desgloseTransferencias.Nequi, 10000);
  assert.equal(summary.efectivoEsperado, 138000);
  assert.equal(summary.diferencia, 0);
  assert.equal(summary.totalDevolucionesEfectivo, 5000);
  assert.equal(summary.totalComprasEfectivoCaja, 8000);
});

test('calculateMonthlySummary and buildMonthlyCsv aggregate month data accurately', () => {
  const productos: ProductoInterno[] = [
    {
      id: 'p1',
      codigoBarras: '',
      sku: 'ART-1',
      nombre: 'Cuaderno',
      categoria: 'Cuadernos y Libros',
      proveedorId: 'pr1',
      unidadCompra: 'Unidad',
      unidadVenta: 'Unidad',
      factorConversion: 1,
      costoUnitarioConIva: 3000,
      precioVentaFinal: 5000,
      stockActual: 10,
      stockMinimo: 2,
      activo: true,
      updatedAt: '',
    },
  ];
  const resumen = calculateMonthlySummary({
    mesKey: '2026-12',
    ventas: [
      {
        id: 'v1',
        numeroTicket: 1,
        fecha: '2026-12-05T14:00:00.000Z',
        clienteNombre: 'Cliente',
        metodoPago: 'Efectivo',
        items: [{ productId: 'p1', descripcion: 'Cuaderno', cantidad: 2, valorUnitario: 5000, subtotal: 10000, costoUnitarioSnapshot: 3000 }],
        totalPagar: 10000,
        montoRecibido: 10000,
        vueltas: 0,
        atendidoPor: 'Candelaria',
        estado: 'Registrada',
      },
      {
        id: 'v-old',
        numeroTicket: 2,
        fecha: '2026-11-20T14:00:00.000Z',
        clienteNombre: 'Otro mes',
        metodoPago: 'Efectivo',
        items: [],
        totalPagar: 50000,
        montoRecibido: 50000,
        vueltas: 0,
        atendidoPor: 'Candelaria',
        estado: 'Registrada',
      },
    ],
    gastos: [{ id: 'g1', fecha: '2026-12-05T16:00:00.000Z', concepto: 'Tinto', categoria: 'Varios', monto: 1500 }],
    abonos: [],
    productos,
  });

  assert.equal(resumen.cantidadTickets, 1);
  assert.equal(resumen.totalVentasBrutas, 10000);
  // 10000 - 6000 - 1500 = 2500
  assert.equal(resumen.utilidadEstimada, 2500);
  const csv = buildMonthlyCsv({ nombreNegocio: 'MISELANEA Y PAPELERIA CANDYFE', nit: '30088664-8', resumen });
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.match(csv, /2026-12/);
  assert.match(csv, /10000/);
});

test('resolveVolumeUnitPrice, getComboAvailableStock, expandStockDeltaItems, and calculateDiscountAndRounding', () => {
  const res1 = resolveVolumeUnitPrice({ precioVentaFinal: 1000, cantidadMinMayorista: 12, precioMayorista: 850 }, 5);
  assert.deepEqual(res1, { unitPrice: 1000, isWholesale: false });
  const res2 = resolveVolumeUnitPrice({ precioVentaFinal: 1000, cantidadMinMayorista: 12, precioMayorista: 850 }, 12);
  assert.deepEqual(res2, { unitPrice: 850, isWholesale: true });

  const catalog: ProductoInterno[] = [
    {
      id: 'p-a', codigoBarras: '', sku: 'A', nombre: 'Lápiz', categoria: 'Escritura y Marcadores', proveedorId: 'pr1',
      unidadCompra: 'Unidad', unidadVenta: 'Unidad', factorConversion: 1, costoUnitarioConIva: 300,
      precioVentaFinal: 700, stockActual: 10, stockMinimo: 2, activo: true, updatedAt: '',
    },
    {
      id: 'p-b', codigoBarras: '', sku: 'B', nombre: 'Borrador', categoria: 'Escritura y Marcadores', proveedorId: 'pr1',
      unidadCompra: 'Unidad', unidadVenta: 'Unidad', factorConversion: 1, costoUnitarioConIva: 200,
      precioVentaFinal: 500, stockActual: 5, stockMinimo: 2, activo: true, updatedAt: '',
    },
    {
      id: 'kit', codigoBarras: '', sku: 'KIT-1', nombre: 'Kit Escolar', categoria: 'Miscelánea', proveedorId: 'pr1',
      unidadCompra: 'Kit', unidadVenta: 'Kit', factorConversion: 1, costoUnitarioConIva: 800,
      precioVentaFinal: 1800, stockActual: 0, stockMinimo: 0, esCombo: true,
      componentesCombo: [{ productId: 'p-a', cantidad: 2 }, { productId: 'p-b', cantidad: 1 }],
      activo: true, updatedAt: '',
    },
  ];

  assert.equal(getComboAvailableStock(catalog[2], catalog), 5);
  assert.deepEqual(expandStockDeltaItems({ productId: 'kit', cantidad: 2 }, catalog), [
    { productId: 'p-a', cantidad: 4 },
    { productId: 'p-b', cantidad: 2 },
  ]);

  const disc = calculateDiscountAndRounding({
    subtotal: 1030,
    descuentoTipo: 'pct',
    descuentoValor: 10,
    redondeoCop: 100,
    topeDescuentoPct: 5,
    topeDescuentoCop: 50,
  });
  assert.equal(disc.descuentoCop, 103);
  assert.equal(disc.trasDescuento, 927);
  assert.equal(disc.totalPagar, 900);
  assert.equal(disc.redondeoCop, -27);
  assert.equal(disc.excedeTope, true);
});

test('parseCopyPageRanges, calculateCopyJobTotal, calculateTimerCharge, and calculateArqueoTotal', () => {
  const ranges = parseCopyPageRanges('1-5, 10, 12-13');
  assert.equal(ranges.totalPaginas, 8);
  assert.equal(ranges.error, undefined);
  assert.ok(parseCopyPageRanges('5-2').error);

  const job = calculateCopyJobTotal({ paginas: 5, juegos: 2, dobleCara: true, precioPorCara: 200 });
  assert.deepEqual(job, { hojasFisicas: 6, totalCaras: 10, totalCop: 2000 });

  const timer = calculateTimerCharge({ elapsedMs: 12 * 60000, tarifaHora: 2000, tarifaMinima: 500, redondeoCop: 100 });
  assert.deepEqual(timer, { minutos: 12, cobroCop: 500 });

  assert.equal(calculateArqueoTotal({ '50000': 2, '10000': 3, '500': 4 }), 132000);
  assert.equal(calculateArqueoTotal({ 'B:1000': 2, 'M:1000': 3 }), 5000);
  assert.equal(
    calculateArqueoTotal({ 'B:50000': 2, 'B:1000': 2, 'M:1000': 3, 'M:500': 4 }),
    107000
  );
});

test('parseAndDiffInventoryCsv, getDormantProducts, and getExpirationStatus', () => {
  const catalog: ProductoInterno[] = [
    {
      id: 'p1', codigoBarras: '7701', sku: 'SOB-MAN-C', nombre: 'Sobre Manila Carta', categoria: 'Oficina y Archivo',
      proveedorId: 'pr1', unidadCompra: 'Unidad', unidadVenta: 'Unidad', factorConversion: 1,
      costoUnitarioConIva: 250, precioVentaFinal: 500, stockActual: 10, stockMinimo: 3, activo: true, updatedAt: '',
    },
  ];
  const csv = 'SKU;NOMBRE;CATEGORIA;COSTO_CON_IVA;PRECIO_VENTA;STOCK_ACTUAL;STOCK_MINIMO;CODIGO_BARRAS\nSOB-MAN-C;Sobre Manila Carta;Papelería;250;600;20;3;7701\nNUE-1;Nuevo Item;Varios;100;300;5;2;';
  const diff = parseAndDiffInventoryCsv(csv, catalog);
  assert.equal(diff.ok, true);
  if (diff.ok) {
    assert.equal(diff.rows.length, 2);
    assert.equal(diff.rows[0].tipo, 'actualizar');
    assert.equal(diff.rows[0].precioAnterior, 500);
    assert.equal(diff.rows[1].tipo, 'nuevo');
  }

  const now = new Date('2026-12-21T12:00:00.000Z').getTime();
  const dormant = getDormantProducts({
    productos: catalog,
    ventas: [{
      id: 'v-old', numeroTicket: 1, fecha: '2026-09-01T12:00:00.000Z', clienteNombre: 'C',
      metodoPago: 'Efectivo', items: [{ productId: 'p1', descripcion: 'Sobre', cantidad: 1, valorUnitario: 500, subtotal: 500 }],
      totalPagar: 500, montoRecibido: 500, vueltas: 0, atendidoPor: 'Candelaria', estado: 'Registrada',
    }],
    dias: 60,
    nowMs: now,
  });
  assert.equal(dormant.length, 1);

  assert.equal(getExpirationStatus('2026-12-10', now).status, 'vencido');
  assert.equal(getExpirationStatus('2026-12-30', now).status, 'critico15');
  assert.equal(getExpirationStatus('2027-01-10', now).status, 'proximo30');
  assert.equal(getExpirationStatus('2027-06-01', now).status, 'ok');
});

test('filterVentasAuditoria matches Mixto, product descriptions, and amounts ignoring currency formatting', () => {
  const ventas: VentaInterna[] = [
    {
      id: 'v1', numeroTicket: 100, fecha: '2026-12-21T12:00:00.000Z', clienteNombre: 'Mostrador',
      metodoPago: 'Mixto', montoEfectivo: 10000, montoTransferencia: 4700,
      items: [{ productId: 'p1', descripcion: 'Marcador Sharpie Negro', cantidad: 1, valorUnitario: 14700, subtotal: 14700 }],
      totalPagar: 14700, montoRecibido: 10000, vueltas: 0, atendidoPor: 'Candelaria', estado: 'Registrada',
    },
  ];
  assert.equal(filterVentasAuditoria(ventas, { metodoPago: 'Mixto' }).length, 1);
  assert.equal(filterVentasAuditoria(ventas, { busqueda: 'sharpie' }).length, 1);
  assert.equal(filterVentasAuditoria(ventas, { busqueda: '$ 14.700' }).length, 1);
  assert.equal(filterVentasAuditoria(ventas, { busqueda: '14700' }).length, 1);
});

test('calculateLocalStorageUsage measures fake storage and flags warning over 75%', () => {
  const data = new Map<string, string>([['k', 'a'.repeat(500)]]);
  const fakeStorage = {
    get length() { return data.size; },
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
  };
  const usage = calculateLocalStorageUsage(fakeStorage, 1000);
  assert.equal(usage.usedBytes, 1002);
  assert.equal(usage.percent, 100);
  assert.equal(usage.warning, true);
});

test('validateFullBackupJson stays backwards-compatible with v1.2 Bloque A backups missing optional v2 arrays', () => {
  const v12Backup = JSON.stringify({
    formato: 'candyfe-pos-backup',
    versionRespaldo: 1,
    appVersion: '1.2.0',
    generadoEn: '2026-12-20T12:00:00.000Z',
    regimen: 'Código 49 - No responsable de IVA',
    incluyeFotos: false,
    config: {
      nombreComercial: 'MISELANEA Y PAPELERIA CANDYFE',
      propietaria: 'Candelaria Pérez García',
      nit: '30088664-8',
      direccion: 'TV 68 D SUR 44 05, Bogotá D.C.',
      ciudad: 'Bogotá D.C.',
      actividadEconomica: '4761',
      responsabilidadCodigo: '49',
      responsabilidadTexto: 'Código 49 - No responsable de IVA',
      telefono: '310 555 0149',
      consecutivoTicket: 126,
      baseInicialDefecto: 120000,
      leyendaPieTicket: 'Pie',
      alertaDocumentoSoporte: 'Alerta',
    },
    productos: [], proveedores: [], clientes: [], ventas: [], compras: [],
    gastos: [], abonos: [], cierres: [], pedidos: [], operadores: [], carrito: [],
  });
  const res = validateFullBackupJson(v12Backup);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.backup.retiros, []);
    assert.deepEqual(res.backup.cotizaciones, []);
    assert.deepEqual(res.backup.encargos, []);
    assert.deepEqual(res.backup.mermas, []);
    assert.deepEqual(res.backup.auditoria, []);
  }
});

test('formatLocalDateDMY, getQuickDateRangeBounds, and groupVentasByLocalDay', () => {
  assert.equal(formatLocalDateDMY('2026-12-22'), '22/12/2026');
  assert.deepEqual(getQuickDateRangeBounds('hoy', '2026-12-22'), {
    fechaDesde: '2026-12-22',
    fechaHasta: '2026-12-22',
  });
  assert.deepEqual(getQuickDateRangeBounds('ayer', '2026-12-22'), {
    fechaDesde: '2026-12-21',
    fechaHasta: '2026-12-21',
  });
  assert.deepEqual(getQuickDateRangeBounds('ultimos7', '2026-12-22'), {
    fechaDesde: '2026-12-16',
    fechaHasta: '2026-12-22',
  });
  assert.deepEqual(getQuickDateRangeBounds('mes', '2026-12-22'), {
    fechaDesde: '2026-12-01',
    fechaHasta: '2026-12-22',
  });
  assert.deepEqual(getQuickDateRangeBounds('todo', '2026-12-22'), {
    fechaDesde: '',
    fechaHasta: '',
  });

  const makeVenta = (id: string, fechaLocal: string, totalPagar: number, estado: 'Registrada' | 'Anulada' = 'Registrada'): VentaInterna => ({
    id,
    numeroTicket: 1,
    fecha: fechaLocal,
    clienteNombre: 'Mostrador',
    atendidoPor: 'Caja',
    metodoPago: 'Efectivo',
    items: [],
    totalPagar,
    montoRecibido: totalPagar,
    vueltas: 0,
    estado,
  });

  const groups = groupVentasByLocalDay(
    [
      makeVenta('v1', new Date(2026, 11, 20, 10, 0).toISOString(), 5000),
      makeVenta('v2', new Date(2026, 11, 22, 9, 0).toISOString(), 12000),
      makeVenta('v3', new Date(2026, 11, 22, 15, 30).toISOString(), 8000),
      makeVenta('v4', new Date(2026, 11, 22, 16, 0).toISOString(), 99000, 'Anulada'),
      makeVenta('v5', new Date(2026, 11, 21, 14, 0).toISOString(), 7500),
    ],
    '2026-12-22'
  );

  assert.equal(groups.length, 3);
  assert.equal(groups[0].label, 'Hoy · 22/12/2026');
  assert.equal(groups[0].cantidadTickets, 3);
  assert.equal(groups[0].totalVendido, 20000);
  assert.equal(groups[0].ventas[0].id, 'v4');

  assert.equal(groups[1].label, 'Ayer · 21/12/2026');
  assert.equal(groups[1].cantidadTickets, 1);
  assert.equal(groups[1].totalVendido, 7500);

  assert.equal(groups[2].label, '20/12/2026');
  assert.equal(groups[2].cantidadTickets, 1);
  assert.equal(groups[2].totalVendido, 5000);
});

test('buildRotationSummary supports hoy by local calendar date and summarizeRotationTotals aggregates correctly', () => {
  const productos: ProductoInterno[] = [
    {
      id: 'p-cuad',
      codigoBarras: '7701',
      sku: 'CUAD-1',
      nombre: 'Cuaderno Norma',
      categoria: 'Cuadernos y Libros',
      proveedorId: 'prov-1',
      unidadCompra: 'Unidad',
      unidadVenta: 'Unidad',
      factorConversion: 1,
      costoUnitarioConIva: 3000,
      precioVentaFinal: 5000,
      stockActual: 20,
      stockMinimo: 2,
      esServicio: false,
      activo: true,
      updatedAt: '2026-12-22T09:00:00.000Z',
    },
    {
      id: 's-imp',
      codigoBarras: '',
      sku: 'IMP-1',
      nombre: 'Impresión BN',
      categoria: 'Impresión y Copias',
      proveedorId: 'prov-1',
      unidadCompra: 'Hoja',
      unidadVenta: 'Hoja',
      factorConversion: 1,
      costoUnitarioConIva: 0,
      precioVentaFinal: 500,
      stockActual: 0,
      stockMinimo: 0,
      esServicio: true,
      activo: true,
      updatedAt: '2026-12-22T09:00:00.000Z',
    },
  ];

  const makeVenta = (
    id: string,
    fecha: string,
    items: VentaInterna['items'],
    estado: 'Registrada' | 'Anulada' = 'Registrada'
  ): VentaInterna => ({
    id,
    numeroTicket: 1,
    fecha,
    clienteNombre: 'Mostrador',
    atendidoPor: 'Caja',
    metodoPago: 'Efectivo',
    items,
    totalPagar: items.reduce((s, it) => s + it.subtotal, 0),
    montoRecibido: items.reduce((s, it) => s + it.subtotal, 0),
    vueltas: 0,
    estado,
  });

  // 22/12/2026 09:00 local time
  const nowMs = new Date(2026, 11, 22, 9, 0, 0).getTime();

  const ventas: VentaInterna[] = [
    // Hoy registrada con devolución parcial (3 comprados - 1 devuelto = 2 netos)
    makeVenta('v-hoy-1', new Date(2026, 11, 22, 8, 15, 0).toISOString(), [
      {
        productId: 'p-cuad',
        descripcion: 'Cuaderno Norma',
        cantidad: 3,
        cantidadDevuelta: 1,
        valorUnitario: 5000,
        costoUnitarioSnapshot: 3000,
        subtotal: 15000,
      },
    ]),
    // Hoy servicio sin costo
    makeVenta('v-hoy-2', new Date(2026, 11, 22, 8, 45, 0).toISOString(), [
      {
        productId: 's-imp',
        descripcion: 'Impresión BN',
        cantidad: 4,
        valorUnitario: 500,
        subtotal: 2000,
      },
    ]),
    // Hoy ANULADA (debe excluirse)
    makeVenta(
      'v-hoy-anulada',
      new Date(2026, 11, 22, 7, 30, 0).toISOString(),
      [
        {
          productId: 'p-cuad',
          descripcion: 'Cuaderno Norma',
          cantidad: 10,
          valorUnitario: 5000,
          subtotal: 50000,
        },
      ],
      'Anulada'
    ),
    // Ayer 23:30 local (menos de 24h atrás, pero NO es hoy)
    makeVenta('v-ayer', new Date(2026, 11, 21, 23, 30, 0).toISOString(), [
      {
        productId: 'p-cuad',
        descripcion: 'Cuaderno Norma',
        cantidad: 5,
        valorUnitario: 5000,
        subtotal: 25000,
      },
    ]),
  ];

  const hoyEntries = buildRotationSummary({ ventas, productos, periodo: 'hoy', nowMs });
  assert.equal(hoyEntries.length, 2);
  // Ordenado por unidades descendente: Impresión (4 und) antes que Cuaderno (2 und netas)
  assert.equal(hoyEntries[0].productId, 's-imp');
  assert.equal(hoyEntries[0].unidades, 4);
  assert.equal(hoyEntries[0].ingresos, 2000);
  assert.equal(hoyEntries[0].gananciaEstimada, null);

  assert.equal(hoyEntries[1].productId, 'p-cuad');
  assert.equal(hoyEntries[1].unidades, 2);
  assert.equal(hoyEntries[1].ingresos, 10000);
  assert.equal(hoyEntries[1].gananciaEstimada, 4000);

  const hoyTotals = summarizeRotationTotals(hoyEntries);
  assert.deepEqual(hoyTotals, {
    totalUnidades: 6,
    totalIngresos: 12000,
    utilidadTotal: 4000,
  });

  // Cuando no hay ventas hoy
  const emptyHoy = buildRotationSummary({
    ventas: ventas.filter((v) => v.id === 'v-ayer'),
    productos,
    periodo: 'hoy',
    nowMs,
  });
  assert.equal(emptyHoy.length, 0);
  assert.deepEqual(summarizeRotationTotals(emptyHoy), {
    totalUnidades: 0,
    totalIngresos: 0,
    utilidadTotal: null,
  });

  // En 7d sí incluye la venta de ayer
  const weekEntries = buildRotationSummary({ ventas, productos, periodo: '7d', nowMs });
  assert.equal(weekEntries.find((e) => e.productId === 'p-cuad')?.unidades, 7);
});

test('calculateCapitalInmovilizado computes live stock*cost safely with legacy and dirty values', () => {
  const base: ProductoInterno[] = [
    {
      id: 'p-lapiz',
      codigoBarras: '7708991573161',
      sku: 'LAP-1',
      nombre: 'Lápiz HB',
      categoria: 'Escritura y Marcadores',
      proveedorId: 'prov-1',
      unidadCompra: 'Caja',
      unidadVenta: 'Unidad',
      factorConversion: 12,
      costoUnitarioConIva: 1000,
      precioVentaFinal: 2000,
      stockActual: 10,
      stockMinimo: 2,
      activo: true,
      updatedAt: '2026-12-22T09:00:00.000Z',
    },
    // Servicio (debe excluirse)
    {
      id: 's-copia',
      codigoBarras: '',
      sku: 'IMP-1',
      nombre: 'Copia',
      categoria: 'Impresión y Copias',
      proveedorId: 'prov-1',
      unidadCompra: 'Servicio',
      unidadVenta: 'Hoja',
      factorConversion: 1,
      costoUnitarioConIva: 500,
      precioVentaFinal: 1000,
      stockActual: 50,
      stockMinimo: 0,
      esServicio: true,
      activo: true,
      updatedAt: '2026-12-22T09:00:00.000Z',
    },
    // Combo (debe excluirse)
    {
      id: 'c-kit',
      codigoBarras: '',
      sku: 'KIT-1',
      nombre: 'Kit escolar',
      categoria: 'Arte y Escolar',
      proveedorId: 'prov-1',
      unidadCompra: 'Combo',
      unidadVenta: 'Kit',
      factorConversion: 1,
      costoUnitarioConIva: 15000,
      precioVentaFinal: 20000,
      stockActual: 5,
      stockMinimo: 0,
      esCombo: true,
      activo: true,
      updatedAt: '2026-12-22T09:00:00.000Z',
    },
    // Inactivo explícito (debe excluirse)
    {
      id: 'p-off',
      codigoBarras: '',
      sku: 'OFF-1',
      nombre: 'Descontinuado',
      categoria: 'Miscelánea',
      proveedorId: 'prov-1',
      unidadCompra: 'Unidad',
      unidadVenta: 'Unidad',
      factorConversion: 1,
      costoUnitarioConIva: 5000,
      precioVentaFinal: 8000,
      stockActual: 10,
      stockMinimo: 0,
      activo: false,
      updatedAt: '2026-12-22T09:00:00.000Z',
    },
    // Legacy: costo undefined y stock string vacío (no debe envenenar con NaN)
    {
      id: 'p-dirty',
      codigoBarras: '',
      sku: 'DIRTY-1',
      nombre: 'Legacy sin costo',
      categoria: 'Miscelánea',
      proveedorId: 'prov-1',
      unidadCompra: 'Unidad',
      unidadVenta: 'Unidad',
      factorConversion: 1,
      costoUnitarioConIva: undefined as unknown as number,
      precioVentaFinal: 1000,
      stockActual: '' as unknown as number,
      stockMinimo: 0,
      activo: true,
      updatedAt: '',
    },
    // Legacy: activo undefined y valores numéricos guardados como string
    {
      id: 'p-str',
      codigoBarras: '',
      sku: 'STR-1',
      nombre: 'Legacy string',
      categoria: 'Miscelánea',
      proveedorId: 'prov-1',
      unidadCompra: 'Unidad',
      unidadVenta: 'Unidad',
      factorConversion: 1,
      costoUnitarioConIva: '1500' as unknown as number,
      precioVentaFinal: 2500,
      stockActual: '4' as unknown as number,
      stockMinimo: 0,
      activo: undefined as unknown as boolean,
      updatedAt: '',
    },
  ];

  // Lápiz (10 * 1000 = 10000) + Legacy string (4 * 1500 = 6000) = 16000
  assert.equal(calculateCapitalInmovilizado(base), 16000);

  // Simular edición de costo/stock del lápiz (1200 * 15 = 18000) => 24000
  const edited = base.map((p) =>
    p.id === 'p-lapiz' ? { ...p, costoUnitarioConIva: 1200, stockActual: 15 } : p
  );
  assert.equal(calculateCapitalInmovilizado(edited), 24000);

  // Simular venta de 5 lápices (10 * 1200 = 12000) => 18000
  const afterSale = edited.map((p) =>
    p.id === 'p-lapiz' ? { ...p, stockActual: 10 } : p
  );
  assert.equal(calculateCapitalInmovilizado(afterSale), 18000);

  // Normalización con comas, puntos de miles, $, vacío, null y undefined
  assert.equal(parseSafeNumber('1.000'), 1000);
  assert.equal(parseSafeNumber('12.500'), 12500);
  assert.equal(parseSafeNumber('$ 2.500'), 2500);
  assert.equal(parseSafeNumber('1.234,50'), 1234.5);
  assert.equal(parseSafeNumber('1,5'), 1.5);
  assert.equal(parseSafeNumber('10.5'), 10.5);
  assert.equal(parseSafeNumber(''), 0);
  assert.equal(parseSafeNumber(null), 0);
  assert.equal(parseSafeNumber(undefined), 0);
  assert.equal(parseSafeNumber('abc'), 0);
  assert.equal(parseSafeNumber(NaN), 0);

  const formattedProduct: ProductoInterno[] = [
    {
      ...base[0],
      costoUnitarioConIva: '$ 1.500' as unknown as number,
      stockActual: '2,5' as unknown as number,
    },
  ];
  assert.equal(calculateCapitalInmovilizado(formattedProduct), 3750);
});

test('calculateInventoryValuation keeps Capital inmovilizado at cost, tracks Valor en venta, and counts stocked items with zero cost', () => {
  const catalog: ProductoInterno[] = [
    {
      id: 'p-costed',
      codigoBarras: '7701',
      sku: 'ART-1',
      nombre: 'Cuaderno',
      categoria: 'Cuadernos y Libros',
      proveedorId: 'prov-1',
      unidadCompra: 'Unidad',
      unidadVenta: 'Unidad',
      factorConversion: 1,
      costoUnitarioConIva: 1000,
      precioVentaFinal: 2000,
      stockActual: 5,
      stockMinimo: 2,
      activo: true,
      updatedAt: '2026-12-22T09:00:00.000Z',
    },
    {
      id: 'p-zero-cost',
      codigoBarras: '7708991573161',
      sku: 'ART-2',
      nombre: 'Lápiz sin costo',
      categoria: 'Escritura y Marcadores',
      proveedorId: 'prov-1',
      unidadCompra: 'Unidad',
      unidadVenta: 'Unidad',
      factorConversion: 1,
      costoUnitarioConIva: 0,
      precioVentaFinal: 1500,
      stockActual: 10,
      stockMinimo: 2,
      activo: true,
      updatedAt: '2026-12-22T09:00:00.000Z',
    },
    {
      id: 'p-zero-stock',
      codigoBarras: '',
      sku: 'ART-3',
      nombre: 'Sin stock y sin costo',
      categoria: 'Miscelánea',
      proveedorId: 'prov-1',
      unidadCompra: 'Unidad',
      unidadVenta: 'Unidad',
      factorConversion: 1,
      costoUnitarioConIva: 0,
      precioVentaFinal: 500,
      stockActual: 0,
      stockMinimo: 0,
      activo: true,
      updatedAt: '2026-12-22T09:00:00.000Z',
    },
  ];

  // capital = 5 * 1000 = 5000; venta = 5 * 2000 + 10 * 1500 = 25000;
  // margenBrutoPotencial = 20000; sinCostoConStock = 1 (ART-2); productosConAlerta = 1 (ART-2)
  assert.deepEqual(calculateInventoryValuation(catalog), {
    capitalInmovilizado: 5000,
    valorVentaEstimado: 25000,
    margenBrutoPotencial: 20000,
    sinCostoConStock: 1,
    productosConAlerta: 1,
  });

  // Editar solo Precio venta final único * del lápiz sin costo:
  // Capital inmovilizado NO se altera; Valor en venta y Margen bruto potencial SÍ suben de inmediato.
  const priceEdited = catalog.map((p) =>
    p.id === 'p-zero-cost' ? { ...p, precioVentaFinal: 2000 } : p
  );
  assert.deepEqual(calculateInventoryValuation(priceEdited), {
    capitalInmovilizado: 5000,
    valorVentaEstimado: 30000,
    margenBrutoPotencial: 25000,
    sinCostoConStock: 1,
    productosConAlerta: 1,
  });

  // Editar solo Stock actual del artículo con costo > 0:
  // Capital inmovilizado, Valor en venta y Margen bruto potencial cambian de inmediato.
  const stockEdited = priceEdited.map((p) =>
    p.id === 'p-costed' ? { ...p, stockActual: 8 } : p
  );
  assert.deepEqual(calculateInventoryValuation(stockEdited), {
    capitalInmovilizado: 8000,
    valorVentaEstimado: 36000,
    margenBrutoPotencial: 28000,
    sinCostoConStock: 1,
    productosConAlerta: 1,
  });

  // Agregar producto con stock > 0, costo > 0 pero precioVenta <= costo:
  // Incrementa productosConAlerta sin incrementar sinCostoConStock.
  const withLossItem: ProductoInterno[] = [
    ...stockEdited,
    {
      ...catalog[0],
      id: 'p-loss',
      sku: 'ART-4',
      costoUnitarioConIva: 1000,
      precioVentaFinal: 900,
      stockActual: 3,
    },
  ];
  assert.deepEqual(calculateInventoryValuation(withLossItem), {
    capitalInmovilizado: 11000,
    valorVentaEstimado: 38700,
    margenBrutoPotencial: 27700,
    sinCostoConStock: 1,
    productosConAlerta: 2,
  });
});

test('calculateBoxUnitCost and calculateProductProfitability match 67744 / 24 example and flag break-even or loss', () => {
  assert.deepEqual(calculateBoxUnitCost(67744, 24), {
    costoUnitarioRedondeado: 2823,
    costoUnitarioExacto: 2822.67,
  });
  assert.deepEqual(calculateBoxUnitCost(0, 24), {
    costoUnitarioRedondeado: 0,
    costoUnitarioExacto: 0,
  });
  assert.deepEqual(calculateBoxUnitCost(67744, 0), {
    costoUnitarioRedondeado: 0,
    costoUnitarioExacto: 0,
  });

  // Precio 4000 vs costo 2823 => ganancia +1177/und, margen s/venta 29.4%, s/costo 41.7%, caja x24 = +28248
  assert.deepEqual(
    calculateProductProfitability({
      precioVentaFinal: 4000,
      costoUnitarioConIva: 2823,
      factorConversion: 24,
    }),
    {
      gananciaUnitaria: 1177,
      margenSobreVentaPct: 29.4,
      margenSobreCostoPct: 41.7,
      gananciaPorCaja: 28248,
      factorUsado: 24,
      estado: 'ok',
    }
  );

  // Empate (precio == costo)
  assert.equal(
    calculateProductProfitability({
      precioVentaFinal: 2823,
      costoUnitarioConIva: 2823,
      factorConversion: 24,
    }).estado,
    'empate'
  );

  // Pérdida (precio < costo)
  const loss = calculateProductProfitability({
    precioVentaFinal: 2500,
    costoUnitarioConIva: 2823,
    factorConversion: 24,
  });
  assert.equal(loss.estado, 'perdida');
  assert.equal(loss.gananciaUnitaria, -323);
  assert.equal(loss.gananciaPorCaja, -7752);

  // Margen bajo (>0 y <15% sobre venta)
  assert.equal(
    calculateProductProfitability({
      precioVentaFinal: 3000,
      costoUnitarioConIva: 2823,
      factorConversion: 24,
    }).estado,
    'bajo'
  );
});

test('getProductoUbicacion resolves ubicacion, zona+estante, or empty fallback', () => {
  assert.equal(getProductoUbicacion({ ubicacion: ' Nevera 1 ', zona: 'A', estante: '2' }), 'Nevera 1');
  assert.equal(getProductoUbicacion({ zona: 'Pasillo A', estante: 'Estante 3' }), 'Pasillo A · Estante 3');
  assert.equal(getProductoUbicacion({ zona: 'Vitrina 2' }), 'Vitrina 2');
  assert.equal(getProductoUbicacion({ estante: 'Góndola 1' }), 'Góndola 1');
  assert.equal(getProductoUbicacion({}), '');
  assert.equal(getProductoUbicacion(null), '');
});

test('getInventoryAlerts detects duplicates by barcode, SKU, and normalized name, separates agotados vs bajoStock, and flags sinUbicacion', () => {
  const makeProd = (overrides: Partial<ProductoInterno>): ProductoInterno => ({
    id: 'p-base',
    codigoBarras: '',
    sku: 'SKU-BASE',
    nombre: 'Base',
    categoria: 'Miscelánea',
    proveedorId: 'prov-1',
    unidadCompra: 'Unidad',
    unidadVenta: 'Unidad',
    factorConversion: 1,
    costoUnitarioConIva: 1000,
    precioVentaFinal: 2000,
    stockActual: 10,
    stockMinimo: 2,
    activo: true,
    updatedAt: '2026-12-23T09:00:00.000Z',
    ...overrides,
  });

  const catalog: ProductoInterno[] = [
    // Duplicados por nombre normalizado ("Chococono 90g")
    makeProd({ id: 'ch-1', sku: 'CH-1', nombre: 'Chococono 90g', stockActual: 5, ubicacion: 'Nevera 1' }),
    makeProd({ id: 'ch-2', sku: 'CH-2', nombre: '  chococóno   90g ', stockActual: 0, ubicacion: '' }),
    // Duplicados por código de barras
    makeProd({ id: 'bc-1', sku: 'LAP-1', codigoBarras: '7708991573161', nombre: 'Lápiz Rojo', stockActual: 2, stockMinimo: 5, ubicacion: 'Vitrina 1' }),
    makeProd({ id: 'bc-2', sku: 'LAP-2', codigoBarras: '7708991573161', nombre: 'Lápiz HB', stockActual: 8, stockMinimo: 2, zona: 'Pasillo A', estante: '2' }),
    // Duplicados por SKU
    makeProd({ id: 'sk-1', sku: 'MAR-9', nombre: 'Marcador Azul', stockActual: 10, ubicacion: 'Estante 4' }),
    makeProd({ id: 'sk-2', sku: ' mar-9 ', nombre: 'Marcador Negro', stockActual: 10, ubicacion: 'Estante 4' }),
    // Servicio (excluido de agotados/bajoStock/sinUbicacion)
    makeProd({ id: 'srv-1', sku: 'SRV-1', nombre: 'Fotocopia', esServicio: true, stockActual: 0, stockMinimo: 0, ubicacion: '' }),
    // Inactivo (excluido)
    makeProd({ id: 'off-1', sku: 'CH-1', nombre: 'Chococono 90g', activo: false, stockActual: 0 }),
  ];

  const report = getInventoryAlerts(catalog);
  assert.equal(report.duplicados.length, 3);
  assert.equal(report.duplicadosIds.length, 6);

  const chocoGroup = report.duplicados.find((g) => g.items.some((i) => i.id === 'ch-1'));
  assert.ok(chocoGroup);
  assert.deepEqual(chocoGroup.motivos, ['nombre']);
  assert.equal(chocoGroup.items.length, 2);

  const bcGroup = report.duplicados.find((g) => g.items.some((i) => i.id === 'bc-1'));
  assert.ok(bcGroup);
  assert.deepEqual(bcGroup.motivos, ['codigoBarras']);

  const skuGroup = report.duplicados.find((g) => g.items.some((i) => i.id === 'sk-1'));
  assert.ok(skuGroup);
  assert.deepEqual(skuGroup.motivos, ['sku']);

  // Agotado solo ch-2 (stock 0, no servicio, no inactivo)
  assert.deepEqual(report.agotados.map((p) => p.id), ['ch-2']);
  // Bajo stock solo bc-1 (0 < 2 <= 5)
  assert.deepEqual(report.bajoStock.map((p) => p.id), ['bc-1']);
  // Sin ubicación solo ch-2 (srv-1 es servicio, bc-2 tiene zona+estante)
  assert.deepEqual(report.sinUbicacion.map((p) => p.id), ['ch-2']);
  assert.equal(report.totalAlertas, 6);
});
