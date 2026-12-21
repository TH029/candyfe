import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X, XCircle } from 'lucide-react';
import {
  AbonoFiado,
  CarritoItem,
  CierreCaja,
  ClienteInterno,
  CompraProveedor,
  ConfiguracionNegocio,
  GastoMenor,
  PedidoLlegada,
  PosNavSection,
  PosToast,
  ProductoInterno,
  Proveedor,
  UsuarioInterno,
  VentaInterna,
} from './types/pos';
import {
  DEFAULT_CONFIG_NEGOCIO,
  ensureBaseCatalogItems,
  LEYENDA_PIE_TICKET_ANTERIOR,
  LEYENDA_PIE_TICKET_OBLIGATORIA,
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
import {
  clearOperadorAvatares,
  clearPedidoFotos,
  clearProductoFotos,
  deleteProductoFoto,
  getAllOperadorAvatares,
  getAllProductoFotos,
  saveProductoFoto,
} from './utils/indexedDb';
import { hashPinSync, isValidPinHash, PinLockoutState } from './utils/pinSecurity';
import { NAV_ITEMS, PosShell } from './components/pos/PosShell';
import { PosCajaView } from './components/pos/PosCajaView';
import { PedidosView } from './components/pos/PedidosView';
import { ComprobanteModal } from './components/pos/ComprobanteModal';
import { ComprobantesHistorialView } from './components/pos/ComprobantesHistorialView';
import { InventarioView, ProductoFotoAction } from './components/pos/InventarioView';
import {
  isGenericSeedImagePath,
  SAMPLE_PHOTO_OWNER_IDS,
} from './components/pos/ProductoAvatar';
import { CierreCajaView } from './components/pos/CierreCajaView';
import { ClientesProveedoresView } from './components/pos/ClientesProveedoresView';
import { ConfigNegocioView } from './components/pos/ConfigNegocioView';
import { OperadoresView } from './components/pos/OperadoresView';
import { LoginPinScreen } from './components/pos/LoginPinScreen';
import { PinUnlockModal } from './components/pos/PinUnlockModal';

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
  pedidos: 'candyfe_interno_v2_pedidos',
  carrito: 'candyfe_interno_v2_carrito',
  operadores: 'candyfe_interno_v2_operadores',
  sessionUser: 'candyfe_interno_v2_session_user',
} as const;

const ADMIN_LOCKED_BASE: PosNavSection[] = [
  'comprobantes',
  'inventario',
  'cierre',
  'clientes',
  'operadores',
  'configuracion',
];

function loadState<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Carga operadores y migra automáticamente cualquier PIN antiguo en texto plano hacia pinHash SHA-256.
 */
