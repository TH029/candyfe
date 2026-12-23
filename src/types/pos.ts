export type PosNavSection =
  | 'caja'
  | 'cotizaciones'
  | 'pedidos'
  | 'comprobantes'
  | 'inventario'
  | 'cierre'
  | 'clientes'
  | 'operadores'
  | 'configuracion';

export type BloqueoModo = 'sesion' | 'por_modulo';
export type EstadoPedido = 'Pendiente / En camino' | 'Recibido';
export type OrigenFechaPedido = 'foto' | 'sistema';
export type FormatoRecibo = '58mm' | '80mm' | 'carta';
export type RedondeoCop = 0 | 50 | 100;
export type TemaVisual = 'claro' | 'oscuro';
export type TamanoTexto = 'normal' | 'grande';
export type OrigenPagoCompra = 'Efectivo de caja' | 'Transferencia / Externo';
export type EstadoEncargo = 'Pendiente' | 'Listo' | 'Entregado';

export type RolOperador = 'Propietaria' | 'Cajero/Ayudante';

export type MetodoPagoInterno = 'Efectivo' | 'Transferencia' | 'Fiado' | 'Mixto';

export type BilleteraTransferencia = 'Nequi' | 'Daviplata' | 'Bancolombia' | 'Otro';

export type CategoriaProducto =
  | 'Cuadernos y Libros'
  | 'Escritura y Marcadores'
  | 'Papel y Resmas'
  | 'Arte y Escolar'
  | 'Oficina y Archivo'
  | 'Miscelánea'
  | 'Impresión y Copias';

export interface ComboComponente {
  productId: string;
  cantidad: number;
}

export interface ConfiguracionNegocio {
  nombreComercial: string;
  propietaria: string;
  nit: string;
  direccion: string;
  ciudad: string;
  actividadEconomica: string;
  responsabilidadCodigo: string;
  responsabilidadTexto: string;
  telefono: string;
  consecutivoTicket: number;
  baseInicialDefecto: number;
  leyendaPieTicket: string;
  alertaDocumentoSoporte: string;
  pinMenuHash?: string;
  bloqueoModo?: BloqueoModo;
  protegerPedidos?: boolean;
  inactividadMinutos?: number;
  ultimoRespaldoJsonEn?: string;
  // v1.2 Bloque B + v2.0 opcionales (retrocompatibles)
  formatoReciboDefecto?: FormatoRecibo;
  topeDescuentoPct?: number; // Por defecto 5 (%)
  topeDescuentoCop?: number; // Por defecto 1000 ($ COP)
  redondeoCop?: RedondeoCop; // Por defecto 0 (desactivado)
  habilitarCronometro?: boolean; // Desactivado por defecto
  tarifaCronometroHora?: number; // Ej: 2000 COP/hora
  tarifaCronometroMinimo?: number; // Ej: 500 COP mínimo
  diasStockDormido?: 60 | 90; // Por defecto 60
  tema?: TemaVisual; // 'claro' por defecto
  tamanoTexto?: TamanoTexto; // 'normal' por defecto
  ultimoRespaldoAutoEn?: string;
  ultimoRespaldoAutoRuta?: string;
}

export interface UsuarioInterno {
  id: string;
  nombre: string;
  rol: RolOperador;
  /** @deprecated Solo para migración automática de versiones anteriores hacia pinHash */
  pin?: string;
  pinHash?: string;
  activo: boolean;
  avatar?: string;
  hasCustomAvatar?: boolean;
}

export interface Proveedor {
  id: string;
  nombre: string;
  nitDocumento: string;
  telefono: string;
  direccion: string;
  notas: string;
}

export interface ClienteInterno {
  id: string;
  nombre: string;
  documento: string;
  telefono: string;
  correo?: string;
  direccion: string;
  saldoFiado: number;
  limiteFiado: number;
  notasPedidos: string;
}

export interface ProductoInterno {
  id: string;
  codigoBarras: string;
  sku: string;
  nombre: string;
  categoria: CategoriaProducto;
  proveedorId: string;
  unidadCompra: string; // Ej: Caja, Paquete, Resma
  unidadVenta: string; // Ej: Unidad, Hoja, Pliego
  factorConversion: number; // Unidades de venta por cada empaque de compra (ej: 12)
  costoUnitarioConIva: number; // Siempre con IVA incluido (mayor costo)
  precioVentaFinal: number; // Precio final único al público (sin IVA discriminado)
  stockActual: number; // Siempre expresado en unidadVenta
  stockMinimo: number;
  esServicio?: boolean; // Si true, nunca descuenta stock ni se marca agotado
  precioVariable?: boolean; // Si true, muestra botones rápidos de precio en carrito
  imagen?: string;
  imagenId?: string;
  activo: boolean;
  updatedAt: string;
  // Opcionales v2.0
  cantidadMinMayorista?: number;
  precioMayorista?: number;
  esCombo?: boolean;
  componentesCombo?: ComboComponente[];
  favorito?: boolean;
  fechaVencimiento?: string; // YYYY-MM-DD
  ubicacion?: string; // Ej: Pasillo 2 · Estante A, Vitrina 1, Bodega
  zona?: string; // Alias retrocompatible
  estante?: string; // Alias retrocompatible
}

