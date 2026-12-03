import {
  Customer,
  DeliveryChannel,
  DeliveryStatus,
  Invoice,
  InvoiceItem,
  PermissionAction,
  PriceListType,
  Product,
  Role,
  StockStatus,
  StoreConfig,
} from '../types';
import { formatCOP, formatDateTimeCO } from './formatters';

export function getStockStatus(stock: number, minStock: number): StockStatus {
  if (stock <= 0) return 'agotado';
  if (stock <= minStock || stock < 5) return 'por_acabarse';
  if (stock <= minStock * 2) return 'bajo_stock';
  return 'saludable';
}

export function getStockStatusMeta(status: StockStatus): {
  label: string;
  tooltip: string;
  badgeClass: string;
  barColor: string;
} {
  switch (status) {
    case 'agotado':
      return {
        label: 'Agotado',
        tooltip: 'Stock en 0 unidades. Requiere reposición inmediata.',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
        barColor: 'bg-slate-400',
      };
    case 'por_acabarse':
      return {
        label: 'Por acabarse',
        tooltip: 'Stock menor o igual al mínimo (o menor a 5 unidades).',
        badgeClass: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
        barColor: 'bg-[#F04438]',
      };
    case 'bajo_stock':
      return {
        label: 'Bajo stock',
        tooltip: 'Stock entre el mínimo y el doble del mínimo establecido.',
        badgeClass: 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]',
        barColor: 'bg-[#F79009]',
      };
    case 'saludable':
      return {
        label: 'Stock saludable',
        tooltip: 'Stock superior al doble del mínimo establecido.',
        badgeClass: 'bg-[#ECFDF3] text-[#027A48] border-[#ABEFC6]',
        barColor: 'bg-[#12B76A]',
      };
  }
}

export function getStockUrgencyRank(product: Pick<Product, 'stock' | 'minStock'>): number {
  const status = getStockStatus(product.stock, product.minStock);
  if (status === 'por_acabarse') return 0;
  if (status === 'agotado') return 1;
  if (status === 'bajo_stock') return 2;
  return 3;
}

export function getMissingUnitsToHealthy(stock: number, minStock: number): number {
  const target = Math.max(minStock * 2 + 1, minStock + 5);
  return Math.max(0, target - stock);
}

export function getMissingUnitsToMinimum(stock: number, minStock: number): number {
  return Math.max(0, minStock - stock);
}

export function getProductPriceByList(product: Product, priceList: PriceListType): number {
  if (priceList === 'mayorista') return product.wholesalePrice || Math.round(product.price * 0.9);
  if (priceList === 'colegios') return product.schoolPrice || Math.round(product.price * 0.85);
  return product.price;
}

export interface InvoiceLineCalculation {
  grossLine: number;
  discountAmount: number;
  netLine: number;
  ivaAmount: number;
  totalLine: number;
}

export function calculateLineTotals(item: InvoiceItem): InvoiceLineCalculation {
  const qty = Math.max(0, item.quantity);
  const grossLine = Math.round(item.unitPrice * qty);
  let discountAmount = 0;
  if (item.discountType === 'percent') {
    const pct = Math.min(100, Math.max(0, item.discountValue));
    discountAmount = Math.round((grossLine * pct) / 100);
  } else {
    discountAmount = Math.min(grossLine, Math.max(0, Math.round(item.discountValue)));
  }
  const netLine = Math.max(0, grossLine - discountAmount);
  const ivaAmount = item.ivaRate > 0 ? Math.round(netLine * item.ivaRate) : 0;
  const totalLine = netLine + ivaAmount;
  return { grossLine, discountAmount, netLine, ivaAmount, totalLine };
}

export interface InvoiceSummaryTotals {
  itemCount: number;
  totalUnits: number;
  grossSubtotal: number;
  itemDiscounts: number;
  extraDiscount: number;
  totalDiscount: number;
  netSubtotal: number;
  ivaTotal: number;
  total: number;
}

