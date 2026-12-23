import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X, XCircle } from 'lucide-react';
import {
  AbonoFiado,
  AuditCategoria,
  AuditEvent,
  CarritoItem,
  CarritoPausado,
  CierreCaja,
  ClienteInterno,
  CompraProveedor,
  ConfiguracionNegocio,
  Cotizacion,
  DevolucionParcial,
  EncargoCliente,
  GastoMenor,
  IngresoBase,
  MermaInventario,
  NotaMostrador,
  PedidoLlegada,
  PosNavSection,
  PosToast,
  ProductoInterno,
  Proveedor,
  RelevoTurno,
  RetiroEfectivo,
  UsuarioInterno,
  VentaInterna,
} from './types/pos';
import {
  APP_VERSION,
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
  buildClosedYearArchive,
  buildFullBackupJson,
  calculateCapitalInmovilizado,
  CandyfeFullBackup,
  expandStockDeltaItems,
  formatTicketNumber,
  getTodayLocalKey,
  InventoryCsvDiffRow,
  isFreeSaleItem,
  isSameLocalDate,
  isStockLow,
  parseSafeNumber,
  restoreFiadoSaldoAfterAbonoDelete,
} from './utils/posLogic';
import { formatCOP } from './utils/formatters';
import {
  clearOperadorAvatares,
  clearPedidoFotos,
  clearProductoFotos,
  deleteProductoFoto,
  getAllOperadorAvatares,
  getAllPedidoFotos,
  getAllProductoFotos,
  restoreMediaMap,
  saveProductoFoto,
} from './utils/indexedDb';
import { hashPinSync, isValidPinHash, PinLockoutState } from './utils/pinSecurity';
import { ErrorBoundary } from './components/pos/ErrorBoundary';
import { NAV_ITEMS, PosShell } from './components/pos/PosShell';
import { PosCajaView } from './components/pos/PosCajaView';
import { CotizacionesEncargosView } from './components/pos/CotizacionesEncargosView';
import { PedidosView } from './components/pos/PedidosView';
import { ComprobanteModal } from './components/pos/ComprobanteModal';
import {
  ComprobantesHistorialView,
  DevolucionParcialPayload,
  UpdateVentaPagoPayload,
} from './components/pos/ComprobantesHistorialView';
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

type ConfigTab = 'datos' | 'seguridad' | 'auditoria' | 'sql' | 'reinicio';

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
  // Colecciones opcionales v2.0
  retiros: 'candyfe_interno_v2_retiros',
  ingresosBase: 'candyfe_interno_v2_ingresos_base',
  relevos: 'candyfe_interno_v2_relevos',
  cotizaciones: 'candyfe_interno_v2_cotizaciones',
  encargos: 'candyfe_interno_v2_encargos',
  mermas: 'candyfe_interno_v2_mermas',
  auditoria: 'candyfe_interno_v2_auditoria',
  carritosPausados: 'candyfe_interno_v2_carritos_pausados',
  notasMostrador: 'candyfe_interno_v2_notas_mostrador',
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