export interface CarritoItem {
  productId: string;
  sku: string;
  nombre: string;
  unidadVenta: string;
  cantidad: number;
  valorUnitario: number; // Precio final único (editable en carrito)
  stockDisponible: number;
  esServicio?: boolean;
  precioVariable?: boolean;
  esItemLibre?: boolean;
  precioBaseUnitario?: number;
  esMayoristaAplicado?: boolean;
  precioManual?: boolean;
  esCombo?: boolean;
  componentesCombo?: ComboComponente[];
  costoUnitarioSnapshot?: number;
}

export interface VentaDetalle {
  productId: string;
  descripcion: string;
  cantidad: number;
  valorUnitario: number;
  subtotal: number; // cantidad * valorUnitario (sin IVA)
  esItemLibre?: boolean;
  cantidadDevuelta?: number;
  costoUnitarioSnapshot?: number;
  esCombo?: boolean;
  componentesCombo?: ComboComponente[];
}

export interface DevolucionParcial {
  id: string;
  fecha: string; // ISO
  motivo: string;
  atendidoPor: string;
  items: Array<{
    productId: string;
    descripcion: string;
    cantidad: number;
    valorUnitario: number;
    subtotal: number;
  }>;
  totalDevuelto: number;
  medioReembolso: 'Efectivo' | 'Descuento fiado';
}

export interface VentaInterna {
  id: string;
  numeroTicket: number; // Ej: 126 -> Ticket #000126
  fecha: string; // ISO
  clienteId?: string;
  clienteNombre: string;
  clienteDocumento?: string;
  metodoPago: MetodoPagoInterno;
  billeteraTransferencia?: BilleteraTransferencia;
  referenciaTransferencia?: string;
  transferenciaVerificada?: boolean;
  montoEfectivo?: number; // Para metodoPago === 'Mixto'
  montoTransferencia?: number; // Para metodoPago === 'Mixto'
  items: VentaDetalle[];
  subtotalBruto?: number;
  descuentoTipo?: 'cop' | 'pct';
  descuentoValor?: number;
  descuentoCop?: number;
  descuentoMotivo?: string;
  redondeoCop?: number;
  totalPagar: number; // Sin IVA discriminado
  montoRecibido: number;
  vueltas: number;
  atendidoPor: string;
  observaciones?: string;
  estado: 'Registrada' | 'Anulada';
  motivoAnulacion?: string;
  anuladaEn?: string;
  devoluciones?: DevolucionParcial[];
  encargoId?: string;
}

export interface CompraProveedor {
  id: string;
  fecha: string;
  proveedorId: string;
  proveedorNombre: string;
  referencia: string;
  productoId: string;
  productoNombre: string;
  unidadCompra: string;
  cantidadEmpaques: number;
  factorConversion: number;
  unidadesIngresadas: number; // cantidadEmpaques * factorConversion
  costoTotalConIva: number; // Siempre con IVA incluido
  costoUnitarioReal: number; // costoTotalConIva / unidadesIngresadas
  observaciones?: string;
  origenPago?: OrigenPagoCompra;
}

export interface AbonoFiado {
  id: string;
  clienteId: string;
  clienteNombre: string;
  fecha: string;
  monto: number;
  metodoPago: 'Efectivo' | 'Transferencia';
  nota: string;
  origenTipo?: 'fiado' | 'encargo';
  encargoId?: string;
  saldoAnterior?: number;
  saldoNuevo?: number;
}

export interface GastoMenor {
  id: string;
  fecha: string;
  concepto: string;
  categoria: string;
  monto: number;
  referencia?: string;
}

export interface RetiroEfectivo {
  id: string;
  fecha: string;
  concepto: string;
  destino: string; // Ej: Consignación banco, Entrega propietaria, Caja fuerte
  monto: number;
  registradoPor: string;
}

export interface IngresoBase {
  id: string;
  fecha: string;
  concepto: string;
  monto: number;
  registradoPor: string;
}

export interface RelevoTurno {
  id: string;
  fecha: string; // ISO
  turnoSaliente: string;
  turnoEntrante: string;
  efectivoContado: number;
  efectivoEsperado: number;
  diferencia: number;
  observaciones: string;
}