function loadAndMigrateOperadores(): { operadores: UsuarioInterno[]; migratedOwnerHash: string } {
  const stored = loadState<UsuarioInterno[] | null>(KEYS.operadores, null);
  if (!Array.isArray(stored) || stored.length === 0) {
    return { operadores: USUARIOS_INTERNOS, migratedOwnerHash: '' };
  }

  let migratedOwnerHash = '';
  const cleaned = stored.map((op) => {
    const existingHash = isValidPinHash(op.pinHash) ? op.pinHash : '';
    const legacyPin = typeof op.pin === 'string' && /^\d{4}$/.test(op.pin) ? op.pin : '';
    const finalHash = existingHash || (legacyPin ? hashPinSync(legacyPin) : '');

    if (op.rol === 'Propietaria' && op.activo !== false && finalHash && !migratedOwnerHash) {
      migratedOwnerHash = finalHash;
    }

    const { pin: _deprecatedPin, ...rest } = op;
    void _deprecatedPin;
    return {
      ...rest,
      pinHash: finalHash,
      activo: typeof op.activo === 'boolean' ? op.activo : true,
      rol: (op.rol === 'Propietaria' ? 'Propietaria' : 'Cajero/Ayudante') as UsuarioInterno['rol'],
    };
  });

  return { operadores: cleaned, migratedOwnerHash };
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
  const [configInitialTab, setConfigInitialTab] = useState<'datos' | 'seguridad' | 'sql' | 'reinicio'>('datos');

  // One-time load & migration
  const [{ operadores: initialOps, migratedOwnerHash }] = useState(loadAndMigrateOperadores);

  const [config, setConfig] = useState<ConfiguracionNegocio>(() => {
    const stored = loadState<ConfiguracionNegocio>(KEYS.config, DEFAULT_CONFIG_NEGOCIO);
    const merged: ConfiguracionNegocio = {
      ...DEFAULT_CONFIG_NEGOCIO,
      ...stored,
      bloqueoModo: stored.bloqueoModo === 'por_modulo' ? 'por_modulo' : 'sesion',
      protegerPedidos: Boolean(stored.protegerPedidos),
      inactividadMinutos: stored.inactividadMinutos || 10,
    };
    if (!isValidPinHash(merged.pinMenuHash) && migratedOwnerHash) {
      merged.pinMenuHash = migratedOwnerHash;
    }
    const normalizeText = (value?: string) => (value || '').replace(/\s+/g, ' ').trim();
    if (
      !normalizeText(merged.leyendaPieTicket) ||
      normalizeText(merged.leyendaPieTicket) === normalizeText(LEYENDA_PIE_TICKET_ANTERIOR)
    ) {
      merged.leyendaPieTicket = LEYENDA_PIE_TICKET_OBLIGATORIA;
    }
    return merged;
  });

  const [productos, setProductos] = useState<ProductoInterno[]>(() =>
    ensureBaseCatalogItems(loadState(KEYS.productos, SEED_PRODUCTOS)).map((p) => {
      if (p.imagenId) return p;
      const isBaseService = ['IMP-BN-C', 'IMP-BN-O', 'IMP-COLOR', 'IMP-TAB'].includes(
        (p.sku || '').trim().toUpperCase()
      );
      if (
        (isBaseService || !SAMPLE_PHOTO_OWNER_IDS.has(p.id)) &&
        isGenericSeedImagePath(p.imagen)
      ) {
        return { ...p, imagen: undefined };
      }
      return p;
    })
  );
  const [productoFotos, setProductoFotos] = useState<Record<string, string>>({});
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
  const [pedidos, setPedidos] = useState<PedidoLlegada[]>(() =>
    loadState(KEYS.pedidos, [])
  );
  const [carrito, setCarrito] = useState<CarritoItem[]>(() =>
    loadState(KEYS.carrito, [])
  );
  const [operadores, setOperadores] = useState<UsuarioInterno[]>(initialOps);
  const [sessionUserId, setSessionUserId] = useState<string | null>(() =>
    loadState<string | null>(KEYS.sessionUser, null)
  );

  // Menu lock state (never persisted so reload/close always re-locks)
  const [menuUnlocked, setMenuUnlocked] = useState(false);
  const [pendingNav, setPendingNav] = useState<PosNavSection | null>(null);
  const [pendingConfigTab, setPendingConfigTab] = useState<'datos' | 'seguridad' | 'sql' | 'reinicio' | null>(null);
  const [pinLockout, setPinLockout] = useState<PinLockoutState>({ failedAttempts: 0, lockedUntil: 0 });

  const [comprobanteActivo, setComprobanteActivo] = useState<VentaInterna | null>(null);
  const [autoPrintComprobante, setAutoPrintComprobante] = useState(false);
  const [toasts, setToasts] = useState<PosToast[]>([]);

  // Load persisted custom avatars and product photos from IndexedDB on startup
  useEffect(() => {
    let active = true;
    getAllOperadorAvatares().then((map) => {
      if (!active || Object.keys(map).length === 0) return;
      setOperadores((prev) =>
        prev.map((op) => (map[op.id] ? { ...op, avatar: map[op.id], hasCustomAvatar: true } : op))
      );
    });
    getAllProductoFotos().then((map) => {
      if (!active || Object.keys(map).length === 0) return;
      setProductoFotos(map);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist internal state in localStorage (strip custom base64 avatars to keep localStorage lightweight)
  useEffect(() => localStorage.setItem(KEYS.config, JSON.stringify(config)), [config]);
  useEffect(() => localStorage.setItem(KEYS.productos, JSON.stringify(productos)), [productos]);
  useEffect(() => localStorage.setItem(KEYS.proveedores, JSON.stringify(proveedores)), [proveedores]);
  useEffect(() => localStorage.setItem(KEYS.clientes, JSON.stringify(clientes)), [clientes]);
  useEffect(() => localStorage.setItem(KEYS.ventas, JSON.stringify(ventas)), [ventas]);
  useEffect(() => localStorage.setItem(KEYS.compras, JSON.stringify(compras)), [compras]);
  useEffect(() => localStorage.setItem(KEYS.gastos, JSON.stringify(gastos)), [gastos]);
  useEffect(() => localStorage.setItem(KEYS.abonos, JSON.stringify(abonos)), [abonos]);
  useEffect(() => localStorage.setItem(KEYS.cierres, JSON.stringify(cierres)), [cierres]);
  useEffect(() => localStorage.setItem(KEYS.pedidos, JSON.stringify(pedidos)), [pedidos]);
  useEffect(() => localStorage.setItem(KEYS.carrito, JSON.stringify(carrito)), [carrito]);
  useEffect(() => {
    const compactOps = operadores.map((op) => {
      const { pin: _legacy, ...rest } = op;
      void _legacy;
      if (rest.hasCustomAvatar && rest.avatar?.startsWith('data:')) {
        return { ...rest, avatar: undefined };
      }
      return rest;
    });
    localStorage.setItem(KEYS.operadores, JSON.stringify(compactOps));
  }, [operadores]);
  useEffect(() => {
    if (sessionUserId) {
      localStorage.setItem(KEYS.sessionUser, JSON.stringify(sessionUserId));
    } else {
      localStorage.removeItem(KEYS.sessionUser);
    }
  }, [sessionUserId]);

  const protectedSections = useMemo<PosNavSection[]>(
    () => (config.protegerPedidos ? [...ADMIN_LOCKED_BASE, 'pedidos'] : ADMIN_LOCKED_BASE),
    [config.protegerPedidos]
  );

  const notify = useCallback((type: PosToast['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  // Auto-lock menu after 10 minutes of inactivity when unlocked
  useEffect(() => {
    if (!menuUnlocked) return;
    const timeoutMs = Math.max(1, config.inactividadMinutos || 10) * 60 * 1000;
    let timer = window.setTimeout(() => {
      setMenuUnlocked(false);
      setActiveNav((curr) => (protectedSections.includes(curr) ? 'caja' : curr));
      notify('info', 'Menú administrativo bloqueado automáticamente por inactividad.');
    }, timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setMenuUnlocked(false);
        setActiveNav((curr) => (protectedSections.includes(curr) ? 'caja' : curr));
        notify('info', 'Menú administrativo bloqueado automáticamente por inactividad.');
      }, timeoutMs);
    };

    window.addEventListener('pointerdown', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('touchstart', resetTimer);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('touchstart', resetTimer);
    };
  }, [menuUnlocked, config.inactividadMinutos, protectedSections, notify]);

  const currentUser =
    operadores.find((op) => op.id === sessionUserId && op.activo) || null;

  const lowStockCount = productos.filter(
    (p) => p.activo && isStockLow(p.stockActual, p.stockMinimo, p.esServicio)
  ).length;

  const pendingPedidosCount = pedidos.filter(
    (p) => p.estado === 'Pendiente / En camino'
  ).length;

  const requestNavigate = (nav: PosNavSection, configTab?: 'datos' | 'seguridad' | 'sql' | 'reinicio') => {
    if (nav === activeNav && !configTab) return;

    const needsPin =
      protectedSections.includes(nav) &&
      (config.bloqueoModo === 'por_modulo' ? nav !== activeNav : !menuUnlocked);

    if (needsPin) {
      setPendingNav(nav);
      setPendingConfigTab(configTab || null);
      return;
    }

    if (configTab) setConfigInitialTab(configTab);
    setActiveNav(nav);
  };

  const handleLockMenu = () => {
    setMenuUnlocked(false);
    if (protectedSections.includes(activeNav)) {
      setActiveNav('caja');
    }
    notify('info', 'Menú administrativo bloqueado.');
  };

  // Registrar venta interna (omite descuento de stock para servicios)
  const handleRegistrarVenta = (venta: VentaInterna) => {
    setProductos((prev) =>
      prev.map((p) => {
        if (p.esServicio) return p;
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
        if (p.esServicio) return p;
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

  const handleSaveProducto = (
    prod: ProductoInterno,
    fotoAction: ProductoFotoAction = { type: 'keep' },
    previousImagenId?: string
  ) => {
    setProductos((prev) => {
      const exists = prev.some((p) => p.id === prod.id);
      return exists ? prev.map((p) => (p.id === prod.id ? prod : p)) : [prod, ...prev];
    });

    if (fotoAction.type === 'set' && prod.imagenId) {
      const newId = prod.imagenId;
      if (previousImagenId && previousImagenId !== newId) {
        deleteProductoFoto(previousImagenId);
      }
      saveProductoFoto(newId, fotoAction.dataUrl).catch(() => {
        notify('warning', 'El artículo se guardó, pero no se pudo almacenar la foto en el dispositivo.');
      });
      setProductoFotos((prev) => {
        const next = { ...prev };
        if (previousImagenId && previousImagenId !== newId) {
          delete next[previousImagenId];
        }
        next[newId] = fotoAction.dataUrl;
        return next;
      });
    } else if (fotoAction.type === 'remove' && previousImagenId) {
      deleteProductoFoto(previousImagenId);
      setProductoFotos((prev) => {
        const next = { ...prev };
        delete next[previousImagenId];
        return next;
      });
    }

    notify('success', `${prod.esServicio ? 'Servicio' : 'Artículo'} "${prod.nombre}" guardado.`);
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

  const handleSavePedido = (pedido: PedidoLlegada) => {
    setPedidos((prev) => [pedido, ...prev]);
    notify('success', `Pedido de "${pedido.proveedor}" guardado.`);
  };

  const handleUpdatePedido = (pedido: PedidoLlegada) => {
    setPedidos((prev) => prev.map((p) => (p.id === pedido.id ? pedido : p)));
    notify('success', `Pedido marcado como "${pedido.estado}".`);
  };

  const handleDeletePedido = (id: string) => {
    setPedidos((prev) => prev.filter((p) => p.id !== id));
    notify('info', 'Pedido eliminado.');
  };

  const handleAddGasto = (gasto: GastoMenor) => {
    setGastos((prev) => [gasto, ...prev]);
    notify('success', 'Gasto menor registrado.');
  };

  const handleDeleteGasto = (gastoId: string) => {
    setGastos((prev) => prev.filter((g) => g.id !== gastoId));
    notify('info', 'Gasto menor eliminado y cuadre recalculado.');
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
    notify('success', 'Configuración actualizada.');
  };

  const handleSaveOperador = (op: UsuarioInterno, customAvatar?: string | null) => {
    setOperadores((prev) => {
      const exists = prev.some((x) => x.id === op.id);
      const updatedOp: UsuarioInterno =
        customAvatar === null
          ? { ...op, avatar: undefined, hasCustomAvatar: false }
          : typeof customAvatar === 'string'
            ? { ...op, avatar: customAvatar, hasCustomAvatar: true }
            : op;
      return exists ? prev.map((x) => (x.id === op.id ? updatedOp : x)) : [...prev, updatedOp];
    });
    notify('success', `Operador "${op.nombre}" guardado.`);
  };

  const handleUpdateUserAvatar = (userId: string, dataUrl: string | null) => {
    setOperadores((prev) =>
      prev.map((op) =>
        op.id === userId
          ? {
              ...op,
              avatar: dataUrl || undefined,
              hasCustomAvatar: Boolean(dataUrl),
            }
          : op
      )
    );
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
      setMenuUnlocked(false);
    }
    notify(
      'info',
      `Operador "${target.nombre}" ${target.activo ? 'desactivado' : 'activado'}.`
    );
  };

  const handleCreateInitialPin = (operadorId: string, pinHash: string) => {
    setOperadores((prev) =>
      prev.map((op) => (op.id === operadorId ? { ...op, pinHash } : op))
    );
    setConfig((prev) => (prev.pinMenuHash ? prev : { ...prev, pinMenuHash: pinHash }));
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
      clearPedidoFotos();
      clearOperadorAvatares();
      clearProductoFotos();
      setProductoFotos({});
      setConfig(DEFAULT_CONFIG_NEGOCIO);
      setProductos(ensureBaseCatalogItems(SEED_PRODUCTOS));
      setProveedores(SEED_PROVEEDORES);
      setClientes(SEED_CLIENTES);
      setVentas(SEED_VENTAS);
      setCompras(SEED_COMPRAS);
      setGastos(SEED_GASTOS);
      setAbonos(SEED_ABONOS);
      setCierres(SEED_CIERRES);
      setPedidos([]);
      setOperadores(USUARIOS_INTERNOS);
      setSessionUserId(null);
      setMenuUnlocked(false);
      setActiveNav('caja');
      notify('warning', 'Sistema reiniciado al estado inicial. Crea tu nuevo PIN para ingresar.');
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
          onCreateInitialPin={handleCreateInitialPin}
          onLoginSuccess={(op) => {
            setSessionUserId(op.id);
            setMenuUnlocked(false);
            setActiveNav('caja');
            notify('success', `Sesión iniciada: ${op.nombre}`);
          }}
        />
        {renderToasts()}
      </>
    );
  }

  const pendingLabel = pendingNav
    ? NAV_ITEMS.find((n) => n.id === pendingNav)?.label
    : undefined;

  return (
    <>
      <div className={comprobanteActivo ? 'no-print' : undefined}>
        <PosShell
          config={config}
          activeNav={activeNav}
          onSelectNav={(nav) => requestNavigate(nav)}
          onLogout={() => {
            setSessionUserId(null);
            setMenuUnlocked(false);
            notify('info', 'Sesión cerrada. Selecciona quién opera la caja.');
          }}
          currentUser={currentUser}
          productos={productos}
          cartCount={carrito.length}
          lowStockCount={lowStockCount}
          pendingPedidosCount={pendingPedidosCount}
          protectedSections={protectedSections}
          menuUnlocked={menuUnlocked}
          onLockMenu={handleLockMenu}
          onQuickAvatarChange={() => requestNavigate('configuracion', 'seguridad')}
        >
          {activeNav === 'caja' && (
            <PosCajaView
              config={config}
              productos={productos}
              productoFotos={productoFotos}
              clientes={clientes}
              carrito={carrito}
              setCarrito={setCarrito}
              atendidoPor={currentUser.nombre}
              onRegistrarVenta={handleRegistrarVenta}
              onSaveCliente={handleSaveCliente}
              onNotify={notify}
              onOpenInventario={() => requestNavigate('inventario')}
            />
          )}

          {activeNav === 'pedidos' && (
            <PedidosView
              pedidos={pedidos}
              currentUser={currentUser}
              onSavePedido={handleSavePedido}
              onUpdatePedido={handleUpdatePedido}
              onDeletePedido={handleDeletePedido}
              onNotify={notify}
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
              productoFotos={productoFotos}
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
              allowedPinHashes={Array.from(
                new Set(
                  [
                    config.pinMenuHash,
                    ...operadores
                      .filter((op) => op.activo && op.rol === 'Propietaria')
                      .map((op) => op.pinHash),
                  ].filter((h): h is string => isValidPinHash(h))
                )
              )}
              onAddGasto={handleAddGasto}
              onDeleteGasto={handleDeleteGasto}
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
              operadores={operadores}
              onSaveOperador={handleSaveOperador}
              onToggleOperadorEstado={handleToggleOperadorEstado}
              onNotify={notify}
            />
          )}

          {activeNav === 'configuracion' && (
            <ConfigNegocioView
              key={configInitialTab}
              config={config}
              currentUser={currentUser}
              operadores={operadores}
              initialTab={configInitialTab}
              onSaveConfig={handleSaveConfig}
              onUpdateUserAvatar={handleUpdateUserAvatar}
              onExportCsv={handleExportCsv}
              onExportJson={handleExportJson}
              onResetData={handleResetData}
              onNotify={notify}
            />
          )}
        </PosShell>
      </div>

      {pendingNav && (
        <PinUnlockModal
          mode={config.pinMenuHash ? 'unlock' : 'setup'}
          expectedHash={config.pinMenuHash}
          targetLabel={pendingLabel}
          lockoutState={pinLockout}
          onUpdateLockout={setPinLockout}
          onUnlocked={(createdHash) => {
            if (createdHash) {
              setConfig((prev) => ({ ...prev, pinMenuHash: createdHash }));
            }
            if (config.bloqueoModo !== 'por_modulo') {
              setMenuUnlocked(true);
            }
            if (pendingConfigTab) {
              setConfigInitialTab(pendingConfigTab);
            }
            setActiveNav(pendingNav);
            setPendingNav(null);
            setPendingConfigTab(null);
            notify(
              'success',
              createdHash ? 'PIN creado y sección desbloqueada.' : 'Acceso autorizado.'
            );
          }}
          onCancel={() => {
            setPendingNav(null);
            setPendingConfigTab(null);
          }}
        />
      )}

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
