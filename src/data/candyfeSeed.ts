import {
  AbonoFiado,
  CategoriaProducto,
  CierreCaja,
  ClienteInterno,
  CompraProveedor,
  ConfiguracionNegocio,
  GastoMenor,
  ProductoInterno,
  Proveedor,
  UsuarioInterno,
  VentaInterna,
} from '../types/pos';

import imgCuadernoUniversitario from '../assets/images/prod_cuaderno_universitario_1796271802977.jpg';
import imgEscrituraSet from '../assets/images/prod_escritura_set_1796271803635.jpg';
import imgPapelOficina from '../assets/images/prod_papel_oficina_1796271803781.jpg';
import avatarLauraAdmin from '../assets/images/avatar_laura_admin_1796271801524.jpg';

export const APP_VERSION = '2.0.0';

export const BILLETERAS_TRANSFERENCIA = [
  'Nequi',
  'Daviplata',
  'Bancolombia',
  'Otro',
] as const;

export const DENOMINACIONES_BILLETES_COP = [100000, 50000, 20000, 10000, 5000, 2000, 1000] as const;
export const DENOMINACIONES_MONEDAS_COP = [1000, 500, 200, 100, 50] as const;

export const IMG_CUADERNOS = imgCuadernoUniversitario;
export const IMG_ESCRITURA = imgEscrituraSet;
export const IMG_PAPEL_OFICINA = imgPapelOficina;

export const CATEGORIAS_PRODUCTO: CategoriaProducto[] = [
  'Escritura y Marcadores',
  'Cuadernos y Libros',
  'Papel y Resmas',
  'Arte y Escolar',
  'Oficina y Archivo',
  'Miscelánea',
  'Impresión y Copias',
];

export const LEYENDA_PIE_TICKET_ANTERIOR =
  'Documento informativo de control interno. No constituye factura electrónica ni documento equivalente válido como soporte de costos o deducciones ante la DIAN. No discrimina IVA.';

export const LEYENDA_PIE_TICKET_OBLIGATORIA =
  'Documento informativo de control interno. No constituye factura electrónica ni documento equivalente. Por sí solo no es soporte de costos o deducciones ante la DIAN. No discrimina IVA.';

export const ALERTA_DOCUMENTO_SOPORTE =
  '¿El cliente es empresa y pide factura? Entregue este comprobante + copia del RUT (código 49) para que ellos generen el Documento Soporte.';

export const DEFAULT_CONFIG_NEGOCIO: ConfiguracionNegocio = {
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
  leyendaPieTicket: LEYENDA_PIE_TICKET_OBLIGATORIA,
  alertaDocumentoSoporte: ALERTA_DOCUMENTO_SOPORTE,
  pinMenuHash: '',
  bloqueoModo: 'sesion',
  protegerPedidos: false,
  inactividadMinutos: 10,
};

export const USUARIOS_INTERNOS: UsuarioInterno[] = [
  {
    id: 'usr-candelaria',
    nombre: 'Candelaria Pérez García',
    rol: 'Propietaria',
    pinHash: '',
    activo: true,
    avatar: avatarLauraAdmin,
  },
];

export const SEED_PROVEEDORES: Proveedor[] = [
  {
    id: 'prov-1',
    nombre: 'Distribuidora La Escolar Bogotá',
    nitDocumento: '830.114.220-4',
    telefono: '312 458 9021',
    direccion: 'San Victorino, Cra 10 #12-45, Bogotá',
    notas: 'Entrega martes y viernes. Precios incluyen IVA en remisión.',
  },
  {
    id: 'prov-2',
    nombre: 'Papelera Central del Sur',
    nitDocumento: '900.448.109-2',
    telefono: '315 882 3400',
    direccion: 'Av. Primero de Mayo #68-12, Bogotá',
    notas: 'Resmas carta, oficio, cartulinas y papel periódico.',
  },
  {
    id: 'prov-3',
    nombre: 'Surtidora Miscelánea Kennedy',
    nitDocumento: '79.642.810-3',
    telefono: '320 601 7742',
    direccion: 'Calle 38 Sur #72-18, Bogotá',
    notas: 'Pilas, cintas, accesorios y regalos escolares.',
  },
];