export interface CierreCaja {
  id: string;
  fecha: string; // YYYY-MM-DD
  baseInicial: number;
  totalEfectivo: number;
  totalTransferencia: number;
  totalFiado: number;
  totalAbonosEfectivo: number;
  totalIngresosBase?: number;
  totalGastosMenores: number;
  totalRetiros?: number;
  totalDevolucionesEfectivo?: number;
  totalComprasEfectivoCaja?: number;
  efectivoEsperado: number;
  efectivoContado: number;
  diferencia: number;
  observaciones: string;
  cerradoPor: string;
  cerradoEn: string;
}

export interface CotizacionItem {
  productId: string;
  sku: string;
  nombre: string;
  unidadVenta: string;
  cantidad: number;
  valorUnitario: number;
  esServicio?: boolean;
  esCombo?: boolean;
  componentesCombo?: ComboComponente[];
}

export interface Cotizacion {
  id: string;
  numero: number;
  fecha: string;
  clienteId?: string;
  clienteNombre: string;
  clienteTelefono?: string;
  items: CotizacionItem[];
  total: number;
  notas?: string;
  creadoPor: string;
}

export interface EncargoCliente {
  id: string;
  numero: number;
  fecha: string;
  clienteId?: string;
  clienteNombre: string;
  clienteTelefono?: string;
  items: CotizacionItem[];
  total: number;
  abonoInicial: number;
  abonosExtra?: Array<{
    id: string;
    fecha: string;
    monto: number;
    metodoPago: 'Efectivo' | 'Transferencia';
    abonoId?: string;
  }>;
  saldoPendiente: number;
  estado: EstadoEncargo;
  notas?: string;
  creadoPor: string;
  entregadoEn?: string;
  ventaTicketId?: string;
}

export interface MermaInventario {
  id: string;
  fecha: string;
  productoId: string;
  productoNombre: string;
  cantidad: number;
  motivo: 'Daño' | 'Vencimiento' | 'Consumo interno' | 'Pérdida' | 'Ajuste conteo';
  nota?: string;
  costoEstimado: number;
  registradoPor: string;
}

export type AuditCategoria =
  | 'Venta'
  | 'Pago'
  | 'Devolución'
  | 'Caja'
  | 'Inventario'
  | 'Fiado'
  | 'Respaldo'
  | 'Seguridad'
  | 'Sistema';

export interface AuditEvent {
  id: string;
  fecha: string; // ISO
  categoria: AuditCategoria;
  accion: string;
  detalle: string;
  usuario: string;
}

export interface CarritoPausado {
  id: string;
  etiqueta: string;
  fecha: string;
  clienteId?: string;
  observaciones?: string;
  items: CarritoItem[];
}

export interface NotaMostrador {
  id: string;
  texto: string;
  hecho: boolean;
  creadoEn: string;
}

export interface SesionCronometro {
  id: string;
  puesto: string;
  inicioMs: number;
  pausadoMs?: number;
  activo: boolean;
}

export interface PedidoLlegada {
  id: string;
  proveedor: string;
  productosNotas: string;
  valorTotal?: number;
  fechaHoraLlegada: string; // YYYY-MM-DDTHH:mm (hora Colombia UTC-5)
  origenFecha: OrigenFechaPedido;
  estado: EstadoPedido;
  fotoId?: string;
  fotoPesoKb?: number;
  metodoLectura?: 'ocr' | 'ia' | 'manual';
  creadoPor: string;
  creadoEn: string;
  recibidoPor?: string;
  recibidoEn?: string;
}

export interface PosToast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

export interface InventoryUpdatedEvent {
  source?: string;
  updatedAt?: string;
  totalProductos?: number;
  capitalInmovilizado?: number;
  path?: string;
}

export interface CandyfeElectronApi {
  saveAutoBackup: (payload: {
    filename: string;
    content: string;
  }) => Promise<{ ok: boolean; path?: string; error?: string }>;
  openBackupFolder: () => Promise<{ ok: boolean; path?: string; error?: string }>;
  syncInventory?: (payload: {
    updatedAt: string;
    totalProductos: number;
    capitalInmovilizado: number;
  }) => Promise<{ ok: boolean; updatedAt?: string; path?: string; error?: string }>;
  onInventoryUpdated?: (callback: (detail: InventoryUpdatedEvent) => void) => () => void;
  onFlushBeforeClose?: (callback: () => void) => () => void;
  notifyFlushDone?: () => void;
  isElectron?: boolean;
}

declare global {
  interface Window {
    candyfeElectron?: CandyfeElectronApi;
  }
}