export function calculateInvoiceTotals(
  items: InvoiceItem[],
  customerDiscountPercent = 0
): InvoiceSummaryTotals {
  let totalUnits = 0;
  let grossSubtotal = 0;
  let itemDiscounts = 0;
  let netBeforeExtra = 0;
  let ivaBeforeExtra = 0;

  for (const item of items) {
    const calc = calculateLineTotals(item);
    totalUnits += item.quantity;
    grossSubtotal += calc.grossLine;
    itemDiscounts += calc.discountAmount;
    netBeforeExtra += calc.netLine;
    ivaBeforeExtra += calc.ivaAmount;
  }

  const pct = Math.min(50, Math.max(0, customerDiscountPercent));
  const extraDiscount = pct > 0 ? Math.round((netBeforeExtra * pct) / 100) : 0;
  const ratioAfterExtra = netBeforeExtra > 0 ? (netBeforeExtra - extraDiscount) / netBeforeExtra : 1;
  const netSubtotal = Math.max(0, netBeforeExtra - extraDiscount);
  const ivaTotal = Math.round(ivaBeforeExtra * ratioAfterExtra);
  const total = netSubtotal + ivaTotal;

  return {
    itemCount: items.length,
    totalUnits,
    grossSubtotal,
    itemDiscounts,
    extraDiscount,
    totalDiscount: itemDiscounts + extraDiscount,
    netSubtotal,
    ivaTotal,
    total,
  };
}

export interface CustomerValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof Customer, string>>;
}

export const CONSUMIDOR_FINAL_PRESET: Customer = {
  documentType: 'CC',
  documentNumber: '222222222222',
  name: 'Consumidor Final',
  email: 'consumidor@candyfe.co',
  address: 'Mostrador Principal — Bogotá',
  phone: '6013456789',
  city: 'Bogotá',
  department: 'Bogotá D.C.',
  taxRegime: 'No responsable de IVA',
  economicActivity: '',
  notes: '',
  isFrequent: false,
};

export function validateCustomerDocument(documentNumber: string): string {
  const cleanDoc = documentNumber.replace(/[.\-\s]/g, '');
  if (!cleanDoc || !/^\d{6,12}$/.test(cleanDoc)) {
    return 'Ingresa al menos 6 dígitos';
  }
  return '';
}

export function validateCustomer(customer: Customer): CustomerValidationResult {
  const errors: Partial<Record<keyof Customer, string>> = {};
  if (!customer.name.trim() || customer.name.trim().length < 3) {
    errors.name = 'Mínimo 3 caracteres';
  }
  const docErr = validateCustomerDocument(customer.documentNumber);
  if (docErr) {
    errors.documentNumber = docErr;
  }
  if (!customer.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim())) {
    errors.email = 'Ingresa un correo válido';
  }
  if (customer.phone.trim() && !/^\d{7,12}$/.test(customer.phone.replace(/[\s+\-()]/g, ''))) {
    errors.phone = 'El teléfono debe contener entre 7 y 12 dígitos.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function suggestAlternativeSku(existingSkus: string[], baseSku: string): string {
  const normalized = new Set(existingSkus.map((s) => s.trim().toUpperCase()));
  const cleanBase = baseSku.trim().toUpperCase() || 'CF-PROD';
  if (!normalized.has(cleanBase)) return cleanBase;

  for (let i = 2; i < 999; i++) {
    const candidate = `${cleanBase}-${String(i).padStart(2, '0')}`;
    if (!normalized.has(candidate)) return candidate;
  }
  return `${cleanBase}-${Date.now().toString().slice(-4)}`;
}

export function validateUserFullName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'El nombre completo es obligatorio.';
  }
  if (trimmed.length < 3) {
    return 'El nombre completo debe tener mínimo 3 caracteres.';
  }
  if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s]+$/.test(trimmed)) {
    return 'El nombre completo solo puede contener letras y espacios.';
  }
  return '';
}

export function validateStoreName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'El nombre de la papelería es obligatorio.';
  }
  if (trimmed.length < 3) {
    return 'El nombre de la papelería debe tener mínimo 3 caracteres.';
  }
  return '';
}