export const SEED_CLIENTES: ClienteInterno[] = [
  {
    id: 'cli-1',
    nombre: 'Marta Lucía Herrera',
    documento: '52.418.930',
    telefono: '311 234 8910',
    direccion: 'Barrio Timiza, TV 70 Sur',
    saldoFiado: 18500,
    limiteFiado: 100000,
    notasPedidos: 'Pide cuadernos argollados y fotocopias para sus hijos cada inicio de mes.',
  },
  {
    id: 'cli-2',
    nombre: 'Jardín Infantil Pequeños Pasos',
    documento: '901.102.450-1',
    telefono: '314 778 2219',
    direccion: 'TV 68 C Sur #45-20, Bogotá',
    saldoFiado: 42000,
    limiteFiado: 300000,
    notasPedidos: 'Compra cartulinas, temperas y marcadores. Solicita comprobante + RUT código 49.',
  },
  {
    id: 'cli-3',
    nombre: 'Jorge Iván Quintero',
    documento: '80.195.442',
    telefono: '300 912 6534',
    direccion: 'TV 68 D Sur #43-18',
    saldoFiado: 0,
    limiteFiado: 80000,
    notasPedidos: 'Cliente frecuente de resmas e impresiones a color.',
  },
];

const nowIso = new Date().toISOString();