function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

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
  const [configInitialTab, setConfigInitialTab] = useState<ConfigTab>('datos');

  const [{ operadores: initialOps, migratedOwnerHash }] = useState(loadAndMigrateOperadores);

  const [config, setConfig] = useState<ConfiguracionNegocio>(() => {
    const stored = loadState<ConfiguracionNegocio>(KEYS.config, DEFAULT_CONFIG_NEGOCIO);
    const merged: ConfiguracionNegocio = {
      ...DEFAULT_CONFIG_NEGOCIO,
      ...stored,
      bloqueoModo: stored.bloqueoModo === 'por_modulo' ? 'por_modulo' : 'sesion',
      protegerPedidos: Boolean(stored.protegerPedidos),
      inactividadMinutos:
        typeof stored.inactividadMinutos === 'number' ? stored.inactividadMinutos : 10,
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

  // Colecciones opcionales v2.0
  const [retiros, setRetiros] = useState<RetiroEfectivo[]>(() => loadState(KEYS.retiros, []));
  const [ingresosBase, setIngresosBase] = useState<IngresoBase[]>(() =>
    loadState(KEYS.ingresosBase, [])
  );
  const [relevos, setRelevos] = useState<RelevoTurno[]>(() => loadState(KEYS.relevos, []));
  const [cotizaciones, setCotizaciones] = useState<Cotizacion[]>(() =>
    loadState(KEYS.cotizaciones, [])
  );
  const [encargos, setEncargos] = useState<EncargoCliente[]>(() =>
    loadState(KEYS.encargos, [])
  );
  const [mermas, setMermas] = useState<MermaInventario[]>(() => loadState(KEYS.mermas, []));
  const [auditoria, setAuditoria] = useState<AuditEvent[]>(() =>
    loadState(KEYS.auditoria, [])
  );
  const [carritosPausados, setCarritosPausados] = useState<CarritoPausado[]>(() =>
    loadState(KEYS.carritosPausados, [])
  );
  const [notasMostrador, setNotasMostrador] = useState<NotaMostrador[]>(() =>
    loadState(KEYS.notasMostrador, [])
  );

  // Menu lock state (never persisted)
  const [menuUnlocked, setMenuUnlocked] = useState(false);
  const [pinAuthorizedNav, setPinAuthorizedNav] = useState<PosNavSection | null>(null);
  const [pendingNav, setPendingNav] = useState<PosNavSection | null>(null);
  const [pendingConfigTab, setPendingConfigTab] = useState<ConfigTab | null>(null);
  const [pinLockout, setPinLockout] = useState<PinLockoutState>({ failedAttempts: 0, lockedUntil: 0 });

  const [comprobanteActivo, setComprobanteActivo] = useState<VentaInterna | null>(null);
  const [autoPrintComprobante, setAutoPrintComprobante] = useState(false);
  const [toasts, setToasts] = useState<PosToast[]>([]);

  // Apply visual theme & text size on <html> (print CSS always overrides dark mode to white/black)
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('candyfe-dark', config.tema === 'oscuro');
    root.classList.toggle('candyfe-text-lg', config.tamanoTexto === 'grande');
  }, [config.tema, config.tamanoTexto]);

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

  const lastInventorySyncAtRef = useRef<string>('');

  // Persist internal state in localStorage (safe try/catch)
  useEffect(() => { safeSetItem(KEYS.config, JSON.stringify(config)); }, [config]);
  useEffect(() => {
    const serialized = JSON.stringify(productos);
    safeSetItem(KEYS.productos, serialized);
    const updatedAt = new Date().toISOString();
    lastInventorySyncAtRef.current = updatedAt;

    window.dispatchEvent(
      new CustomEvent('candyfe:inventory-updated', {
        detail: { updatedAt, totalProductos: productos.length },
      })
    );

    if (window.candyfeElectron?.syncInventory) {
      void window.candyfeElectron
        .syncInventory({
          updatedAt,
          totalProductos: productos.length,
          capitalInmovilizado: calculateCapitalInmovilizado(productos),
        })
        .catch(() => undefined);
    }
  }, [productos]);

  // Refrescar estado vivo si otra ventana o IPC de Electron emite inventory:updated
  useEffect(() => {
    const reloadProductosFromStorage = () => {
      const next = loadState<ProductoInterno[] | null>(KEYS.productos, null);
      if (!Array.isArray(next)) return;
      setProductos((prev) => {
        try {
          if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
        } catch {
          // continuar con reemplazo
        }
        return next;
      });
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === KEYS.productos) {
        reloadProductosFromStorage();
      }
    };

    window.addEventListener('storage', handleStorage);
    const unsubscribeIpc = window.candyfeElectron?.onInventoryUpdated?.((detail) => {
      if (detail?.updatedAt && detail.updatedAt === lastInventorySyncAtRef.current) {
        return;
      }
      reloadProductosFromStorage();
    });

    return () => {
      window.removeEventListener('storage', handleStorage);
      unsubscribeIpc?.();
    };
  }, []);

  const latestFlushStateRef = useRef({
    config,
    productos,
    proveedores,
    clientes,
    ventas,
    compras,
    gastos,
    abonos,
    cierres,
    pedidos,
    carrito,
    retiros,
    ingresosBase,
    relevos,
    cotizaciones,
    encargos,
    mermas,
    auditoria,
    carritosPausados,
    notasMostrador,
  });
  latestFlushStateRef.current = {
    config,
    productos,
    proveedores,
    clientes,
    ventas,
    compras,
    gastos,
    abonos,
    cierres,
    pedidos,
    carrito,
    retiros,
    ingresosBase,
    relevos,
    cotizaciones,
    encargos,
    mermas,
    auditoria,
    carritosPausados,
    notasMostrador,
  };

  useEffect(() => {
    const unsubscribeFlush = window.candyfeElectron?.onFlushBeforeClose?.(() => {
      const s = latestFlushStateRef.current;
      const flushAll = async () => {
        try {
          safeSetItem(KEYS.config, JSON.stringify(s.config));
          safeSetItem(KEYS.productos, JSON.stringify(s.productos));
          safeSetItem(KEYS.proveedores, JSON.stringify(s.proveedores));
          safeSetItem(KEYS.clientes, JSON.stringify(s.clientes));
          safeSetItem(KEYS.ventas, JSON.stringify(s.ventas));
          safeSetItem(KEYS.compras, JSON.stringify(s.compras));
          safeSetItem(KEYS.gastos, JSON.stringify(s.gastos));
          safeSetItem(KEYS.abonos, JSON.stringify(s.abonos));
          safeSetItem(KEYS.cierres, JSON.stringify(s.cierres));
          safeSetItem(KEYS.pedidos, JSON.stringify(s.pedidos));
          safeSetItem(KEYS.carrito, JSON.stringify(s.carrito));
          safeSetItem(KEYS.retiros, JSON.stringify(s.retiros));
          safeSetItem(KEYS.ingresosBase, JSON.stringify(s.ingresosBase));
          safeSetItem(KEYS.relevos, JSON.stringify(s.relevos));
          safeSetItem(KEYS.cotizaciones, JSON.stringify(s.cotizaciones));
          safeSetItem(KEYS.encargos, JSON.stringify(s.encargos));
          safeSetItem(KEYS.mermas, JSON.stringify(s.mermas));
          safeSetItem(KEYS.auditoria, JSON.stringify(s.auditoria));
          safeSetItem(KEYS.carritosPausados, JSON.stringify(s.carritosPausados));
          safeSetItem(KEYS.notasMostrador, JSON.stringify(s.notasMostrador));

          if (window.candyfeElectron?.syncInventory) {
            const updatedAt = new Date().toISOString();
            lastInventorySyncAtRef.current = updatedAt;
            await window.candyfeElectron
              .syncInventory({
                updatedAt,
                totalProductos: s.productos.length,
                capitalInmovilizado: calculateCapitalInmovilizado(s.productos),
              })
              .catch(() => undefined);
          }
        } finally {
          window.candyfeElectron?.notifyFlushDone?.();
        }
      };
      void flushAll();
    });

    return () => {
      unsubscribeFlush?.();
    };
  }, []);
  useEffect(() => { safeSetItem(KEYS.proveedores, JSON.stringify(proveedores)); }, [proveedores]);
  useEffect(() => { safeSetItem(KEYS.clientes, JSON.stringify(clientes)); }, [clientes]);
  useEffect(() => { safeSetItem(KEYS.ventas, JSON.stringify(ventas)); }, [ventas]);
  useEffect(() => { safeSetItem(KEYS.compras, JSON.stringify(compras)); }, [compras]);
  useEffect(() => { safeSetItem(KEYS.gastos, JSON.stringify(gastos)); }, [gastos]);
  useEffect(() => { safeSetItem(KEYS.abonos, JSON.stringify(abonos)); }, [abonos]);
  useEffect(() => { safeSetItem(KEYS.cierres, JSON.stringify(cierres)); }, [cierres]);
  useEffect(() => { safeSetItem(KEYS.pedidos, JSON.stringify(pedidos)); }, [pedidos]);
  useEffect(() => { safeSetItem(KEYS.carrito, JSON.stringify(carrito)); }, [carrito]);
  useEffect(() => { safeSetItem(KEYS.retiros, JSON.stringify(retiros)); }, [retiros]);
  useEffect(() => { safeSetItem(KEYS.ingresosBase, JSON.stringify(ingresosBase)); }, [ingresosBase]);
  useEffect(() => { safeSetItem(KEYS.relevos, JSON.stringify(relevos)); }, [relevos]);
  useEffect(() => { safeSetItem(KEYS.cotizaciones, JSON.stringify(cotizaciones)); }, [cotizaciones]);
  useEffect(() => { safeSetItem(KEYS.encargos, JSON.stringify(encargos)); }, [encargos]);
  useEffect(() => { safeSetItem(KEYS.mermas, JSON.stringify(mermas)); }, [mermas]);
  useEffect(() => { safeSetItem(KEYS.auditoria, JSON.stringify(auditoria)); }, [auditoria]);
  useEffect(() => { safeSetItem(KEYS.carritosPausados, JSON.stringify(carritosPausados)); }, [carritosPausados]);
  useEffect(() => { safeSetItem(KEYS.notasMostrador, JSON.stringify(notasMostrador)); }, [notasMostrador]);
  useEffect(() => {
    const compactOps = operadores.map((op) => {
      const { pin: _legacy, ...rest } = op;
      void _legacy;
      if (rest.hasCustomAvatar && rest.avatar?.startsWith('data:')) {
        return { ...rest, avatar: undefined };
      }
      return rest;
    });
    safeSetItem(KEYS.operadores, JSON.stringify(compactOps));
  }, [operadores]);
  useEffect(() => {
    try {
      if (sessionUserId) localStorage.setItem(KEYS.sessionUser, JSON.stringify(sessionUserId));
      else localStorage.removeItem(KEYS.sessionUser);
    } catch {
      // ignore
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

  const currentUser =
    operadores.find((op) => op.id === sessionUserId && op.activo) || null;

  const logAudit = useCallback(
    (categoria: AuditCategoria, accion: string, detalle: string) => {
      const ev: AuditEvent = {
        id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fecha: new Date().toISOString(),
        usuario: currentUser?.nombre || 'Sistema',
        categoria,
        accion,
        detalle,
      };
      setAuditoria((prev) => [ev, ...prev].slice(0, 300));
    },
    [currentUser?.nombre]
  );

  // Auto-lock menu after inactivity (respects 0 = disabled and skips while printing modal is open)
  useEffect(() => {
    if (!menuUnlocked) return;
    const mins = typeof config.inactividadMinutos === 'number' ? config.inactividadMinutos : 10;
    if (mins <= 0) return;
    const timeoutMs = Math.max(1, mins) * 60 * 1000;

    const triggerLock = () => {
      const isPrinting =
        Boolean(comprobanteActivo) ||
        document.body.classList.contains('candyfe-printing-portal') ||
        document.body.classList.contains('candyfe-printing-close');
      if (isPrinting) {
        timer = window.setTimeout(triggerLock, 60000);
        return;
      }
      setMenuUnlocked(false);
      setPinAuthorizedNav(null);
      setActiveNav((curr) => (protectedSections.includes(curr) ? 'caja' : curr));
      notify('info', 'Menú administrativo bloqueado automáticamente por inactividad.');
    };

    let timer = window.setTimeout(triggerLock, timeoutMs);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(triggerLock, timeoutMs);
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
  }, [menuUnlocked, config.inactividadMinutos, protectedSections, notify, comprobanteActivo]);

  // Warn before closing if today has movements without a saved CierreCaja
  useEffect(() => {
    const todayKey = getTodayLocalKey();
    const hasMovesToday =
      ventas.some((v) => v.estado === 'Registrada' && isSameLocalDate(v.fecha, todayKey)) ||
      gastos.some((g) => isSameLocalDate(g.fecha, todayKey)) ||
      abonos.some((a) => isSameLocalDate(a.fecha, todayKey)) ||
      retiros.some((r) => isSameLocalDate(r.fecha, todayKey)) ||
      ingresosBase.some((i) => isSameLocalDate(i.fecha, todayKey));
    const closedToday = cierres.some((c) => c.fecha === todayKey);

    if (!hasMovesToday || closedToday) return;

    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [ventas, gastos, abonos, retiros, ingresosBase, cierres]);

  const ownerAndMenuPinHashes = useMemo(
    () =>
      Array.from(
        new Set(
          [
            config.pinMenuHash,
            ...operadores
              .filter((op) => op.activo && op.rol === 'Propietaria')
              .map((op) => op.pinHash),
          ].filter((h): h is string => isValidPinHash(h))
        )
      ),
    [config.pinMenuHash, operadores]
  );

  const canSeeCosts = Boolean(
    currentUser && (currentUser.rol === 'Propietaria' || menuUnlocked || pinAuthorizedNav === activeNav)
  );

  const lowStockCount = productos.filter(
    (p) => p.activo && !p.esCombo && isStockLow(p.stockActual, p.stockMinimo, p.esServicio)
  ).length;

  const pendingPedidosCount = pedidos.filter(
    (p) => p.estado === 'Pendiente / En camino'
  ).length;

  const requestNavigate = (nav: PosNavSection, configTab?: ConfigTab) => {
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
    setPinAuthorizedNav(null);
    if (protectedSections.includes(activeNav)) setActiveNav('caja');
    notify('info', 'Menú administrativo bloqueado.');
  };

  const applyStockDeltas = (
    list: ProductoInterno[],
    deltas: Array<{ productId: string; cantidad: number }>,
    direction: 'subtract' | 'add'
  ): ProductoInterno[] => {
    if (deltas.length === 0) return list;
    const agg = new Map<string, number>();
    for (const d of deltas) {
      agg.set(d.productId, (agg.get(d.productId) || 0) + d.cantidad);
    }
    const now = new Date().toISOString();
    return list.map((p) => {
      const qty = agg.get(p.id);
      if (!qty || p.esServicio) return p;
      const currentStock = parseSafeNumber(p.stockActual);
      const nextStock =
        direction === 'subtract'
          ? Math.max(0, Number((currentStock - qty).toFixed(2)))
          : Math.max(0, Number((currentStock + qty).toFixed(2)));
      return { ...p, stockActual: nextStock, updatedAt: now };
    });
  };

  const handleRegistrarVenta = (venta: VentaInterna) => {
    setProductos((prev) => {
      const allDeltas = venta.items.flatMap((line) => expandStockDeltaItems(line, prev));
      return applyStockDeltas(prev, allDeltas, 'subtract');
    });

    if (venta.metodoPago === 'Fiado' && venta.clienteId) {
      setClientes((prev) =>
        prev.map((c) =>
          c.id === venta.clienteId
            ? { ...c, saldoFiado: Math.max(0, (Number(c.saldoFiado) || 0) + venta.totalPagar) }
            : c
        )
      );
    }

    setVentas((prev) => [venta, ...prev]);
    setConfig((prev) => ({
      ...prev,
      consecutivoTicket: Math.max(prev.consecutivoTicket + 1, venta.numeroTicket + 1),
    }));
    logAudit(
      'Venta',
      'Venta registrada',
      `${formatTicketNumber(venta.numeroTicket)} · ${venta.metodoPago} · ${formatCOP(venta.totalPagar)}${
        venta.descuentoCop ? ` · Desc: ${formatCOP(venta.descuentoCop)}` : ''
      }`
    );
    setAutoPrintComprobante(true);
    setComprobanteActivo(venta);
    notify('success', `Venta registrada · ${formatTicketNumber(venta.numeroTicket)}`);
  };

  const handleAnularVenta = (ventaId: string, motivo: string) => {
    const target = ventas.find((v) => v.id === ventaId);
    if (!target || target.estado === 'Anulada') {
      if (target?.estado === 'Anulada') {
        notify('warning', `${formatTicketNumber(target.numeroTicket)} ya estaba anulado.`);
      }
      return;
    }

    const anuladaEn = new Date().toISOString();
    setVentas((prev) =>
      prev.map((v) =>
        v.id === ventaId && v.estado !== 'Anulada'
          ? {
              ...v,
              estado: 'Anulada',
              motivoAnulacion: motivo.trim() || 'Anulación manual',
              anuladaEn,
            }
          : v
      )
    );
    setProductos((prev) => {
      const allDeltas = target.items.flatMap((line) => {
        const netQty = Math.max(0, line.cantidad - (line.cantidadDevuelta || 0));
        return expandStockDeltaItems({ ...line, cantidad: netQty }, prev);
      });
      return applyStockDeltas(prev, allDeltas, 'add');
    });
    if (target.metodoPago === 'Fiado' && target.clienteId) {
      setClientes((prev) =>
        prev.map((c) =>
          c.id === target.clienteId
            ? { ...c, saldoFiado: Math.max(0, (Number(c.saldoFiado) || 0) - target.totalPagar) }
            : c
        )
      );
    }
    logAudit('Venta', 'Venta anulada', `${formatTicketNumber(target.numeroTicket)} · Motivo: ${motivo}`);
    notify('info', `${formatTicketNumber(target.numeroTicket)} anulado (consecutivo conservado).`);
  };

  const handleUpdateVentaPago = (ventaId: string, payload: UpdateVentaPagoPayload) => {
    const target = ventas.find((v) => v.id === ventaId);
    if (!target || target.estado !== 'Registrada' || target.metodoPago === 'Fiado') return;
    const needsTransfer = payload.metodoPago === 'Transferencia' || payload.metodoPago === 'Mixto';
    setVentas((prev) =>
      prev.map((v) =>
        v.id === ventaId
          ? {
              ...v,
              metodoPago: payload.metodoPago,
              montoEfectivo: payload.metodoPago === 'Mixto' ? payload.montoEfectivo : undefined,
              montoTransferencia:
                payload.metodoPago === 'Mixto' ? payload.montoTransferencia : undefined,
              billeteraTransferencia: needsTransfer ? payload.billeteraTransferencia : undefined,
              referenciaTransferencia: needsTransfer ? payload.referenciaTransferencia : undefined,
              montoRecibido: v.totalPagar,
              vueltas: 0,
            }
          : v
      )
    );
    logAudit(
      'Pago',
      'Cambio medio de pago',
      `${formatTicketNumber(target.numeroTicket)}: ${target.metodoPago} → ${payload.metodoPago}`
    );
    notify(
      'success',
      `Medio de pago actualizado a ${payload.metodoPago} en ${formatTicketNumber(target.numeroTicket)}.`
    );
  };

  const handleDevolucionParcial = (ventaId: string, payload: DevolucionParcialPayload) => {
    const target = ventas.find((v) => v.id === ventaId);
    if (!target || target.estado !== 'Registrada') return;

    const devItems: DevolucionParcial['items'] = [];
    let totalDevuelto = 0;
    const stockRestores: Array<{ productId: string; cantidad: number }> = [];

    const nextLines = target.items.map((line, idx) => {
      const sel = payload.items.find((x) => x.index === idx);
      if (!sel || sel.cantidad <= 0) return line;
      const maxDisp = Math.max(0, line.cantidad - (line.cantidadDevuelta || 0));
      const qty = Math.min(maxDisp, Math.floor(sel.cantidad));
      if (qty <= 0) return line;
      const subtotal = qty * line.valorUnitario;
      totalDevuelto += subtotal;
      devItems.push({
        productId: line.productId,
        descripcion: line.descripcion,
        cantidad: qty,
        valorUnitario: line.valorUnitario,
        subtotal,
      });
      stockRestores.push(...expandStockDeltaItems({ ...line, cantidad: qty }, productos));
      return {
        ...line,
        cantidadDevuelta: (line.cantidadDevuelta || 0) + qty,
      };
    });

    if (devItems.length === 0 || totalDevuelto <= 0) return;

    const devRecord: DevolucionParcial = {
      id: `dev-${Date.now()}`,
      fecha: new Date().toISOString(),
      motivo: payload.motivo,
      medioReembolso: payload.medioReembolso,
      items: devItems,
      totalDevuelto,
      atendidoPor: currentUser?.nombre || 'Propietaria',
    };

    setVentas((prev) =>
      prev.map((v) =>
        v.id === ventaId
          ? {
              ...v,
              items: nextLines,
              devoluciones: [...(v.devoluciones || []), devRecord],
            }
          : v
      )
    );
    setProductos((prev) => applyStockDeltas(prev, stockRestores, 'add'));

    if (payload.medioReembolso === 'Descuento fiado' && target.clienteId) {
      setClientes((prev) =>
        prev.map((c) =>
          c.id === target.clienteId
            ? { ...c, saldoFiado: Math.max(0, (Number(c.saldoFiado) || 0) - totalDevuelto) }
            : c
        )
      );
    }

    logAudit(
      'Devolución',
      'Devolución parcial',
      `${formatTicketNumber(target.numeroTicket)} · ${formatCOP(totalDevuelto)} (${payload.medioReembolso}) · ${payload.motivo}`
    );
    notify(
      'success',
      `Devolución registrada por ${formatCOP(totalDevuelto)} en ${formatTicketNumber(target.numeroTicket)}.`
    );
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
      if (previousImagenId && previousImagenId !== newId) deleteProductoFoto(previousImagenId);
      saveProductoFoto(newId, fotoAction.dataUrl).catch(() => {
        notify('warning', 'El artículo se guardó, pero no se pudo almacenar la foto en el dispositivo.');
      });
      setProductoFotos((prev) => {
        const next = { ...prev };
        if (previousImagenId && previousImagenId !== newId) delete next[previousImagenId];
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
    logAudit('Inventario', 'Artículo guardado', `${prod.sku} · ${prod.nombre} · ${formatCOP(prod.precioVentaFinal)}`);
    notify('success', `${prod.esServicio ? 'Servicio' : 'Artículo'} "${prod.nombre}" guardado.`);
  };

  const handleDeleteProducto = (productId: string) => {
    const target = productos.find((p) => p.id === productId);
    if (!target) return;

    setProductos((prev) => prev.filter((p) => p.id !== productId));
    setCarrito((prev) => prev.filter((item) => item.productId !== productId));

    if (target.imagenId) {
      const oldImgId = target.imagenId;
      deleteProductoFoto(oldImgId);
      setProductoFotos((prev) => {
        if (!(oldImgId in prev)) return prev;
        const next = { ...prev };
        delete next[oldImgId];
        return next;
      });
    }

    logAudit(
      'Inventario',
      'Artículo eliminado',
      `${target.sku || 'Sin SKU'} · ${target.nombre} · Stock: ${parseSafeNumber(target.stockActual)}`
    );
    notify('success', `${target.esServicio ? 'Servicio' : 'Artículo'} "${target.nombre}" eliminado.`);
  };

  const handleRegistrarCompra = (compra: CompraProveedor, nuevoCostoPromedio: number) => {
    setCompras((prev) => [compra, ...prev]);
    setProductos((prev) =>
      prev.map((p) =>
        p.id === compra.productoId
          ? {
              ...p,
              stockActual: Math.max(
                0,
                Number(
                  (
                    parseSafeNumber(p.stockActual) +
                    parseSafeNumber(compra.unidadesIngresadas)
                  ).toFixed(2)
                )
              ),
              costoUnitarioConIva: Math.max(0, Math.round(parseSafeNumber(nuevoCostoPromedio))),
              factorConversion: compra.factorConversion,
              updatedAt: new Date().toISOString(),
            }
          : p
      )
    );
    logAudit(
      'Inventario',
      'Compra registrada',
      `${compra.productoNombre} +${compra.unidadesIngresadas} und · ${formatCOP(compra.costoTotalConIva)} (${compra.origenPago || 'Externo'})`
    );
    notify('success', `Ingreso registrado: +${compra.unidadesIngresadas} und de ${compra.productoNombre}.`);
  };

  const handleAddMerma = (merma: MermaInventario) => {
    setMermas((prev) => [merma, ...prev]);
    setProductos((prev) => applyStockDeltas(prev, [{ productId: merma.productoId, cantidad: merma.cantidad }], 'subtract'));
    logAudit('Inventario', 'Merma registrada', `${merma.productoNombre} -${merma.cantidad} · ${merma.motivo}`);
    notify('info', `Merma registrada: -${merma.cantidad} de ${merma.productoNombre}.`);
  };

  const handleBatchImportCsv = (rows: InventoryCsvDiffRow[]) => {
    const now = new Date().toISOString();
    setProductos((prev) => {
      const next = [...prev];
      for (const row of rows) {
        if (row.tipo === 'actualizar' && row.existingId) {
          const idx = next.findIndex((p) => p.id === row.existingId);
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              nombre: row.nombre,
              costoUnitarioConIva: row.costoNuevo > 0 ? row.costoNuevo : next[idx].costoUnitarioConIva,
              precioVentaFinal: row.precioNuevo,
              stockActual: row.stockNuevo,
              stockMinimo: row.stockMinimoNuevo,
              codigoBarras: row.codigoBarras || next[idx].codigoBarras,
              updatedAt: now,
            };
          }
        } else {
          next.unshift({
            id: `prod-csv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sku: row.sku,
            codigoBarras: row.codigoBarras,
            nombre: row.nombre,
            categoria: (row.categoria || 'Miscelánea') as ProductoInterno['categoria'],
            proveedorId: proveedores[0]?.id || '',
            unidadCompra: 'Unidad',
            unidadVenta: 'Unidad',
            factorConversion: 1,
            costoUnitarioConIva: row.costoNuevo,
            precioVentaFinal: row.precioNuevo,
            stockActual: row.stockNuevo,
            stockMinimo: row.stockMinimoNuevo,
            activo: true,
            updatedAt: now,
          });
        }
      }
      return next;
    });
    logAudit('Inventario', 'Importación CSV', `${rows.length} artículo(s) procesado(s).`);
    notify('success', `Importación CSV aplicada (${rows.length} artículos).`);
  };

  const handleAdjustStockConteo = (
    adjustments: Array<{ productId: string; nuevoStock: number; motivo: string }>
  ) => {
    const now = new Date().toISOString();
    setProductos((prev) =>
      prev.map((p) => {
        const adj = adjustments.find((a) => a.productId === p.id);
        return adj ? { ...p, stockActual: adj.nuevoStock, updatedAt: now } : p;
      })
    );
    logAudit(
      'Inventario',
      'Ajuste conteo físico',
      `${adjustments.length} artículo(s) ajustado(s) · Motivo: ${adjustments[0]?.motivo || 'Conteo'}`
    );
    notify('success', `Conteo físico guardado (${adjustments.length} ajuste(s)).`);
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

  // Cotizaciones & Encargos
  const handleSaveCotizacion = (cot: Cotizacion) => {
    setCotizaciones((prev) => [cot, ...prev]);
    logAudit('Venta', 'Cotización creada', `COT-${String(cot.numero).padStart(4, '0')} · ${cot.clienteNombre} · ${formatCOP(cot.total)}`);
    notify('success', `Cotización COT-${String(cot.numero).padStart(4, '0')} guardada.`);
  };
  const handleDeleteCotizacion = (id: string) => {
    setCotizaciones((prev) => prev.filter((c) => c.id !== id));
    notify('info', 'Cotización eliminada.');
  };
  const handlePassCotizacionToCaja = (cot: Cotizacion) => {
    const nextCart: CarritoItem[] = cot.items.map((it) => {
      const prod = productos.find((p) => p.id === it.productId);
      return {
        productId: it.productId,
        sku: it.sku,
        nombre: it.nombre,
        unidadVenta: it.unidadVenta || prod?.unidadVenta || 'Unidad',
        cantidad: it.cantidad,
        valorUnitario: it.valorUnitario,
        precioBaseUnitario: prod?.precioVentaFinal ?? it.valorUnitario,
        stockDisponible: prod?.esServicio ? 999999 : prod?.stockActual ?? 9999,
        esServicio: it.esServicio ?? prod?.esServicio,
        esCombo: it.esCombo ?? prod?.esCombo,
        componentesCombo: it.componentesCombo ?? prod?.componentesCombo,
        costoUnitarioSnapshot: prod?.esServicio ? 0 : prod?.costoUnitarioConIva,
      };
    });
    setCarrito(nextCart);
    setActiveNav('caja');
    notify('success', `COT-${String(cot.numero).padStart(4, '0')} cargada en Caja.`);
  };

  const handleSaveEncargo = (enc: EncargoCliente, metodoAbono: 'Efectivo' | 'Transferencia') => {
    setEncargos((prev) => [enc, ...prev]);
    const abonoIni = Math.max(0, Math.round(enc.abonoInicial || 0));
    const encCode = `ENC-${String(enc.numero).padStart(4, '0')}`;
    if (abonoIni > 0) {
      setAbonos((prev) => [
        {
          id: `abn-enc-${Date.now()}`,
          clienteId: enc.clienteId || 'encargo',
          clienteNombre: enc.clienteNombre,
          fecha: new Date().toISOString(),
          monto: abonoIni,
          metodoPago: metodoAbono,
          nota: `Abono inicial ${encCode}`,
          origenTipo: 'encargo',
          encargoId: enc.id,
          saldoAnterior: enc.total,
          saldoNuevo: Math.max(0, enc.total - abonoIni),
        },
        ...prev,
      ]);
    }
    logAudit('Venta', 'Encargo registrado', `${encCode} · ${enc.clienteNombre} · Abono ${formatCOP(abonoIni)}`);
    notify('success', `Encargo ${encCode} registrado.`);
  };

  const handleAddAbonoEncargo = (
    encargoId: string,
    monto: number,
    metodo: 'Efectivo' | 'Transferencia'
  ) => {
    const enc = encargos.find((e) => e.id === encargoId);
    if (!enc) return;
    const encCode = `ENC-${String(enc.numero).padStart(4, '0')}`;
    const saldoActual = Math.max(0, enc.saldoPendiente);
    const pago = Math.min(saldoActual, Math.max(0, Math.round(monto)));
    if (pago <= 0) return;

    const abonoId = `abn-enc-${Date.now()}`;
    const fechaIso = new Date().toISOString();
    setEncargos((prev) =>
      prev.map((e) =>
        e.id === encargoId
          ? {
              ...e,
              abonosExtra: [
                ...(e.abonosExtra || []),
                { id: `extra-${Date.now()}`, fecha: fechaIso, monto: pago, metodoPago: metodo, abonoId },
              ],
              saldoPendiente: Math.max(0, e.saldoPendiente - pago),
            }
          : e
      )
    );
    setAbonos((prev) => [
      {
        id: abonoId,
        clienteId: enc.clienteId || 'encargo',
        clienteNombre: enc.clienteNombre,
        fecha: fechaIso,
        monto: pago,
        metodoPago: metodo,
        nota: `Abono ${encCode}`,
        origenTipo: 'encargo',
        encargoId: enc.id,
        saldoAnterior: saldoActual,
        saldoNuevo: Math.max(0, saldoActual - pago),
      },
      ...prev,
    ]);
    logAudit('Caja', 'Abono a encargo', `${encCode} · ${formatCOP(pago)} (${metodo})`);
    notify('success', `Abono de ${formatCOP(pago)} aplicado a ${encCode}.`);
  };

  const handleMarkEncargoListo = (encargoId: string) => {
    setEncargos((prev) =>
      prev.map((e) => (e.id === encargoId ? { ...e, estado: 'Listo' } : e))
    );
    notify('info', 'Encargo marcado como listo para entrega.');
  };

  const handleDeliverEncargo = (
    encargoId: string,
    metodoPagoSaldo: 'Efectivo' | 'Transferencia'
  ) => {
    const enc = encargos.find((e) => e.id === encargoId);
    if (!enc || enc.estado === 'Entregado') return;
    const encCode = `ENC-${String(enc.numero).padStart(4, '0')}`;
    const saldoRestante = Math.max(0, enc.saldoPendiente);
    const totalAbonado = Math.max(0, enc.total - saldoRestante);

    const venta: VentaInterna = {
      id: `vta-enc-${Date.now()}`,
      numeroTicket: config.consecutivoTicket,
      fecha: new Date().toISOString(),
      clienteId: enc.clienteId,
      clienteNombre: enc.clienteNombre,
      metodoPago: metodoPagoSaldo,
      items: enc.items.map((it) => {
        const prod = productos.find((p) => p.id === it.productId);
        return {
          productId: it.productId,
          descripcion: it.nombre,
          cantidad: it.cantidad,
          valorUnitario: it.valorUnitario,
          subtotal: Math.round(it.cantidad * it.valorUnitario),
          esCombo: it.esCombo ?? prod?.esCombo,
          componentesCombo: it.componentesCombo ?? prod?.componentesCombo,
          costoUnitarioSnapshot: prod?.esServicio ? 0 : prod?.costoUnitarioConIva,
        };
      }),
      subtotalBruto: enc.total,
      totalPagar: saldoRestante,
      montoRecibido: saldoRestante,
      vueltas: 0,
      atendidoPor: currentUser?.nombre || 'Propietaria',
      observaciones: `Entrega ${encCode} (Total ${formatCOP(enc.total)}, abonos previos ${formatCOP(totalAbonado)})`,
      estado: 'Registrada',
      encargoId: enc.id,
    };

    setEncargos((prev) =>
      prev.map((e) =>
        e.id === encargoId
          ? {
              ...e,
              estado: 'Entregado',
              saldoPendiente: 0,
              entregadoEn: new Date().toISOString(),
              ventaTicketId: venta.id,
            }
          : e
      )
    );
    handleRegistrarVenta(venta);
  };

  // Gastos, Retiros, Ingresos Base, Relevos y Cierre
  const handleAddGasto = (gasto: GastoMenor) => {
    setGastos((prev) => [gasto, ...prev]);
    logAudit('Caja', 'Gasto menor', `${gasto.concepto} · -${formatCOP(gasto.monto)}`);
    notify('success', 'Gasto menor registrado.');
  };
  const handleDeleteGasto = (gastoId: string) => {
    const target = gastos.find((g) => g.id === gastoId);
    setGastos((prev) => prev.filter((g) => g.id !== gastoId));
    if (target) logAudit('Caja', 'Gasto eliminado', `${target.concepto} · ${formatCOP(target.monto)}`);
    notify('info', 'Gasto menor eliminado y cuadre recalculado.');
  };
  const handleAddRetiro = (retiro: RetiroEfectivo) => {
    setRetiros((prev) => [retiro, ...prev]);
    logAudit('Caja', 'Retiro / consignación', `${retiro.concepto} (${retiro.destino}) · -${formatCOP(retiro.monto)}`);
    notify('success', 'Retiro registrado.');
  };
  const handleDeleteRetiro = (retiroId: string) => {
    const target = retiros.find((r) => r.id === retiroId);
    setRetiros((prev) => prev.filter((r) => r.id !== retiroId));
    if (target) logAudit('Caja', 'Retiro eliminado', `${target.concepto} · ${formatCOP(target.monto)}`);
    notify('info', 'Retiro eliminado y cuadre recalculado.');
  };
  const handleAddIngresoBase = (ingreso: IngresoBase) => {
    setIngresosBase((prev) => [ingreso, ...prev]);
    logAudit('Caja', 'Aporte de base', `${ingreso.concepto} · +${formatCOP(ingreso.monto)}`);
    notify('success', 'Ingreso / aporte de base registrado.');
  };
  const handleDeleteIngresoBase = (ingresoId: string) => {
    const target = ingresosBase.find((i) => i.id === ingresoId);
    setIngresosBase((prev) => prev.filter((i) => i.id !== ingresoId));
    if (target) logAudit('Caja', 'Aporte base eliminado', `${target.concepto} · ${formatCOP(target.monto)}`);
    notify('info', 'Aporte de base eliminado y cuadre recalculado.');
  };
  const handleAddRelevo = (relevo: RelevoTurno) => {
    setRelevos((prev) => [relevo, ...prev]);
    logAudit('Caja', 'Relevo de turno', `${relevo.turnoSaliente} → ${relevo.turnoEntrante} · Contado ${formatCOP(relevo.efectivoContado)}`);
    notify('success', 'Relevo de turno registrado.');
  };

  const handleGuardarCierre = async (cierre: CierreCaja) => {
    setCierres((prev) => [cierre, ...prev.filter((c) => c.fecha !== cierre.fecha)]);
    logAudit(
      'Caja',
      'Cierre de caja guardado',
      `${cierre.fecha} · Esperado ${formatCOP(cierre.efectivoEsperado)} · Contado ${formatCOP(cierre.efectivoContado)} · Dif ${formatCOP(cierre.diferencia)}`
    );
    notify('success', `Cierre de caja del ${cierre.fecha} guardado.`);

    // Respaldo automático en carpeta local solo cuando corre en Electron
    if (window.candyfeElectron?.saveAutoBackup) {
      try {
        const json = buildFullBackupJson({
          appVersion: APP_VERSION,
          generadoEn: new Date().toISOString(),
          config,
          productos,
          proveedores,
          clientes,
          ventas,
          compras,
          gastos,
          abonos,
          cierres: [cierre, ...cierres.filter((c) => c.fecha !== cierre.fecha)],
          pedidos,
          operadores,
          carrito,
          retiros,
          ingresosBase,
          relevos,
          cotizaciones,
          encargos,
          mermas,
          auditoria,
          carritosPausados,
          notasMostrador,
        });
        const res = await window.candyfeElectron.saveAutoBackup({
          filename: `respaldo-${cierre.fecha}.json`,
          content: json,
        });
        if (res.ok) {
          setConfig((prev) => ({
            ...prev,
            ultimoRespaldoAutoEn: new Date().toISOString(),
            ultimoRespaldoAutoRuta: res.path,
          }));
          notify('info', 'Respaldo automático guardado en Documentos.');
        }
      } catch {
        // Silencioso en caso de fallo de disco; el cierre ya se guardó.
      }
    }
  };

  const handleSaveCliente = (cli: ClienteInterno) => {
    setClientes((prev) => [cli, ...prev]);
    notify('success', `Cliente "${cli.nombre}" registrado.`);
  };
  const handleUpdateClienteLimite = (clienteId: string, limite: number) => {
    setClientes((prev) =>
      prev.map((c) => (c.id === clienteId ? { ...c, limiteFiado: Math.max(0, limite) } : c))
    );
    logAudit('Fiado', 'Cupo fiado actualizado', `Cliente ${clienteId} → ${formatCOP(limite)}`);
    notify('success', 'Cupo máximo de fiado actualizado.');
  };
  const handleDeleteCliente = (clienteId: string) => {
    const target = clientes.find((c) => c.id === clienteId);
    if (!target) return;
    const saldo = Math.max(0, Math.round(parseSafeNumber(target.saldoFiado)));
    setClientes((prev) => prev.filter((c) => c.id !== clienteId));
    logAudit(
      'Fiado',
      'Cliente eliminado',
      `${target.nombre} · Doc: ${target.documento || 'Sin doc.'} · Saldo fiado: ${formatCOP(saldo)}`
    );
    notify(
      'success',
      saldo > 0
        ? `Cliente "${target.nombre}" eliminado (saldo pendiente registrado: ${formatCOP(saldo)}).`
        : `Cliente "${target.nombre}" eliminado.`
    );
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
          ? { ...c, saldoFiado: Math.max(0, (Number(c.saldoFiado) || 0) - abono.monto) }
          : c
      )
    );
    logAudit('Fiado', 'Abono registrado', `${abono.clienteNombre} · ${formatCOP(abono.monto)} (${abono.metodoPago})`);
    notify('success', `Abono registrado para ${abono.clienteNombre}.`);
  };
  const handleDeleteAbono = (abonoId: string) => {
    const target = abonos.find((a) => a.id === abonoId);
    if (!target) return;
    setAbonos((prev) => prev.filter((a) => a.id !== abonoId));
    if (target.origenTipo === 'encargo' && target.encargoId) {
      setEncargos((prev) =>
        prev.map((e) =>
          e.id === target.encargoId
            ? {
                ...e,
                saldoPendiente: Math.min(e.total, Math.max(0, e.saldoPendiente + target.monto)),
                abonosExtra: (e.abonosExtra || []).filter((x) => x.abonoId !== target.id),
              }
            : e
        )
      );
      logAudit('Caja', 'Abono encargo eliminado', `${target.clienteNombre} · ${formatCOP(target.monto)}`);
      notify('info', 'Abono de encargo eliminado y saldo actualizado.');
      return;
    }
    const clienteExiste = clientes.some((c) => c.id === target.clienteId);
    if (clienteExiste) {
      setClientes((prev) =>
        prev.map((c) =>
          c.id === target.clienteId
            ? {
                ...c,
                saldoFiado: restoreFiadoSaldoAfterAbonoDelete(c.saldoFiado, target.monto),
              }
            : c
        )
      );
      logAudit('Fiado', 'Abono eliminado', `${target.clienteNombre} · ${formatCOP(target.monto)} (saldo restaurado)`);
      notify('info', `Abono eliminado. Saldo fiado de ${target.clienteNombre} restaurado y caja recalculada.`);
    } else {
      notify('info', 'Abono eliminado y efectivo esperado en caja recalculado.');
    }
  };

  const handleSaveConfig = (next: ConfiguracionNegocio) => {
    setConfig(next);
    logAudit('Sistema', 'Configuración guardada', 'Preferencias del negocio actualizadas.');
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
    logAudit('Seguridad', 'Operador guardado', `${op.nombre} (${op.rol})`);
    notify('success', `Operador "${op.nombre}" guardado.`);
  };

  const handleUpdateUserAvatar = (userId: string, dataUrl: string | null) => {
    setOperadores((prev) =>
      prev.map((op) =>
        op.id === userId
          ? { ...op, avatar: dataUrl || undefined, hasCustomAvatar: Boolean(dataUrl) }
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
    notify('info', `Operador "${target.nombre}" ${target.activo ? 'desactivado' : 'activado'}.`);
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
      retiros,
      ingresosBase,
    });
    const stamp = new Date().toISOString().slice(0, 10);
    triggerDownload(csv, `respaldo_candyfe_${stamp}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportFullJson = async (includeMedia: boolean) => {
    try {
      const generatedAt = new Date().toISOString();
      let mediaPayload:
        | {
            productoFotos?: Record<string, string>;
            operadorAvatares?: Record<string, string>;
            pedidoFotos?: Record<string, string>;
          }
        | undefined;

      if (includeMedia) {
        const [prodMap, avatarMap, pedidoMap] = await Promise.all([
          getAllProductoFotos(),
          getAllOperadorAvatares(),
          getAllPedidoFotos(),
        ]);
        mediaPayload = {
          productoFotos: prodMap,
          operadorAvatares: avatarMap,
          pedidoFotos: pedidoMap,
        };
      }

      const nextConfig: ConfiguracionNegocio = {
        ...config,
        ultimoRespaldoJsonEn: generatedAt,
      };

      const json = buildFullBackupJson({
        appVersion: APP_VERSION,
        generadoEn: generatedAt,
        config: nextConfig,
        productos,
        proveedores,
        clientes,
        ventas,
        compras,
        gastos,
        abonos,
        cierres,
        pedidos,
        operadores,
        carrito,
        retiros,
        ingresosBase,
        relevos,
        cotizaciones,
        encargos,
        mermas,
        auditoria,
        carritosPausados,
        notasMostrador,
        media: mediaPayload,
      });

      const stamp = generatedAt.slice(0, 10);
      triggerDownload(
        json,
        `respaldo_completo_candyfe_${stamp}${includeMedia ? '_con_fotos' : ''}.json`,
        'application/json;charset=utf-8;'
      );
      setConfig(nextConfig);
      logAudit('Respaldo', 'Respaldo JSON exportado', includeMedia ? 'Con fotos IndexedDB' : 'Sin fotos');
      notify(
        'success',
        includeMedia
          ? 'Respaldo completo (.json) con fotos descargado.'
          : 'Respaldo completo (.json) descargado (sin fotos).'
      );
    } catch {
      notify('error', 'No se pudo generar el respaldo completo.');
    }
  };

  const handleRestoreBackup = async (backup: CandyfeFullBackup): Promise<boolean> => {
    const compactOps = backup.operadores.map((op) => {
      const { pin: _legacy, ...rest } = op;
      void _legacy;
      if (rest.hasCustomAvatar && rest.avatar?.startsWith('data:')) {
        return { ...rest, avatar: undefined };
      }
      return rest;
    });

    const writes: Array<[string, string]> = [
      [KEYS.config, JSON.stringify(backup.config)],
      [KEYS.productos, JSON.stringify(backup.productos)],
      [KEYS.proveedores, JSON.stringify(backup.proveedores)],
      [KEYS.clientes, JSON.stringify(backup.clientes)],
      [KEYS.ventas, JSON.stringify(backup.ventas)],
      [KEYS.compras, JSON.stringify(backup.compras)],
      [KEYS.gastos, JSON.stringify(backup.gastos)],
      [KEYS.abonos, JSON.stringify(backup.abonos)],
      [KEYS.cierres, JSON.stringify(backup.cierres)],
      [KEYS.pedidos, JSON.stringify(backup.pedidos)],
      [KEYS.operadores, JSON.stringify(compactOps)],
      [KEYS.carrito, JSON.stringify(backup.carrito)],
      [KEYS.retiros, JSON.stringify(backup.retiros || [])],
      [KEYS.ingresosBase, JSON.stringify(backup.ingresosBase || [])],
      [KEYS.relevos, JSON.stringify(backup.relevos || [])],
      [KEYS.cotizaciones, JSON.stringify(backup.cotizaciones || [])],
      [KEYS.encargos, JSON.stringify(backup.encargos || [])],
      [KEYS.mermas, JSON.stringify(backup.mermas || [])],
      [KEYS.auditoria, JSON.stringify(backup.auditoria || [])],
      [KEYS.carritosPausados, JSON.stringify(backup.carritosPausados || [])],
      [KEYS.notasMostrador, JSON.stringify(backup.notasMostrador || [])],
    ];

    try {
      for (const [k, v] of writes) localStorage.setItem(k, v);
    } catch {
      notify(
        'error',
        'No se pudo guardar el respaldo en este equipo (posible límite de almacenamiento). No se aplicaron cambios en memoria.'
      );
      return false;
    }

    setComprobanteActivo(null);
    setConfig(backup.config);
    setProductos(backup.productos);
    setProveedores(backup.proveedores);
    setClientes(backup.clientes);
    setVentas(backup.ventas);
    setCompras(backup.compras);
    setGastos(backup.gastos);
    setAbonos(backup.abonos);
    setCierres(backup.cierres);
    setPedidos(backup.pedidos);
    setCarrito(backup.carrito);
    setRetiros(backup.retiros || []);
    setIngresosBase(backup.ingresosBase || []);
    setRelevos(backup.relevos || []);
    setCotizaciones(backup.cotizaciones || []);
    setEncargos(backup.encargos || []);
    setMermas(backup.mermas || []);
    setAuditoria(backup.auditoria || []);
    setCarritosPausados(backup.carritosPausados || []);
    setNotasMostrador(backup.notasMostrador || []);

    if (backup.incluyeFotos && backup.media) {
      try {
        if (backup.media.productoFotos) {
          await restoreMediaMap('producto_fotos', backup.media.productoFotos);
          setProductoFotos((prev) => ({ ...prev, ...backup.media!.productoFotos }));
        }
        if (backup.media.operadorAvatares) {
          await restoreMediaMap('operador_avatares', backup.media.operadorAvatares);
        }
        if (backup.media.pedidoFotos) {
          await restoreMediaMap('pedido_fotos', backup.media.pedidoFotos);
        }
      } catch {
        notify('warning', 'Datos restaurados, pero algunas imágenes de IndexedDB no pudieron guardarse.');
      }
    }

    const avatarMap = await getAllOperadorAvatares();
    setOperadores(
      compactOps.map((op) =>
        avatarMap[op.id] ? { ...op, avatar: avatarMap[op.id], hasCustomAvatar: true } : op
      )
    );
    notify(
      'success',
      backup.incluyeFotos
        ? 'Respaldo completo e imágenes restaurados correctamente.'
        : 'Respaldo completo restaurado (se conservaron las imágenes locales).'
    );
    return true;
  };

  const handleArchiveYear = async (year: number): Promise<boolean> => {
    const res = buildClosedYearArchive({
      year,
      config,
      ventas,
      gastos,
      abonos,
      cierres,
      retiros,
      ingresosBase,
      relevos,
    });
    const total =
      res.counts.ventas +
      res.counts.gastos +
      res.counts.abonos +
      res.counts.cierres +
      res.counts.retiros +
      res.counts.ingresosBase;
    if (total === 0) {
      notify('info', `No hay registros del año ${year} para archivar.`);
      return false;
    }
    triggerDownload(
      res.archiveJson,
      `archivo_candyfe_${year}.json`,
      'application/json;charset=utf-8;'
    );
    setVentas(res.keep.ventas);
    setGastos(res.keep.gastos);
    setAbonos(res.keep.abonos);
    setCierres(res.keep.cierres);
    setRetiros(res.keep.retiros);
    setIngresosBase(res.keep.ingresosBase);
    setRelevos(res.keep.relevos);
    logAudit('Respaldo', 'Año archivado', `Año ${year} exportado y limpiado (${total} registros).`);
    notify('success', `Año ${year} archivado y descargado (${total} registros).`);
    return true;
  };

  const handleOpenAutoBackupFolder = async () => {
    if (!window.candyfeElectron?.openBackupFolder) {
      notify('info', 'La carpeta de respaldos automáticos solo está disponible en la app de escritorio (.exe).');
      return;
    }
    await window.candyfeElectron.openBackupFolder();
  };

  const handleResetData = (mode: 'ventas' | 'todo') => {
    setComprobanteActivo(null);
    setCarrito([]);
    if (mode === 'ventas') {
      setVentas([]);
      setGastos([]);
      setAbonos([]);
      setCierres([]);
      setRetiros([]);
      setIngresosBase([]);
      setRelevos([]);
      setConfig((prev) => ({ ...prev, consecutivoTicket: 1 }));
      logAudit('Seguridad', 'Borrado de ventas', 'Se limpiaron ventas, gastos, abonos, retiros, aportes y cierres.');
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
      setRetiros([]);
      setIngresosBase([]);
      setRelevos([]);
      setCotizaciones([]);
      setEncargos([]);
      setMermas([]);
      setAuditoria([]);
      setCarritosPausados([]);
      setNotasMostrador([]);
      setOperadores(USUARIOS_INTERNOS);
      setSessionUserId(null);
      setMenuUnlocked(false);
      setPinAuthorizedNav(null);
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
      <ErrorBoundary>
        <LoginPinScreen
          config={config}
          operadores={operadores}
          onCreateInitialPin={handleCreateInitialPin}
          onLoginSuccess={(op) => {
            setSessionUserId(op.id);
            setMenuUnlocked(false);
            setPinAuthorizedNav(null);
            setActiveNav('caja');
            notify('success', `Sesión iniciada: ${op.nombre}`);
          }}
        />
        {renderToasts()}
      </ErrorBoundary>
    );
  }

  const pendingLabel = pendingNav
    ? NAV_ITEMS.find((n) => n.id === pendingNav)?.label
    : undefined;

  return (
    <ErrorBoundary>
      <div className={comprobanteActivo ? 'no-print' : undefined}>
        <PosShell
          config={config}
          activeNav={activeNav}
          onSelectNav={(nav) => requestNavigate(nav)}
          onLogout={() => {
            setSessionUserId(null);
            setMenuUnlocked(false);
            setPinAuthorizedNav(null);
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
              carritosPausados={carritosPausados}
              setCarritosPausados={setCarritosPausados}
              notasMostrador={notasMostrador}
              setNotasMostrador={setNotasMostrador}
              ultimoTicket={ventas[0] || null}
              allowedPinHashes={ownerAndMenuPinHashes}
              atendidoPor={currentUser.nombre}
              onRegistrarVenta={handleRegistrarVenta}
              onSaveCliente={handleSaveCliente}
              onVerUltimoTicket={() => {
                if (ventas[0]) {
                  setAutoPrintComprobante(false);
                  setComprobanteActivo(ventas[0]);
                } else {
                  notify('info', 'Aún no hay tickets registrados.');
                }
              }}
              onNotify={notify}
              onOpenInventario={() => requestNavigate('inventario')}
            />
          )}

          {activeNav === 'cotizaciones' && (
            <CotizacionesEncargosView
              config={config}
              productos={productos}
              clientes={clientes}
              cotizaciones={cotizaciones}
              encargos={encargos}
              atendidoPor={currentUser.nombre}
              onSaveCotizacion={handleSaveCotizacion}
              onDeleteCotizacion={handleDeleteCotizacion}
              onPassCotizacionToCaja={handlePassCotizacionToCaja}
              onSaveEncargo={handleSaveEncargo}
              onAddAbonoEncargo={handleAddAbonoEncargo}
              onMarkEncargoListo={handleMarkEncargoListo}
              onDeliverEncargo={handleDeliverEncargo}
              onNotify={notify}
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
              productos={productos}
              canSeeCosts={canSeeCosts}
              operadores={operadores.map((o) => o.nombre)}
              allowedPinHashes={ownerAndMenuPinHashes}
              onVerComprobante={(venta) => {
                setAutoPrintComprobante(false);
                setComprobanteActivo(venta);
              }}
              onAnularVenta={handleAnularVenta}
              onUpdateVentaPago={handleUpdateVentaPago}
              onDevolucionParcial={handleDevolucionParcial}
            />
          )}

          {activeNav === 'inventario' && (
            <InventarioView
              productos={productos}
              productoFotos={productoFotos}
              proveedores={proveedores}
              compras={compras}
              ventas={ventas}
              mermas={mermas}
              canSeeCosts={canSeeCosts}
              diasStockDormido={config.diasStockDormido || 60}
              allowedPinHashes={ownerAndMenuPinHashes}
              atendidoPor={currentUser.nombre}
              onSaveProducto={handleSaveProducto}
              onDeleteProducto={handleDeleteProducto}
              onRegistrarCompra={handleRegistrarCompra}
              onAddMerma={handleAddMerma}
              onBatchImportCsv={handleBatchImportCsv}
              onAdjustStockConteo={handleAdjustStockConteo}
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
              productos={productos}
              retiros={retiros}
              ingresosBase={ingresosBase}
              relevos={relevos}
              canSeeCosts={canSeeCosts}
              cerradoPor={currentUser.nombre}
              allowedPinHashes={ownerAndMenuPinHashes}
              onAddGasto={handleAddGasto}
              onDeleteGasto={handleDeleteGasto}
              onDeleteAbono={handleDeleteAbono}
              onAddRetiro={handleAddRetiro}
              onDeleteRetiro={handleDeleteRetiro}
              onAddIngresoBase={handleAddIngresoBase}
              onDeleteIngresoBase={handleDeleteIngresoBase}
              onAddRelevo={handleAddRelevo}
              onGuardarCierre={handleGuardarCierre}
              onNotify={notify}
            />
          )}

          {activeNav === 'clientes' && (
            <ClientesProveedoresView
              config={config}
              clientes={clientes}
              proveedores={proveedores}
              abonos={abonos}
              compras={compras}
              allowedPinHashes={ownerAndMenuPinHashes}
              onSaveCliente={handleSaveCliente}
              onUpdateClienteLimite={handleUpdateClienteLimite}
              onDeleteCliente={handleDeleteCliente}
              onSaveProveedor={handleSaveProveedor}
              onRegistrarAbono={handleRegistrarAbono}
              onDeleteAbono={handleDeleteAbono}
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
              auditoria={auditoria}
              initialTab={configInitialTab}
              onSaveConfig={handleSaveConfig}
              onUpdateUserAvatar={handleUpdateUserAvatar}
              onExportCsv={handleExportCsv}
              onExportFullJson={handleExportFullJson}
              onRestoreBackup={handleRestoreBackup}
              onArchiveYear={handleArchiveYear}
              onOpenAutoBackupFolder={handleOpenAutoBackupFolder}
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
            setPinAuthorizedNav(pendingNav);
            if (pendingConfigTab) setConfigInitialTab(pendingConfigTab);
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
    </ErrorBoundary>
  );
}