export function validateProductName(
  name: string,
  existingProducts: Array<{ id: string; name: string }>,
  currentId?: string
): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'El nombre del producto es obligatorio.';
  }
  if (trimmed.length < 3) {
    return 'El nombre del producto debe tener mínimo 3 caracteres.';
  }
  const normalized = trimmed.toLowerCase();
  const duplicate = existingProducts.some(
    (p) => p.id !== currentId && p.name.trim().toLowerCase() === normalized
  );
  if (duplicate) {
    return 'Ya existe un producto con ese nombre exacto.';
  }
  return '';
}

export function validateCustomerName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'El nombre o razón social es obligatorio.';
  }
  if (trimmed.length < 3) {
    return 'El nombre o razón social debe tener mínimo 3 caracteres.';
  }
  return '';
}

export function formatDisplayName(name: string | undefined | null, fallback = 'Sin nombre'): string {
  const trimmed = (name ?? '').trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export function getUserInitial(name: string | undefined | null): string {
  const trimmed = (name ?? '').trim();
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : 'U';
}

export function calculateSuggestedRestock(product: Pick<Product, 'stock' | 'minStock' | 'recentSales30d'>): number {
  const targetStock = Math.max(product.minStock * 3, Math.ceil(product.recentSales30d * 0.75), product.minStock + 10);
  return Math.max(0, targetStock - product.stock);
}

const ROLE_PERMISSIONS: Record<Role, Set<PermissionAction>> = {
  Administrador: new Set<PermissionAction>([
    'view_nueva_factura',
    'emitir_factura',
    'guardar_borrador',
    'view_productos',
    'create_product',
    'edit_product',
    'delete_product',
    'import_products',
    'adjust_stock',
    'view_ventas_dia',
    'cerrar_caja',
    'view_facturas',
    'enviar_factura',
    'view_reportes',
    'view_configuracion',
  ]),
  Cajero: new Set<PermissionAction>([
    'view_nueva_factura',
    'emitir_factura',
    'guardar_borrador',
    'view_productos',
    'view_ventas_dia',
    'cerrar_caja',
    'view_facturas',
    'enviar_factura',
  ]),
  Vendedor: new Set<PermissionAction>([
    'view_nueva_factura',
    'guardar_borrador',
    'view_productos',
  ]),
};

export function canPerformAction(role: Role, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.has(action) ?? false;
}

export function normalizeColombianWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '+57 ';
  const national = digits.startsWith('57') && digits.length >= 12 ? digits.slice(2, 12) : digits.slice(-10);
  return `+57 ${national}`;
}

export function validateColombianWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const national = digits.startsWith('57') && digits.length > 10 ? digits.slice(2) : digits;
  if (!national) {
    return 'Ingresa el número de WhatsApp del cliente.';
  }
  if (!/^\d{10}$/.test(national)) {
    return 'El número WhatsApp colombiano debe tener 10 dígitos (ej. +57 3108845120).';
  }
  return '';
}

export function validateDeliveryEmail(email: string): string {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'El correo electrónico del cliente es obligatorio.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Ingresa un correo electrónico válido.';
  }
  return '';
}

export function buildSimulatedQrVerificationUrl(invoice: Pick<Invoice, 'number' | 'cufe'>): string {
  const key = (invoice.cufe || invoice.number).trim();
  return `https://dian.candyfe.co/verificar-qr/${encodeURIComponent(key)}`;
}

export function buildDefaultInvoiceMessage(
  invoice: Pick<Invoice, 'number' | 'total' | 'cufe' | 'customer'>,
  storeName: string
): string {
  const customerName = formatDisplayName(invoice.customer.name, 'Cliente no registrado');
  const storeDisplay = formatDisplayName(storeName, 'CandyFe Papelería');
  const formattedTotal = formatCOP(invoice.total);
  const qrLink = buildSimulatedQrVerificationUrl(invoice);
  return `Hola ${customerName}, adjuntamos tu factura electrónica N° ${invoice.number} de ${storeDisplay} por un total de ${formattedTotal} COP. ¡Gracias por tu compra! Verificación QR: ${qrLink}`;
}