export const SEED_PRODUCTOS: ProductoInterno[] = [
  {
    id: 'prod-marcador',
    codigoBarras: '770123400001',
    sku: 'MAR-PERM-01',
    nombre: 'Marcador permanente negro punta redonda',
    categoria: 'Escritura y Marcadores',
    proveedorId: 'prov-1',
    unidadCompra: 'Caja',
    unidadVenta: 'Unidad',
    factorConversion: 12,
    costoUnitarioConIva: 2380, // Caja de 12 x $28.560 IVA incluido -> $2.380/und
    precioVentaFinal: 3100,
    stockActual: 24,
    stockMinimo: 6,
    imagen: IMG_ESCRITURA,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-esfero-azul',
    codigoBarras: '770123400002',
    sku: 'ESF-AZU-02',
    nombre: 'Esfero tinta seca azul 1.0 mm',
    categoria: 'Escritura y Marcadores',
    proveedorId: 'prov-1',
    unidadCompra: 'Caja',
    unidadVenta: 'Unidad',
    factorConversion: 12,
    costoUnitarioConIva: 750,
    precioVentaFinal: 1200,
    stockActual: 8,
    stockMinimo: 10,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-cuaderno-100',
    codigoBarras: '770123400003',
    sku: 'CUA-COS-100',
    nombre: 'Cuaderno cosido cuadriculado 100 hojas',
    categoria: 'Cuadernos y Libros',
    proveedorId: 'prov-1',
    unidadCompra: 'Paquete',
    unidadVenta: 'Unidad',
    factorConversion: 10,
    costoUnitarioConIva: 4200,
    precioVentaFinal: 5800,
    stockActual: 32,
    stockMinimo: 8,
    imagen: IMG_CUADERNOS,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-cuaderno-arg',
    codigoBarras: '770123400004',
    sku: 'CUA-ARG-100',
    nombre: 'Cuaderno argollado grande rayado 100 hojas',
    categoria: 'Cuadernos y Libros',
    proveedorId: 'prov-1',
    unidadCompra: 'Paquete',
    unidadVenta: 'Unidad',
    factorConversion: 6,
    costoUnitarioConIva: 6400,
    precioVentaFinal: 8500,
    stockActual: 14,
    stockMinimo: 5,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-hoja-carta',
    codigoBarras: '770123400005',
    sku: 'PAP-CAR-UND',
    nombre: 'Hoja papel bond carta 75 g (suelta)',
    categoria: 'Papel y Resmas',
    proveedorId: 'prov-2',
    unidadCompra: 'Resma',
    unidadVenta: 'Hoja',
    factorConversion: 500,
    costoUnitarioConIva: 42,
    precioVentaFinal: 150,
    stockActual: 450,
    stockMinimo: 100,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-resma-carta',
    codigoBarras: '770123400006',
    sku: 'RES-CAR-500',
    nombre: 'Resma papel carta blanca 500 hojas',
    categoria: 'Papel y Resmas',
    proveedorId: 'prov-2',
    unidadCompra: 'Caja',
    unidadVenta: 'Resma',
    factorConversion: 5,
    costoUnitarioConIva: 18500,
    precioVentaFinal: 23000,
    stockActual: 4,
    stockMinimo: 5,
    imagen: IMG_PAPEL_OFICINA,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-cartulina',
    codigoBarras: '770123400007',
    sku: 'CAR-PLI-01',
    nombre: 'Cartulina plana colores surtidos (pliego)',
    categoria: 'Arte y Escolar',
    proveedorId: 'prov-2',
    unidadCompra: 'Paquete',
    unidadVenta: 'Pliego',
    factorConversion: 25,
    costoUnitarioConIva: 680,
    precioVentaFinal: 1200,
    stockActual: 40,
    stockMinimo: 15,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-lapiz-hb',
    codigoBarras: '770123400008',
    sku: 'LAP-HB-02',
    nombre: 'Lápiz grafito HB #2 escolar',
    categoria: 'Escritura y Marcadores',
    proveedorId: 'prov-1',
    unidadCompra: 'Caja',
    unidadVenta: 'Unidad',
    factorConversion: 12,
    costoUnitarioConIva: 650,
    precioVentaFinal: 1000,
    stockActual: 36,
    stockMinimo: 12,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-carpeta-cel',
    codigoBarras: '770123400009',
    sku: 'OFI-CAR-CEL',
    nombre: 'Carpeta legajadora cartón oficio',
    categoria: 'Oficina y Archivo',
    proveedorId: 'prov-2',
    unidadCompra: 'Paquete',
    unidadVenta: 'Unidad',
    factorConversion: 20,
    costoUnitarioConIva: 900,
    precioVentaFinal: 1500,
    stockActual: 18,
    stockMinimo: 8,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-borrador',
    codigoBarras: '770123400010',
    sku: 'ESC-BOR-NAT',
    nombre: 'Borrador de nata blanco escolar',
    categoria: 'Arte y Escolar',
    proveedorId: 'prov-1',
    unidadCompra: 'Caja',
    unidadVenta: 'Unidad',
    factorConversion: 20,
    costoUnitarioConIva: 420,
    precioVentaFinal: 800,
    stockActual: 3,
    stockMinimo: 8,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-pila-aa',
    codigoBarras: '770123400011',
    sku: 'MIS-PIL-AA',
    nombre: 'Pila alcalina AA (unidad)',
    categoria: 'Miscelánea',
    proveedorId: 'prov-3',
    unidadCompra: 'Blíster',
    unidadVenta: 'Unidad',
    factorConversion: 4,
    costoUnitarioConIva: 1950,
    precioVentaFinal: 2800,
    stockActual: 16,
    stockMinimo: 6,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-cinta',
    codigoBarras: '770123400012',
    sku: 'MIS-CIN-TR',
    nombre: 'Cinta transparente pequeña 12 mm',
    categoria: 'Miscelánea',
    proveedorId: 'prov-3',
    unidadCompra: 'Paquete',
    unidadVenta: 'Unidad',
    factorConversion: 12,
    costoUnitarioConIva: 890,
    precioVentaFinal: 1500,
    stockActual: 15,
    stockMinimo: 5,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-fotocopia',
    codigoBarras: '770123400013',
    sku: 'IMP-FOT-BN',
    nombre: 'Fotocopia / Impresión blanco y negro carta',
    categoria: 'Impresión y Copias',
    proveedorId: 'prov-2',
    unidadCompra: 'Resma',
    unidadVenta: 'Copia',
    factorConversion: 500,
    costoUnitarioConIva: 85,
    precioVentaFinal: 300,
    stockActual: 999,
    stockMinimo: 50,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-color-caja',
    codigoBarras: '770123400014',
    sku: 'ART-COL-12',
    nombre: 'Caja de colores x12 largos escolares',
    categoria: 'Arte y Escolar',
    proveedorId: 'prov-1',
    unidadCompra: 'Display',
    unidadVenta: 'Caja',
    factorConversion: 6,
    costoUnitarioConIva: 6800,
    precioVentaFinal: 9500,
    stockActual: 9,
    stockMinimo: 4,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'srv-imp-bn-c',
    codigoBarras: '',
    sku: 'IMP-BN-C',
    nombre: 'Impresión B/N Carta',
    categoria: 'Impresión y Copias',
    proveedorId: 'prov-2',
    unidadCompra: 'Servicio',
    unidadVenta: 'Impresión',
    factorConversion: 1,
    costoUnitarioConIva: 0,
    precioVentaFinal: 500,
    stockActual: 0,
    stockMinimo: 0,
    esServicio: true,
    precioVariable: false,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'srv-imp-bn-o',
    codigoBarras: '',
    sku: 'IMP-BN-O',
    nombre: 'Impresión B/N Oficio',
    categoria: 'Impresión y Copias',
    proveedorId: 'prov-2',
    unidadCompra: 'Servicio',
    unidadVenta: 'Impresión',
    factorConversion: 1,
    costoUnitarioConIva: 0,
    precioVentaFinal: 600,
    stockActual: 0,
    stockMinimo: 0,
    esServicio: true,
    precioVariable: false,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'srv-imp-color',
    codigoBarras: '',
    sku: 'IMP-COLOR',
    nombre: 'Impresión Color',
    categoria: 'Impresión y Copias',
    proveedorId: 'prov-2',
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
    updatedAt: nowIso,
  },
  {
    id: 'srv-imp-tab',
    codigoBarras: '',
    sku: 'IMP-TAB',
    nombre: 'Impresión Tabloide',
    categoria: 'Impresión y Copias',
    proveedorId: 'prov-2',
    unidadCompra: 'Servicio',
    unidadVenta: 'Impresión',
    factorConversion: 1,
    costoUnitarioConIva: 0,
    precioVentaFinal: 5000,
    stockActual: 0,
    stockMinimo: 0,
    esServicio: true,
    precioVariable: false,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-sobre-manila-c',
    codigoBarras: '',
    sku: 'SOB-MAN-C',
    nombre: 'Sobre Manila Tamaño Carta',
    categoria: 'Oficina y Archivo',
    proveedorId: 'prov-2',
    unidadCompra: 'Paquete',
    unidadVenta: 'Unidad',
    factorConversion: 50,
    costoUnitarioConIva: 0,
    precioVentaFinal: 500,
    stockActual: 0,
    stockMinimo: 10,
    esServicio: false,
    precioVariable: false,
    activo: true,
    updatedAt: nowIso,
  },
  {
    id: 'prod-sobre-manila-o',
    codigoBarras: '',
    sku: 'SOB-MAN-O',
    nombre: 'Sobre Manila Tamaño Oficio',
    categoria: 'Oficina y Archivo',
    proveedorId: 'prov-2',
    unidadCompra: 'Paquete',
    unidadVenta: 'Unidad',
    factorConversion: 50,
    costoUnitarioConIva: 0,
    precioVentaFinal: 600,
    stockActual: 0,
    stockMinimo: 10,
    esServicio: false,
    precioVariable: false,
    activo: true,
    updatedAt: nowIso,
  },
];

