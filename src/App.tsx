import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X, XCircle } from 'lucide-react';
import {
  AbonoFiado,
  CarritoItem,
  CierreCaja,
  ClienteInterno,
  CompraProveedor,
  ConfiguracionNegocio,
  GastoMenor,
  PosNavSection,
  PosToast,
  ProductoInterno,
  Proveedor,
  UsuarioInterno,
  VentaInterna,
} from './types/pos';
import {
  DEFAULT_CONFIG_NEGOCIO,
  SEED_ABONOS,
  SEED_CIERRES,
  SEED_CLIENTES,
  SEED_COMPRAS,
  SEED_GASTOS,
  SEED_PRODUCTOS,
  SEED_PROVEEDORES,
  SEED_VENTAS,
  USUARIOS_INTERNOS,
} from './data/candyfeSeed';
import {
  buildAccountingCsv,
  buildJsonBackup,
  formatTicketNumber,
  isStockLow,
} from './utils/posLogic';
import { PosShell } from './components/pos/PosShell';
import { PosCajaView } from './components/pos/PosCajaView';
import { ComprobanteModal } from './components/pos/ComprobanteModal';
import { ComprobantesHistorialView } from './components/pos/ComprobantesHistorialView';
import { InventarioView } from './components/pos/InventarioView';
import { CierreCajaView } from './components/pos/CierreCajaView';
import { ClientesProveedoresView } from './components/pos/ClientesProveedoresView';
import { ConfigNegocioView } from './components/pos/ConfigNegocioView';
import { OperadoresView } from './components/pos/OperadoresView';
import { LoginPinScreen } from './components/pos/LoginPinScreen';

const KEYS = {
  config: 'candyfe_interno_v2_config',
  productos: 'candyfe_interno_v2_productos',
  proveedores: 'candyfe_interno_v2_proveedores',
  clientes: 'candyfe_interno_v2_clientes',
  ventas: 'candyfe_interno_v2_ventas',
  compras: 'candyfe_interno_v2_compras',
  gastos: 'candyfe_interno_v2_gastos',
  abonos: 'candyfe_interno_v2_abonos',
  cierres: 'candyfe_interno_v2_cierres',
  carrito: 'candyfe_interno_v2_carrito',
  operadores: 'candyfe_interno_v2_operadores',
  sessionUser: 'candyfe_interno_v2_session_user',
} as const;

