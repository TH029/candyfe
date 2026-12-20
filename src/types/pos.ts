export type PosNavSection =
  | 'caja'
  | 'comprobantes'
  | 'inventario'
  | 'cierre'
  | 'clientes'
  | 'operadores'
  | 'configuracion';

export type RolOperador = 'Propietaria' | 'Cajero/Ayudante';

export type MetodoPagoInterno = 'Efectivo' | 'Transferencia' | 'Fiado';

export type CategoriaProducto =
  | 'Cuadernos y Libros'
  | 'Escritura y Marcadores'
  | 'Papel y Resmas'
  | 'Arte y Escolar'
  | 'Oficina y Archivo'
  | 'Miscelánea'
  | 'Impresión y Copias';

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
}

export interface UsuarioInterno {
  id: string;
  nombre: string;
  rol: RolOperador;
  pin: string;
  activo: boolean;
  avatar?: string;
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
  imagen?: string;
  activo: boolean;
  updatedAt: string;
}

export interface CarritoItem {
  productId: string;
  sku: string;
  nombre: string;
  unidadVenta: string;
  cantidad: number;
  valorUnitario: number; // Precio final único
  stockDisponible: number;
}

export interface VentaDetalle {
  productId: string;
  descripcion: string;
  cantidad: number;
  valorUnitario: number;
  subtotal: number; // cantidad * valorUnitario (sin IVA)
}

export interface VentaInterna {
  id: string;
  numeroTicket: number; // Ej: 126 -> Ticket #000126
  fecha: string; // ISO
  clienteId?: string;
  clienteNombre: string;
  clienteDocumento?: string;
  metodoPago: MetodoPagoInterno;
  items: VentaDetalle[];
  totalPagar: number; // Sin IVA discriminado
  montoRecibido: number;
  vueltas: number;
  atendidoPor: string;
  observaciones?: string;
  estado: 'Registrada' | 'Anulada';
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
}

export interface AbonoFiado {
  id: string;
  clienteId: string;
  clienteNombre: string;
  fecha: string;
  monto: number;
  metodoPago: 'Efectivo' | 'Transferencia';
  nota: string;
}

export interface GastoMenor {
  id: string;
  fecha: string;
  concepto: string;
  categoria: string;
  monto: number;
  referencia?: string;
}

export interface CierreCaja {
  id: string;
  fecha: string; // YYYY-MM-DD
  baseInicial: number;
  totalEfectivo: number;
  totalTransferencia: number;
  totalFiado: number;
  totalAbonosEfectivo: number;
  totalGastosMenores: number;
  efectivoEsperado: number;
  efectivoContado: number;
  diferencia: number;
  observaciones: string;
  cerradoPor: string;
  cerradoEn: string;
}

export interface PosToast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
}