export const SERVICIOS_BASE_SKUS = ['IMP-BN-C', 'IMP-BN-O', 'IMP-COLOR', 'IMP-TAB'] as const;
export const SOBRES_BASE_SKUS = ['SOB-MAN-C', 'SOB-MAN-O'] as const;
export const CATALOGO_BASE_SKUS = [...SERVICIOS_BASE_SKUS, ...SOBRES_BASE_SKUS] as const;

const normalizeSkuKey = (sku?: string) => (sku || '').replace(/\s+/g, '').toUpperCase();

/**
 * Asegura que los 4 servicios base existan en el catálogo sin duplicarlos si ya fueron creados.
 */
export function ensureBaseServices(lista: ProductoInterno[]): ProductoInterno[] {
  const existingSkus = new Set(lista.map((p) => normalizeSkuKey(p.sku)));
  const missing = SEED_PRODUCTOS.filter(
    (p) =>
      p.esServicio &&
      (SERVICIOS_BASE_SKUS as readonly string[]).includes(normalizeSkuKey(p.sku)) &&
      !existingSkus.has(normalizeSkuKey(p.sku))
  );
  if (missing.length === 0) return lista;
  return [...lista, ...missing];
}

/**
 * Asegura de forma no destructiva que los 4 servicios base y los 2 sobres manila existan
 * en el catálogo sin duplicar ni sobrescribir precios/stock existentes.
 */
