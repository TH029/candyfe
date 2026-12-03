import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCOP, formatDateCO, roundTo100 } from './formatters';
import {
  buildDefaultInvoiceMessage,
  buildWhatsAppWebUrl,
  calculateInvoiceTotals,
  calculateLineTotals,
  canPerformAction,
  computeNextDeliveryStatus,
  formatDisplayName,
  getStockStatus,
  getUserInitial,
  normalizeColombianWhatsAppPhone,
  renderInvoiceMessageTemplate,
  suggestAlternativeSku,
  validateColombianWhatsAppPhone,
  validateCustomer,
  validateCustomerName,
  validateDeliveryEmail,
  validateProductName,
  validateStoreName,
  validateUserFullName,
} from './businessLogic';
import { INITIAL_PRODUCTS } from '../data/seedData';

test('formatCOP formats Colombian pesos without decimals', () => {
  assert.equal(formatCOP(1250), '$ 1.250');
  assert.equal(formatCOP(12500), '$ 12.500');
  assert.equal(formatCOP(125000), '$ 125.000');
  assert.equal(formatCOP(0), '$ 0');
  assert.equal(roundTo100(12430), 12500);
});

test('formatDateCO formats dates in DD/MM/AAAA', () => {
  const date = new Date(2026, 11, 2, 10, 30, 0); // Dec 2, 2026
  assert.equal(formatDateCO(date), '02/12/2026');
});

test('seed catalog contains exactly 30 products', () => {
  assert.equal(INITIAL_PRODUCTS.length, 30);
});

test('getStockStatus computes traffic light statuses accurately', () => {
  assert.equal(getStockStatus(0, 5), 'agotado');
  assert.equal(getStockStatus(2, 5), 'por_acabarse');
  assert.equal(getStockStatus(4, 2), 'por_acabarse'); // < 5
  assert.equal(getStockStatus(12, 8), 'bajo_stock'); // between min and 2*min
  assert.equal(getStockStatus(140, 5), 'saludable'); // > 2*min
});

test('invoice calculations compute discounts, 19% IVA and COP total accurately', () => {
  const itemWithIva = {
    productId: 'p-05',
    name: 'Esfero negro',
    sku: 'CF-ESC-001',
    image: '',
    iconKey: 'pen_black',
    unitPrice: 1200,
    ivaRate: 0.19 as const,
    quantity: 10,
    availableStock: 40,
    discountType: 'percent' as const,
    discountValue: 10,
    addedOrder: 1,
  };
  const line = calculateLineTotals(itemWithIva);
  assert.equal(line.grossLine, 12000);
  assert.equal(line.discountAmount, 1200);
  assert.equal(line.netLine, 10800);
  assert.equal(line.ivaAmount, 2052);
  assert.equal(line.totalLine, 12852);

  const itemNoIva = {
    productId: 'p-01',
    name: 'Cuaderno cuadriculado 100 hojas',
    sku: 'CF-CUA-100',
    image: '',
    iconKey: 'notebook',
    unitPrice: 4500,
    ivaRate: 0 as const,
    quantity: 2,
    availableStock: 140,
    discountType: 'fixed' as const,
    discountValue: 0,
    addedOrder: 2,
  };

  const summary = calculateInvoiceTotals([itemWithIva, itemNoIva]);
  assert.equal(summary.itemCount, 2);
  assert.equal(summary.totalUnits, 12);
  assert.equal(summary.netSubtotal, 19800);
  assert.equal(summary.ivaTotal, 2052);
  assert.equal(summary.total, 21852);
});

test('validateCustomer validates NIT, Cedula, TI (min 6 digits) and email', () => {
  const valid = validateCustomer({
    documentType: 'NIT',
    documentNumber: '900845123',
    name: 'Colegio Los Andes',
    email: 'compras@losandes.edu.co',
    address: 'Bogotá',
    phone: '3104528910',
  });
  assert.equal(valid.valid, true);

  const validTi = validateCustomer({
    documentType: 'TI',
    documentNumber: '1023456789',
    name: 'Sofía Martínez',
    email: 'sofia@correo.co',
    address: 'Medellín',
    phone: '3001234567',
  });
  assert.equal(validTi.valid, true);

  const invalid = validateCustomer({
    documentType: 'CC',
    documentNumber: '12345',
    name: 'A',
    email: 'correo-malo',
    address: '',
    phone: '123',
  });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.name, 'Mínimo 3 caracteres');
  assert.equal(invalid.errors.documentNumber, 'Ingresa al menos 6 dígitos');
  assert.equal(invalid.errors.email, 'Ingresa un correo válido');
  assert.ok(invalid.errors.phone);
});

test('suggestAlternativeSku resolves duplicate SKUs cleanly', () => {
  const existing = ['CF-CUA-100', 'CF-CUA-100-02'];
  assert.equal(suggestAlternativeSku(existing, 'CF-CUA-100'), 'CF-CUA-100-03');
  assert.equal(suggestAlternativeSku(existing, 'CF-NEW-001'), 'CF-NEW-001');
});

