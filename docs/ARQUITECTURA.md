# Arquitectura del Sistema POS Interno — MISELANEA Y PAPELERIA CANDYFE

## 1. Enfoque legal y tributario (Código 49)
- **Establecimiento:** MISELANEA Y PAPELERIA CANDYFE
- **Propietaria:** Candelaria Pérez García — **NIT:** `30088664-8`
- **Dirección:** TV 68 D SUR 44 05, Bogotá D.C., Colombia
- **Actividad económica:** `4761` (Comercio al por menor de artículos de papelería y afines)
- **Responsabilidad tributaria:** **Código 49 - No responsable de IVA**

### Reglas estrictas aplicadas en código y datos
1. **Sin DIAN:** No genera XML UBL 2.1, firma XAdES-BES, CUFE/CUDE, Clave Técnica ni códigos QR de la DIAN.
2. **Sin IVA en ventas:** Todos los precios al público son valores finales únicos; nunca se discrimina ni desglosa IVA en carrito, recibo, reportes CSV ni base de datos.
3. **Compras con IVA incluido como mayor costo:** Cuando un proveedor cobra IVA, el costo total con IVA se divide entre las unidades convertidas (`costoTotalConIva / (cantidadEmpaques * factorConversion)`).
4. **Nomenclatura interna:** Se usan términos como *Registrar venta*, *Cobrar*, *Generar recibo*, *COMPROBANTE DE VENTA* y *Ticket #000126*.
5. **Documento Soporte:** La pantalla de cobro muestra la indicación para entregar el comprobante + copia del RUT (código 49) cuando una empresa requiera generar su Documento Soporte en Adquisiciones con No Obligados a Facturar.

## 2. Arquitectura propuesta
```
[ Navegador (POS Mostrador / Celular) ]
        React 19 + TypeScript + Tailwind CSS v4
                      │
                      ▼  (HTTP JSON REST)
[ Servidor API Interno — server.ts ]
        Node.js + Express 4 (sin integración DIAN)
          • GET  /api/salud
          • POST /api/ventas (valida sin IVA, asigna Ticket #000126)
                      │
                      ▼  (Producción recomendada)
[ PostgreSQL 15+ — database/schema.sql ]
  (En esta app interactiva los datos se persisten en localStorage
   para operación inmediata sin requerir servidor de BD externo)
```

## 3. Estructura de carpetas
```
/
├── database/
│   └── schema.sql                       # Esquema SQL completo (PostgreSQL 15+)
├── docs/
│   └── ARQUITECTURA.md                  # Arquitectura y reglas tributarias
├── server.ts                            # API Express interna (sin DIAN ni CUFE)
└── src/
    ├── types/
    │   └── pos.ts                       # Entidades de negocio POS interno
    ├── data/
    │   └── candyfeSeed.ts               # Datos reales por defecto y catálogo inicial
    ├── utils/
    │   ├── formatters.ts                # Formato COP sin decimales y fechas DD/MM/AAAA
    │   ├── posLogic.ts                  # Reglas puras: totales, vueltas, factor conversión, cierre, CSV
    │   └── posLogic.test.ts             # Pruebas unitarias (node:test)
    └── components/pos/
        ├── PosShell.tsx                 # Navegación lateral, barra superior y menú móvil
        ├── PosCajaView.tsx              # Caja rápida, búsqueda, Efectivo/Transferencia/Fiado y alerta RUT 49
        ├── ComprobanteModal.tsx         # Plantilla imprimible "COMPROBANTE DE VENTA" (80mm / 58mm / Carta)
        ├── ComprobantesHistorialView.tsx# Listado de tickets emitidos y reimpresión
        ├── InventarioView.tsx           # Inventario + ingreso de compras con factor de conversión
        ├── CierreCajaView.tsx           # Cuadre diario, gastos menores y exportación CSV/Excel
        ├── ClientesProveedoresView.tsx  # Clientes frecuentes, abonos fiados y proveedores
        └── ConfigNegocioView.tsx        # Datos legales del negocio + visor de esquema SQL
```

## 4. Fórmula de inventario con factor de conversión
Ejemplo real (Marcador permanente):
- Compra al proveedor: `1 caja` × `12 unidades/caja` por `$ 28.560` (IVA incluido).
- `unidadesIngresadas = 1 × 12 = 12 unidades`.
- `costoUnitarioReal = 28.560 / 12 = $ 2.380`.
- Precio de venta unitario final: `$ 3.100` (margen bruto `$ 720` por unidad, `23,2%`).