export function ensureBaseCatalogItems(lista: ProductoInterno[]): ProductoInterno[] {
  const existingSkus = new Set(lista.map((p) => normalizeSkuKey(p.sku)));
  const missing = SEED_PRODUCTOS.filter((p) => {
    const skuKey = normalizeSkuKey(p.sku);
    return (
      (CATALOGO_BASE_SKUS as readonly string[]).includes(skuKey) &&
      !existingSkus.has(skuKey)
    );
  });
  if (missing.length === 0) return lista;
  return [...lista, ...missing];
}

const todayIsoAt = (hour: number, minute: number) => {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

export const SEED_VENTAS: VentaInterna[] = [
  {
    id: 'vta-124',
    numeroTicket: 124,
    fecha: todayIsoAt(9, 15),
    clienteNombre: 'Cliente mostrador',
    metodoPago: 'Efectivo',
    items: [
      {
        productId: 'prod-cuaderno-100',
        descripcion: 'Cuaderno cosido cuadriculado 100 hojas',
        cantidad: 2,
        valorUnitario: 5800,
        subtotal: 11600,
      },
      {
        productId: 'prod-marcador',
        descripcion: 'Marcador permanente negro punta redonda',
        cantidad: 1,
        valorUnitario: 3100,
        subtotal: 3100,
      },
    ],
    totalPagar: 14700,
    montoRecibido: 20000,
    vueltas: 5300,
    atendidoPor: 'Candelaria Pérez García',
    estado: 'Registrada',
  },
  {
    id: 'vta-125',
    numeroTicket: 125,
    fecha: todayIsoAt(10, 42),
    clienteId: 'cli-2',
    clienteNombre: 'Jardín Infantil Pequeños Pasos',
    clienteDocumento: '901.102.450-1',
    metodoPago: 'Transferencia',
    items: [
      {
        productId: 'prod-resma-carta',
        descripcion: 'Resma papel carta blanca 500 hojas',
        cantidad: 1,
        valorUnitario: 23000,
        subtotal: 23000,
      },
      {
        productId: 'prod-cartulina',
        descripcion: 'Cartulina plana colores surtidos (pliego)',
        cantidad: 5,
        valorUnitario: 1200,
        subtotal: 6000,
      },
    ],
    totalPagar: 29000,
    montoRecibido: 29000,
    vueltas: 0,
    atendidoPor: 'Candelaria Pérez García',
    observaciones: 'Se entregó copia del RUT código 49 para Documento Soporte.',
    estado: 'Registrada',
  },
];

export const SEED_COMPRAS: CompraProveedor[] = [
  {
    id: 'cmp-1',
    fecha: todayIsoAt(8, 10),
    proveedorId: 'prov-1',
    proveedorNombre: 'Distribuidora La Escolar Bogotá',
    referencia: 'REM-4481',
    productoId: 'prod-marcador',
    productoNombre: 'Marcador permanente negro punta redonda',
    unidadCompra: 'Caja',
    cantidadEmpaques: 1,
    factorConversion: 12,
    unidadesIngresadas: 12,
    costoTotalConIva: 28560,
    costoUnitarioReal: 2380,
    observaciones: 'Compra con IVA incluido tomado como mayor costo del producto.',
  },
];

export const SEED_GASTOS: GastoMenor[] = [];

export const SEED_ABONOS: AbonoFiado[] = [];

export const SEED_CIERRES: CierreCaja[] = [];