test('RBAC role permissions match specification', () => {
  assert.equal(canPerformAction('Administrador', 'edit_product'), true);
  assert.equal(canPerformAction('Administrador', 'view_configuracion'), true);
  assert.equal(canPerformAction('Administrador', 'enviar_factura'), true);
  assert.equal(canPerformAction('Cajero', 'emitir_factura'), true);
  assert.equal(canPerformAction('Cajero', 'enviar_factura'), true);
  assert.equal(canPerformAction('Cajero', 'edit_product'), false);
  assert.equal(canPerformAction('Cajero', 'view_reportes'), false);
  assert.equal(canPerformAction('Vendedor', 'guardar_borrador'), true);
  assert.equal(canPerformAction('Vendedor', 'emitir_factura'), false);
  assert.equal(canPerformAction('Vendedor', 'enviar_factura'), false);
  assert.equal(canPerformAction('Vendedor', 'cerrar_caja'), false);
});

test('name validators enforce rules and prevent duplicates', () => {
  assert.equal(validateUserFullName('María José Pérez'), '');
  assert.notEqual(validateUserFullName(''), '');
  assert.notEqual(validateUserFullName('Ab'), '');
  assert.notEqual(validateUserFullName('Laura 123'), '');

  assert.equal(validateStoreName('CandyFe Centro'), '');
  assert.notEqual(validateStoreName('AB'), '');
  assert.notEqual(validateStoreName('   '), '');

  const catalog = [
    { id: 'p-1', name: 'Esfero negro' },
    { id: 'p-2', name: 'Lápiz HB' },
  ];
  assert.equal(validateProductName('Esfero azul', catalog), '');
  assert.equal(validateProductName('esfero negro', catalog, 'p-1'), '');
  assert.notEqual(validateProductName('  ESFERO NEGRO  ', catalog, 'p-2'), '');
  assert.notEqual(validateProductName('ab', catalog), '');

  assert.equal(validateCustomerName('Papelería El Sol SAS'), '');
  assert.notEqual(validateCustomerName('Jo'), '');

  assert.equal(formatDisplayName('', 'Sin nombre'), 'Sin nombre');
  assert.equal(formatDisplayName('   ', 'Cliente no registrado'), 'Cliente no registrado');
  assert.equal(formatDisplayName('  Laura Gómez  ', 'Sin nombre'), 'Laura Gómez');
  assert.equal(getUserInitial('  maría  '), 'M');
  assert.equal(getUserInitial(''), 'U');
});

test('invoice email and WhatsApp delivery helpers work accurately', () => {
  assert.equal(normalizeColombianWhatsAppPhone('3108845120'), '+57 3108845120');
  assert.equal(normalizeColombianWhatsAppPhone('+57 318 902 3411'), '+57 3189023411');
  assert.equal(validateColombianWhatsAppPhone('+57 3108845120'), '');
  assert.notEqual(validateColombianWhatsAppPhone('12345'), '');
  assert.equal(validateDeliveryEmail('cliente@empresa.co'), '');
  assert.notEqual(validateDeliveryEmail('mal-correo'), '');

  const sampleInv = {
    number: 'FE-001041',
    total: 115924,
    date: '2026-12-02T14:15:00.000Z',
    cufe: 'abc123qr',
    customer: {
      documentType: 'NIT' as const,
      documentNumber: '900845123',
      name: 'Colegio Los Andes',
      email: 'compras@losandes.edu.co',
      address: 'Bogotá',
      phone: '3108845120',
    },
  };

  const defaultMsg = buildDefaultInvoiceMessage(sampleInv, 'CandyFe Papelería');
  assert.ok(defaultMsg.includes('Colegio Los Andes'));
  assert.ok(defaultMsg.includes('FE-001041'));
  assert.ok(defaultMsg.includes('$ 115.924'));
  assert.ok(defaultMsg.includes('https://dian.candyfe.co/verificar-qr/abc123qr'));

  const rendered = renderInvoiceMessageTemplate(
    'Hola [Nombre], factura [N° Factura] de [Papelería] por $ [Total] el [Fecha]',
    sampleInv,
    'CandyFe Norte'
  );
  assert.ok(rendered.includes('Hola Colegio Los Andes'));
  assert.ok(rendered.includes('FE-001041'));
  assert.ok(rendered.includes('CandyFe Norte'));
  assert.ok(!rendered.includes('$ $'));

  const waUrl = buildWhatsAppWebUrl('+57 3108845120', 'Hola prueba');
  assert.equal(waUrl, 'https://wa.me/573108845120?text=Hola%20prueba');

  assert.equal(computeNextDeliveryStatus('Pendiente', 'correo'), 'Enviado por correo');
  assert.equal(computeNextDeliveryStatus('Enviado por correo', 'whatsapp'), 'Enviado por ambos');
  assert.equal(computeNextDeliveryStatus('Enviado por WhatsApp', 'correo'), 'Enviado por ambos');
  assert.equal(computeNextDeliveryStatus(undefined, 'ambos'), 'Enviado por ambos');
});