export function renderInvoiceMessageTemplate(
  templateContent: string,
  invoice: Pick<Invoice, 'number' | 'total' | 'date' | 'cufe' | 'customer'>,
  storeName: string
): string {
  const customerName = formatDisplayName(invoice.customer.name, 'Cliente no registrado');
  const storeDisplay = formatDisplayName(storeName, 'CandyFe Papelería');
  const totalFormatted = formatCOP(invoice.total);
  const dateFormatted = formatDateTimeCO(invoice.date);

  return templateContent
    .replace(/\[Nombre\]/gi, customerName)
    .replace(/\[N°\s*Factura\]/gi, invoice.number)
    .replace(/\[Total\]/gi, totalFormatted)
    .replace(/\[Fecha\]/gi, dateFormatted)
    .replace(/\[Papelería\]/gi, storeDisplay)
    .replace(/\$\s*\$\s*/g, '$ ');
}

export function buildWhatsAppWebUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const fullDigits = digits.startsWith('57') && digits.length >= 12 ? digits : `57${digits.slice(-10)}`;
  return `https://wa.me/${fullDigits}?text=${encodeURIComponent(message)}`;
}

export function computeNextDeliveryStatus(
  currentStatus: DeliveryStatus | undefined,
  sentChannel: DeliveryChannel
): DeliveryStatus {
  if (sentChannel === 'ambos') return 'Enviado por ambos';
  if (sentChannel === 'correo') {
    if (currentStatus === 'Enviado por WhatsApp' || currentStatus === 'Enviado por ambos') {
      return 'Enviado por ambos';
    }
    return 'Enviado por correo';
  }
  if (currentStatus === 'Enviado por correo' || currentStatus === 'Enviado por ambos') {
    return 'Enviado por ambos';
  }
  return 'Enviado por WhatsApp';
}

export function generateCufe(invoiceNumber: string, nit: string, total: number): string {
  const seed = `${invoiceNumber}|${nit}|${total}|DIAN-CO`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const hex1 = hash.toString(16).padStart(8, '0');
  const hex2 = ((hash ^ 0x9e3779b9) >>> 0).toString(16).padStart(8, '0');
  return `${hex1}${hex2}c4f92a8e110b7d3e6f52a19c8e4d201a9b7c6e5f4a3b2c1d8e9f0a1b`.slice(0, 64);
}

export function generateDianXml(invoice: Invoice, store: StoreConfig): string {
  const issueDate = invoice.date.slice(0, 10);
  const issueTime = new Date(invoice.date).toTimeString().slice(0, 8) + '-05:00';
  const linesXml = invoice.items
    .map((item, idx) => {
      const calc = calculateLineTotals(item);
      return `  <cac:InvoiceLine>
    <cbc:ID>${idx + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="94">${item.quantity}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="COP">${calc.netLine}</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Description>${escapeXml(formatDisplayName(item.name, 'Sin nombre'))}</cbc:Description>
      <cac:SellersItemIdentification><cbc:ID>${escapeXml(item.sku)}</cbc:ID></cac:SellersItemIdentification>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="COP">${item.unitPrice}</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:UBLVersionID>UBL 2.1</cbc:UBLVersionID>
  <cbc:ProfileID>DIAN 2.1: Factura Electrónica de Venta</cbc:ProfileID>
  <cbc:ID>${escapeXml(invoice.number)}</cbc:ID>
  <cbc:UUID schemeName="CUFE-SHA384">${invoice.cufe}</cbc:UUID>
  <cbc:IssueDate>${issueDate}</cbc:IssueDate>
  <cbc:IssueTime>${issueTime}</cbc:IssueTime>
  <cbc:DocumentCurrencyCode>COP</cbc:DocumentCurrencyCode>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(formatDisplayName(store.businessName, 'Sin nombre'))}</cbc:RegistrationName>
        <cbc:CompanyID>${escapeXml(store.nit)}</cbc:CompanyID>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(formatDisplayName(invoice.customer.name, 'Cliente no registrado'))}</cbc:RegistrationName>
        <cbc:CompanyID schemeName="${invoice.customer.documentType}">${escapeXml(invoice.customer.documentNumber)}</cbc:CompanyID>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="COP">${invoice.subtotal}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="COP">${invoice.subtotal}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="COP">${invoice.total}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="COP">${invoice.total}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${linesXml}
</Invoice>`;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
