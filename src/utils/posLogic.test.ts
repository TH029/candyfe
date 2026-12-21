import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAccountingCsv,
  buildJsonBackup,
  calculateCashChange,
  calculateCashCloseSummary,
  calculatePurchaseConversion,
  calculateSaleTotals,
  calculateUnitMargin,
  calculateWeightedAverageCost,
  filterPedidos,
  filterVentasAuditoria,
  formatTicketNumber,
  generateUniqueSku,
  isSkuTaken,
  isStockLow,
  isValidPin4,
  parseEditableUnitPrice,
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

test('buildJsonBackup creates valid JSON summary without IVA sales breakdown', () => {
  const raw = buildJsonBackup({
    negocio: {
      nombreComercial: 'MISELANEA Y PAPELERIA CANDYFE',
      nit: '30088664-8',
      propietarios: 'Candelaria Pérez García',
    },
    ventas: [],
    gastos: [],
    compras: [],
    abonos: [],
    cierresCount: 1,
    productosCount: 14,
    clientesCount: 3,
  });
  const parsed = JSON.parse(raw);
  assert.equal(parsed.regimen, 'Código 49 - No responsable de IVA');
  assert.equal(parsed.productosCount, 14);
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