function loadState<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function loadOperadores(): UsuarioInterno[] {
  const stored = loadState<UsuarioInterno[] | null>(KEYS.operadores, null);
  if (!Array.isArray(stored) || stored.length === 0) return USUARIOS_INTERNOS;
  return stored.map((op) => ({
    ...op,
    pin: typeof op.pin === 'string' && /^\d{4}$/.test(op.pin) ? op.pin : '1234',
    activo: typeof op.activo === 'boolean' ? op.activo : true,
    rol: op.rol === 'Propietaria' ? 'Propietaria' : 'Cajero/Ayudante',
  }));
}

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeNav, setActiveNav] = useState<PosNavSection>('caja');

  const [config, setConfig] = useState<ConfiguracionNegocio>(() =>
    loadState(KEYS.config, DEFAULT_CONFIG_NEGOCIO)
  );
  const [productos, setProductos] = useState<ProductoInterno[]>(() =>
    loadState(KEYS.productos, SEED_PRODUCTOS)
  );
  const [proveedores, setProveedores] = useState<Proveedor[]>(() =>
    loadState(KEYS.proveedores, SEED_PROVEEDORES)
  );
  const [clientes, setClientes] = useState<ClienteInterno[]>(() =>
    loadState(KEYS.clientes, SEED_CLIENTES)
  );
  const [ventas, setVentas] = useState<VentaInterna[]>(() =>
    loadState(KEYS.ventas, SEED_VENTAS)
  );
  const [compras, setCompras] = useState<CompraProveedor[]>(() =>
    loadState(KEYS.compras, SEED_COMPRAS)
  );
  const [gastos, setGastos] = useState<GastoMenor[]>(() =>
    loadState(KEYS.gastos, SEED_GASTOS)
  );
  const [abonos, setAbonos] = useState<AbonoFiado[]>(() =>
    loadState(KEYS.abonos, SEED_ABONOS)
  );
  const [cierres, setCierres] = useState<CierreCaja[]>(() =>
    loadState(KEYS.cierres, SEED_CIERRES)
  );
  const [carrito, setCarrito] = useState<CarritoItem[]>(() =>
    loadState(KEYS.carrito, [])
  );
  const [operadores, setOperadores] = useState<UsuarioInterno[]>(loadOperadores);
  const [sessionUserId, setSessionUserId] = useState<string | null>(() =>
    loadState<string | null>(KEYS.sessionUser, null)
  );

  const [comprobanteActivo, setComprobanteActivo] = useState<VentaInterna | null>(null);
  const [autoPrintComprobante, setAutoPrintComprobante] = useState(false);
  const [toasts, setToasts] = useState<PosToast[]>([]);

  // Persist internal state in localStorage
  useEffect(() => localStorage.setItem(KEYS.config, JSON.stringify(config)), [config]);
  useEffect(() => localStorage.setItem(KEYS.productos, JSON.stringify(productos)), [productos]);
  useEffect(() => localStorage.setItem(KEYS.proveedores, JSON.stringify(proveedores)), [proveedores]);
  useEffect(() => localStorage.setItem(KEYS.clientes, JSON.stringify(clientes)), [clientes]);
  useEffect(() => localStorage.setItem(KEYS.ventas, JSON.stringify(ventas)), [ventas]);
  useEffect(() => localStorage.setItem(KEYS.compras, JSON.stringify(compras)), [compras]);
  useEffect(() => localStorage.setItem(KEYS.gastos, JSON.stringify(gastos)), [gastos]);
  useEffect(() => localStorage.setItem(KEYS.abonos, JSON.stringify(abonos)), [abonos]);
  useEffect(() => localStorage.setItem(KEYS.cierres, JSON.stringify(cierres)), [cierres]);
  useEffect(() => localStorage.setItem(KEYS.carrito, JSON.stringify(carrito)), [carrito]);
  useEffect(() => localStorage.setItem(KEYS.operadores, JSON.stringify(operadores)), [operadores]);
  useEffect(() => {
    if (sessionUserId) {
      localStorage.setItem(KEYS.sessionUser, JSON.stringify(sessionUserId));
    } else {
      localStorage.removeItem(KEYS.sessionUser);
    }
  }, [sessionUserId]);

  const notify = useCallback((type: PosToast['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const currentUser =
    operadores.find((op) => op.id === sessionUserId && op.activo) || null;

  const lowStockCount = productos.filter(
    (p) => p.activo && isStockLow(p.stockActual, p.stockMinimo)
  ).length;

  // Registrar venta interna
  const handleRegistrarVenta = (venta: VentaInterna) => {
    setProductos((prev) =>
      prev.map((p) => {
        const line = venta.items.find((i) => i.productId === p.id);
        if (!line) return p;
        return {
          ...p,
          stockActual: Math.max(0, Number((p.stockActual - line.cantidad).toFixed(2))),
          updatedAt: new Date().toISOString(),
        };
      })
    );

    if (venta.metodoPago === 'Fiado' && venta.clienteId) {
      setClientes((prev) =>
        prev.map((c) =>
          c.id === venta.clienteId
            ? { ...c, saldoFiado: c.saldoFiado + venta.totalPagar }
            : c
        )
      );
    }

    setVentas((prev) => [venta, ...prev]);
    setConfig((prev) => ({
      ...prev,
      consecutivoTicket: Math.max(prev.consecutivoTicket + 1, venta.numeroTicket + 1),
    }));
    setAutoPrintComprobante(true);
    setComprobanteActivo(venta);
    notify('success', `Venta registrada · ${formatTicketNumber(venta.numeroTicket)}`);
  };

  const handleAnularVenta = (ventaId: string) => {
    const target = ventas.find((v) => v.id === ventaId);
    if (!target || target.estado === 'Anulada') return;

    setVentas((prev) =>
      prev.map((v) => (v.id === ventaId ? { ...v, estado: 'Anulada' } : v))
    );
    setProductos((prev) =>
      prev.map((p) => {
        const line = target.items.find((i) => i.productId === p.id);
        if (!line) return p;
        return { ...p, stockActual: p.stockActual + line.cantidad };
      })
    );
    if (target.metodoPago === 'Fiado' && target.clienteId) {
      setClientes((prev) =>
        prev.map((c) =>
          c.id === target.clienteId
            ? { ...c, saldoFiado: Math.max(0, c.saldoFiado - target.totalPagar) }
            : c
        )
      );
    }
    notify('info', `${formatTicketNumber(target.numeroTicket)} anulado y stock restaurado.`);
  };

  const handleSaveProducto = (prod: ProductoInterno) => {
    setProductos((prev) => {
      const exists = prev.some((p) => p.id === prod.id);
      return exists ? prev.map((p) => (p.id === prod.id ? prod : p)) : [prod, ...prev];
    });
    notify('success', `Artículo "${prod.nombre}" guardado.`);
  };

  const handleRegistrarCompra = (compra: CompraProveedor, nuevoCostoPromedio: number) => {
    setCompras((prev) => [compra, ...prev]);
    setProductos((prev) =>
      prev.map((p) =>
        p.id === compra.productoId
          ? {
              ...p,
              stockActual: p.stockActual + compra.unidadesIngresadas,
              costoUnitarioConIva: nuevoCostoPromedio,
              factorConversion: compra.factorConversion,
              updatedAt: new Date().toISOString(),
            }
          : p
      )
    );
    notify(
      'success',
      `Ingreso registrado: +${compra.unidadesIngresadas} und de ${compra.productoNombre}.`
    );
  };

  const handleAddGasto = (gasto: GastoMenor) => {
    setGastos((prev) => [gasto, ...prev]);
    notify('success', 'Gasto menor registrado.');
  };

  const handleGuardarCierre = (cierre: CierreCaja) => {
    setCierres((prev) => [cierre, ...prev.filter((c) => c.fecha !== cierre.fecha)]);
    notify('success', `Cierre de caja del ${cierre.fecha} guardado.`);
  };

  const handleSaveCliente = (cli: ClienteInterno) => {
    setClientes((prev) => [cli, ...prev]);
    notify('success', `Cliente "${cli.nombre}" registrado.`);
  };

  const handleSaveProveedor = (prov: Proveedor) => {
    setProveedores((prev) => [prov, ...prev]);
    notify('success', `Proveedor "${prov.nombre}" registrado.`);
  };

  const handleRegistrarAbono = (abono: AbonoFiado) => {
    setAbonos((prev) => [abono, ...prev]);
    setClientes((prev) =>
      prev.map((c) =>
        c.id === abono.clienteId
          ? { ...c, saldoFiado: Math.max(0, c.saldoFiado - abono.monto) }
          : c
      )
    );
    notify('success', `Abono registrado para ${abono.clienteNombre}.`);
  };

  const handleSaveConfig = (next: ConfiguracionNegocio) => {
    setConfig(next);
    notify('success', 'Datos del establecimiento actualizados.');
  };

  const handleSaveOperador = (op: UsuarioInterno) => {
    setOperadores((prev) => {
      const exists = prev.some((x) => x.id === op.id);
      return exists ? prev.map((x) => (x.id === op.id ? op : x)) : [...prev, op];
    });
    notify('success', `Operador "${op.nombre}" guardado.`);
  };

  const handleToggleOperadorEstado = (id: string) => {
    const target = operadores.find((o) => o.id === id);
    if (!target) return;

    if (target.activo && target.rol === 'Propietaria') {
      const remainingOwners = operadores.filter(
        (o) => o.rol === 'Propietaria' && o.activo && o.id !== id
      ).length;
      if (remainingOwners === 0) {
        notify('error', 'No puedes desactivar la única Propietaria activa.');
        return;
      }
    }

    setOperadores((prev) =>
      prev.map((o) => (o.id === id ? { ...o, activo: !o.activo } : o))
    );
    if (target.activo && sessionUserId === id) {
      setSessionUserId(null);
    }
    notify(
      'info',
      `Operador "${target.nombre}" ${target.activo ? 'desactivado' : 'activado'}.`
    );
  };

  const handleExportCsv = () => {
    const csv = buildAccountingCsv({
      nombreNegocio: config.nombreComercial,
      nit: config.nit,
      ventas,
      gastos,
      compras,
      abonos,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(csv, `respaldo_candyfe_${stamp}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportJson = () => {
    const json = buildJsonBackup({
      negocio: {
        nombreComercial: config.nombreComercial,
        nit: config.nit,
        propietarios: config.propietaria,
      },
      ventas,
      gastos,
      compras,
      abonos,
      cierresCount: cierres.length,
      productosCount: productos.length,
      clientesCount: clientes.length,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(json, `respaldo_candyfe_${stamp}.json`, 'application/json;charset=utf-8;');
  };

  const handleResetData = (mode: 'ventas' | 'todo') => {
    setComprobanteActivo(null);
    setCarrito([]);
    if (mode === 'ventas') {
      setVentas([]);
      setGastos([]);
      setAbonos([]);
      setCierres([]);
      setConfig((prev) => ({ ...prev, consecutivoTicket: 1 }));
      notify('warning', 'Se borraron ventas, gastos, abonos y cierres. Inventario y operadores conservados.');
    } else {
      setConfig(DEFAULT_CONFIG_NEGOCIO);
      setProductos(SEED_PRODUCTOS);
      setProveedores(SEED_PROVEEDORES);
      setClientes(SEED_CLIENTES);
      setVentas(SEED_VENTAS);
      setCompras(SEED_COMPRAS);
      setGastos(SEED_GASTOS);
      setAbonos(SEED_ABONOS);
      setCierres(SEED_CIERRES);
      setOperadores(USUARIOS_INTERNOS);
      setSessionUserId(USUARIOS_INTERNOS[0].id);
      setActiveNav('caja');
      notify('warning', 'Sistema reiniciado al estado inicial de fábrica.');
    }
  };

  const renderToasts = () =>
    toasts.length > 0 && (
      <div
        className="fixed top-3 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 max-w-md w-full px-4 pointer-events-none no-print"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const cls =
            t.type === 'success'
              ? 'bg-[#0A2540] text-white border-[#12B76A]'
              : t.type === 'error'
                ? 'bg-[#FEF3F2] text-[#B42318] border-[#F04438]'
                : t.type === 'warning'
                  ? 'bg-[#FFFAEB] text-[#B54708] border-[#F79009]'
                  : 'bg-[#EAF1FF] text-[#0A2540] border-[#1E5EFF]';
          const Icon =
            t.type === 'success'
              ? CheckCircle2
              : t.type === 'error'
                ? XCircle
                : t.type === 'warning'
                  ? AlertTriangle
                  : Info;
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl border shadow-lg text-sm font-medium ${cls}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon size={16} className="shrink-0" />
                <span className="truncate">{t.message}</span>
              </span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                aria-label="Cerrar notificación"
                className="p-0.5 hover:opacity-80"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    );

  if (!currentUser) {
    return (
      <>
        <LoginPinScreen
          config={config}
          operadores={operadores}
          onLoginSuccess={(op) => {
            setSessionUserId(op.id);
            setActiveNav('caja');
            notify('success', `Sesión iniciada: ${op.nombre}`);
          }}
        />
        {renderToasts()}
      </>
    );
  }

  return (
    <>
      <div className={comprobanteActivo ? 'no-print' : undefined}>
      <PosShell
        config={config}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        onLogout={() => {
          setSessionUserId(null);
          notify('info', 'Sesión cerrada. Selecciona quién opera la caja.');
        }}
        currentUser={currentUser}
        productos={productos}
        cartCount={carrito.length}
        lowStockCount={lowStockCount}
      >
        {activeNav === 'caja' && (
          <PosCajaView
            config={config}
            productos={productos}
            clientes={clientes}
            carrito={carrito}
            setCarrito={setCarrito}
            atendidoPor={currentUser.nombre}
            onRegistrarVenta={handleRegistrarVenta}
            onSaveCliente={handleSaveCliente}
            onNotify={notify}
            onOpenInventario={() => setActiveNav('inventario')}
          />
        )}

        {activeNav === 'comprobantes' && (
          <ComprobantesHistorialView
            ventas={ventas}
            cierres={cierres}
            operadores={operadores.map((o) => o.nombre)}
            onVerComprobante={(venta) => {
              setAutoPrintComprobante(false);
              setComprobanteActivo(venta);
            }}
            onAnularVenta={handleAnularVenta}
          />
        )}

        {activeNav === 'inventario' && (
          <InventarioView
            productos={productos}
            proveedores={proveedores}
            compras={compras}
            onSaveProducto={handleSaveProducto}
            onRegistrarCompra={handleRegistrarCompra}
            onNotify={notify}
          />
        )}

        {activeNav === 'cierre' && (
          <CierreCajaView
            config={config}
            ventas={ventas}
            gastos={gastos}
            compras={compras}
            abonos={abonos}
            cierres={cierres}
            cerradoPor={currentUser.nombre}
            onAddGasto={handleAddGasto}
            onGuardarCierre={handleGuardarCierre}
            onNotify={notify}
          />
        )}

        {activeNav === 'clientes' && (
          <ClientesProveedoresView
            clientes={clientes}
            proveedores={proveedores}
            abonos={abonos}
            compras={compras}
            onSaveCliente={handleSaveCliente}
            onSaveProveedor={handleSaveProveedor}
            onRegistrarAbono={handleRegistrarAbono}
            onNotify={notify}
          />
        )}

        {activeNav === 'operadores' && (
          <OperadoresView
            currentUser={currentUser}
            operadores={operadores}
            onSaveOperador={handleSaveOperador}
            onToggleOperadorEstado={handleToggleOperadorEstado}
            onNotify={notify}
          />
        )}

        {activeNav === 'configuracion' && (
          <ConfigNegocioView
            config={config}
            currentUser={currentUser}
            operadores={operadores}
            onSaveConfig={handleSaveConfig}
            onExportCsv={handleExportCsv}
            onExportJson={handleExportJson}
            onResetData={handleResetData}
            onNotify={notify}
          />
        )}
      </PosShell>
      </div>

      {comprobanteActivo && (
        <ComprobanteModal
          venta={comprobanteActivo}
          config={config}
          autoPrint={autoPrintComprobante}
          onClose={() => {
            setAutoPrintComprobante(false);
            setComprobanteActivo(null);
          }}
          onNewSale={() => {
            setAutoPrintComprobante(false);
            setComprobanteActivo(null);
            setActiveNav('caja');
          }}
        />
      )}

      {renderToasts()}
    </>
  );
}
