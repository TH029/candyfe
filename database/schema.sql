-- ============================================================================
-- MISELANEA Y PAPELERIA CANDYFE — Sistema POS y Gestión Interna
-- Base de datos recomendada: PostgreSQL 15+
-- Régimen tributario: Código 49 - No responsable de IVA
-- IMPORTANTE: Este esquema NO almacena campos DIAN (sin CUFE, XML, QR, ni IVA en ventas).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Configuración única del establecimiento
CREATE TABLE configuracion_negocio (
    id                      SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    nombre_comercial        VARCHAR(150) NOT NULL DEFAULT 'MISELANEA Y PAPELERIA CANDYFE',
    propietaria             VARCHAR(150) NOT NULL DEFAULT 'Candelaria Pérez García',
    nit                     VARCHAR(30)  NOT NULL DEFAULT '30088664-8',
    direccion               VARCHAR(200) NOT NULL DEFAULT 'TV 68 D SUR 44 05, Bogotá D.C.',
    ciudad                  VARCHAR(80)  NOT NULL DEFAULT 'Bogotá D.C.',
    actividad_economica     VARCHAR(10)  NOT NULL DEFAULT '4761',
    responsabilidad_codigo  VARCHAR(10)  NOT NULL DEFAULT '49',
    responsabilidad_texto   VARCHAR(120) NOT NULL DEFAULT 'Código 49 - No responsable de IVA',
    telefono                VARCHAR(30)  DEFAULT '3100000000',
    consecutivo_ticket      INTEGER      NOT NULL DEFAULT 126,
    base_inicial_defecto    NUMERIC(14, 0) NOT NULL DEFAULT 100000,
    leyenda_pie_ticket      TEXT NOT NULL DEFAULT 'Documento informativo de control interno. No constituye factura electrónica ni documento equivalente válido como soporte de costos o deducciones ante la DIAN. No discrimina IVA.',
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 2. Operadores de caja (Propietaria / Cajero o Ayudante)
CREATE TABLE usuarios (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre          VARCHAR(120) NOT NULL DEFAULT 'Candelaria Pérez García',
    rol             VARCHAR(30)  NOT NULL DEFAULT 'Propietaria' CHECK (rol IN ('Propietaria', 'Cajero/Ayudante')),
    pin_acceso      VARCHAR(255) NOT NULL, -- Hash bcrypt/argon2
    activo          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 3. Categorías de artículos
CREATE TABLE categorias (
    id              SERIAL PRIMARY KEY,
    nombre          VARCHAR(80) NOT NULL UNIQUE
);

-- 4. Proveedores
CREATE TABLE proveedores (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre          VARCHAR(150) NOT NULL,
    nit_documento   VARCHAR(30),
    telefono        VARCHAR(30),
    direccion       VARCHAR(200),
    notas           TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 5. Clientes (pedidos frecuentes y control de fiados)
CREATE TABLE clientes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre          VARCHAR(150) NOT NULL,
    documento       VARCHAR(30),
    telefono        VARCHAR(30),
    direccion       VARCHAR(200),
    saldo_fiado     NUMERIC(14, 0) NOT NULL DEFAULT 0 CHECK (saldo_fiado >= 0),
    limite_fiado    NUMERIC(14, 0) NOT NULL DEFAULT 200000,
    notas_pedidos   TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 6. Productos e inventario con factor de conversión
-- El costo_unitario_con_iva incluye SIEMPRE el IVA pagado al proveedor (mayor costo).
-- El precio_venta_final es único y NO discrimina IVA.
CREATE TABLE productos (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo_barras           VARCHAR(60) UNIQUE,
    sku                     VARCHAR(40) UNIQUE NOT NULL,
    nombre                  VARCHAR(160) NOT NULL,
    categoria_id            INTEGER REFERENCES categorias(id),
    proveedor_id            UUID REFERENCES proveedores(id),
    unidad_compra           VARCHAR(40) NOT NULL DEFAULT 'Caja',     -- Ej: Caja, Paquete, Resma
    unidad_venta            VARCHAR(40) NOT NULL DEFAULT 'Unidad',   -- Ej: Unidad, Hoja, Pliego
    factor_conversion       INTEGER     NOT NULL DEFAULT 1 CHECK (factor_conversion >= 1), -- Ej: 12 unidades por caja
    costo_unitario_con_iva  NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (costo_unitario_con_iva >= 0),
    precio_venta_final      NUMERIC(14, 0) NOT NULL CHECK (precio_venta_final >= 0),
    stock_actual            NUMERIC(14, 2) NOT NULL DEFAULT 0, -- Siempre expresado en unidad_venta
    stock_minimo            NUMERIC(14, 2) NOT NULL DEFAULT 5,
    activo                  BOOLEAN     NOT NULL DEFAULT TRUE,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_productos_busqueda ON productos (nombre, codigo_barras);
CREATE INDEX idx_productos_stock_bajo ON productos (stock_actual, stock_minimo) WHERE activo = TRUE;

-- 7. Compras a proveedores (con IVA incluido como mayor costo)
CREATE TABLE compras_proveedor (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proveedor_id        UUID NOT NULL REFERENCES proveedores(id),
    referencia_compra   VARCHAR(60),
    fecha_compra        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    total_con_iva       NUMERIC(14, 0) NOT NULL CHECK (total_con_iva >= 0),
    observaciones       TEXT,
    registrado_por      UUID REFERENCES usuarios(id)
);

CREATE TABLE compras_detalle (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    compra_id               UUID NOT NULL REFERENCES compras_proveedor(id) ON DELETE CASCADE,
    producto_id             UUID NOT NULL REFERENCES productos(id),
    cantidad_empaques       NUMERIC(12, 2) NOT NULL CHECK (cantidad_empaques > 0), -- Ej: 1 caja
    factor_conversion       INTEGER NOT NULL CHECK (factor_conversion >= 1),       -- Ej: 12 und/caja
    unidades_ingresadas     NUMERIC(14, 2) GENERATED ALWAYS AS (cantidad_empaques * factor_conversion) STORED,
    costo_total_con_iva     NUMERIC(14, 0) NOT NULL CHECK (costo_total_con_iva >= 0), -- Ej: 28560
    costo_unitario_real     NUMERIC(14, 2) GENERATED ALWAYS AS (costo_total_con_iva / (cantidad_empaques * factor_conversion)) STORED -- Ej: 2380
);

-- 8. Ventas internas (SIN IVA, SIN datos DIAN)
CREATE TABLE ventas (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    numero_ticket       INTEGER NOT NULL UNIQUE, -- Ej: 126 -> "Ticket #000126"
    fecha_venta         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cliente_id          UUID REFERENCES clientes(id),
    cliente_nombre      VARCHAR(150) NOT NULL DEFAULT 'Cliente mostrador',
    metodo_pago         VARCHAR(20) NOT NULL CHECK (metodo_pago IN ('Efectivo', 'Transferencia', 'Fiado')),
    total_pagar         NUMERIC(14, 0) NOT NULL CHECK (total_pagar >= 0),
    monto_recibido      NUMERIC(14, 0) NOT NULL DEFAULT 0,
    vueltas             NUMERIC(14, 0) NOT NULL DEFAULT 0,
    observaciones       TEXT,
    atendido_por        UUID REFERENCES usuarios(id),
    estado              VARCHAR(20) NOT NULL DEFAULT 'Registrada' CHECK (estado IN ('Registrada', 'Anulada'))
);

CREATE INDEX idx_ventas_fecha ON ventas (fecha_venta);
CREATE INDEX idx_ventas_metodo ON ventas (metodo_pago, fecha_venta);

CREATE TABLE ventas_detalle (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venta_id            UUID NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
    producto_id         UUID NOT NULL REFERENCES productos(id),
    descripcion         VARCHAR(160) NOT NULL,
    cantidad            NUMERIC(12, 2) NOT NULL CHECK (cantidad > 0),
    valor_unitario      NUMERIC(14, 0) NOT NULL CHECK (valor_unitario >= 0), -- Precio final único
    subtotal            NUMERIC(14, 0) NOT NULL CHECK (subtotal >= 0)        -- cantidad * valor_unitario (sin IVA)
);

-- 9. Abonos a saldos fiados / crédito interno
CREATE TABLE abonos_fiado (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cliente_id          UUID NOT NULL REFERENCES clientes(id),
    fecha_abono         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    monto               NUMERIC(14, 0) NOT NULL CHECK (monto > 0),
    metodo_pago         VARCHAR(20) NOT NULL CHECK (metodo_pago IN ('Efectivo', 'Transferencia')),
    nota                VARCHAR(200),
    registrado_por      UUID REFERENCES usuarios(id)
);

-- 10. Gastos menores del local (caja menor)
CREATE TABLE gastos_menores (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fecha_gasto         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    concepto            VARCHAR(160) NOT NULL,
    categoria           VARCHAR(50)  NOT NULL DEFAULT 'Operación',
    monto               NUMERIC(14, 0) NOT NULL CHECK (monto > 0),
    comprobante_ref     VARCHAR(60),
    registrado_por      UUID REFERENCES usuarios(id)
);

-- 11. Cierres de caja diario
CREATE TABLE cierres_caja (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fecha                   DATE NOT NULL UNIQUE,
    base_inicial            NUMERIC(14, 0) NOT NULL DEFAULT 0,
    total_efectivo          NUMERIC(14, 0) NOT NULL DEFAULT 0,
    total_transferencia     NUMERIC(14, 0) NOT NULL DEFAULT 0,
    total_fiado             NUMERIC(14, 0) NOT NULL DEFAULT 0,
    total_abonos_efectivo   NUMERIC(14, 0) NOT NULL DEFAULT 0,
    total_gastos_menores    NUMERIC(14, 0) NOT NULL DEFAULT 0,
    efectivo_esperado       NUMERIC(14, 0) NOT NULL DEFAULT 0, -- base + efectivo + abonos_ef - gastos
    efectivo_contado        NUMERIC(14, 0) NOT NULL DEFAULT 0,
    diferencia              NUMERIC(14, 0) NOT NULL DEFAULT 0, -- contado - esperado
    observaciones           TEXT,
    cerrado_por             UUID REFERENCES usuarios(id),
    cerrado_en              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Kardex / Movimientos de inventario (trazabilidad)
CREATE TABLE movimientos_inventario (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    producto_id         UUID NOT NULL REFERENCES productos(id),
    tipo                VARCHAR(30) NOT NULL CHECK (tipo IN ('Compra', 'Venta', 'Ajuste positivo', 'Ajuste negativo')),
    cantidad_unidades   NUMERIC(14, 2) NOT NULL,
    costo_unitario_ref  NUMERIC(14, 2) NOT NULL DEFAULT 0,
    referencia          VARCHAR(80),
    fecha               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
