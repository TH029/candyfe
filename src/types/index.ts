export type Role = 'Administrador' | 'Cajero' | 'Vendedor';

export type NavSection =
  | 'nueva_factura'
  | 'productos'
  | 'ventas_dia'
  | 'facturas'
  | 'reportes'
  | 'configuracion'
  | 'mi_perfil';

export type PermissionAction =
  | 'view_nueva_factura'
  | 'emitir_factura'
  | 'guardar_borrador'
  | 'view_productos'
  | 'create_product'
  | 'edit_product'
  | 'delete_product'
  | 'import_products'
  | 'adjust_stock'
  | 'view_ventas_dia'
  | 'cerrar_caja'
  | 'view_facturas'
  | 'enviar_factura'
  | 'view_reportes'
  | 'view_configuracion';

export interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  avatar: string;
  active: boolean;
  documentId: string;
  phone: string;
}

export interface AuthSession {
  userId: string;
  loginAt: number;
  expiresAt: number;
  rememberMe: boolean;
}

export type Category =
  | 'Cuadernos y Libros'
  | 'Escritura'
  | 'Papel y Resmas'
  | 'Arte y Manualidades'
  | 'Oficina y Archivadores'
  | 'Escolares'
  | 'Impresión y Fotocopias'
  | 'Otros';

export type StockStatus = 'por_acabarse' | 'bajo_stock' | 'saludable' | 'agotado';

export type ProductTag = 'Más vendido' | 'Nuevo' | 'Sin movimiento';

export type PriceListType = 'publico' | 'mayorista' | 'colegios';

export interface PriceHistoryEntry {
  date: string; // DD/MM/AAAA
  price: number;
  reason: string;
  user: string;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: Category;
  subcategory: string;
  price: number; // COP sin decimales
  wholesalePrice: number;
  schoolPrice: number;
  cost: number;
  ivaRate: 0 | 0.19;
  stock: number;
  minStock: number;
  unit: string;
  supplier: string;
  image: string;
  iconKey: string;
  gallery: string[];
  description: string;
  specs: Record<string, string>;
  tags: ProductTag[];
  active: boolean;
  updatedAt: string; // ISO date string
  notes?: string;
  favorite?: boolean;
  customFields?: Record<string, string>;
  recentSales30d: number;
  priceHistory: PriceHistoryEntry[];
  boughtTogetherIds?: string[];
}

export interface TrashItem {
  product: Product;
  deletedAt: string; // ISO
  deletedBy: string;
}

export interface InvoiceItem {
  productId: string;
  name: string;
  sku: string;
  image: string;
  iconKey: string;
  unitPrice: number;
  ivaRate: 0 | 0.19;
  quantity: number;
  availableStock: number;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  addedOrder: number;
}

export type DocumentType = 'CC' | 'NIT' | 'CE' | 'Pasaporte' | 'TI';

export type TaxRegime = 'Simplificado' | 'Común' | 'No responsable de IVA';

export interface Customer {
  documentType: DocumentType;
  documentNumber: string;
  name: string;
  email: string;
  address: string;
  phone: string;
  city?: string;
  department?: string;
  taxRegime?: TaxRegime;
  economicActivity?: string;
  notes?: string;
  isFrequent?: boolean;
  lastCustomMessage?: string;
}

export type PaymentMethod =
  | 'Efectivo'
  | 'Tarjeta'
  | 'Nequi'
  | 'Daviplata'
  | 'Transferencia';

export type DianStatus =
  | 'Aceptada'
  | 'Rechazada'
  | 'Borrador'
  | 'En proceso'
  | 'Pendiente (Sin conexión)';

export type DeliveryChannel = 'correo' | 'whatsapp' | 'ambos';

export type DeliveryStatus =
  | 'Pendiente'
  | 'Enviado por correo'
  | 'Enviado por WhatsApp'
  | 'Enviado por ambos';

export interface InvoiceDeliveryLog {
  id: string;
  timestamp: string; // ISO
  channel: 'correo' | 'whatsapp';
  recipient: string;
  message: string;
  sentBy: string;
  sentByRole: Role;
  attachedPdf: boolean;
  attachedXml: boolean;
  whatsappUrl?: string;
}

export interface MessageTemplate {
  id: string;
  name: string;
  content: string;
}

export interface Invoice {
  id: string;
  number: string; // e.g. FE-001042
  cufe: string;
  date: string; // ISO string
  customer: Customer;
  items: InvoiceItem[];
  subtotal: number;
  totalDiscount: number;
  ivaTotal: number;
  total: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  change: number;
  dianStatus: DianStatus;
  cashierName: string;
  cashierRole: Role;
  priceList: PriceListType;
  xmlContent?: string;
  offlineQueued?: boolean;
  deliveryStatus?: DeliveryStatus;
  deliveryHistory?: InvoiceDeliveryLog[];
}

export interface AuditEntry {
  id: string;
  timestamp: string; // ISO
  user: string;
  role: Role;
  action: string;
  entity: string;
  detail: string;
}

export interface SavedFilter {
  id: string;
  name: string;
  category: string;
  status: string;
  priceMin: string;
  priceMax: string;
}

export interface StoreConfig {
  businessName: string;
  nit: string;
  regime: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  dianResolution: string;
  dianPrefix: string;
  dianRangeFrom: number;
  dianRangeTo: number;
  dianValidUntil: string;
  certificateOwner: string;
  certificateExpiry: string;
  posWidth: '58mm' | '80mm';
  autoPrint: boolean;
  lowStockEmailAlerts: boolean;
  alertEmail: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}
