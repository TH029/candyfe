import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Calculator,
  Check,
  Clock,
  HandCoins,
  Info,
  Landmark,
  Loader2,
  Lock,
  Minus,
  Package,
  PauseCircle,
  Pencil,
  Percent,
  Play,
  Plus,
  ReceiptText,
  ScanBarcode,
  Search,
  ShoppingCart,
  SplitSquareHorizontal,
  Star,
  StickyNote,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  BilleteraTransferencia,
  CarritoItem,
  CarritoPausado,
  ClienteInterno,
  ConfiguracionNegocio,
  MetodoPagoInterno,
  NotaMostrador,
  ProductoInterno,
  SesionCronometro,
  VentaInterna,
} from '../../types/pos';
import { BILLETERAS_TRANSFERENCIA, CATEGORIAS_PRODUCTO } from '../../data/candyfeSeed';
import { formatCOP } from '../../utils/formatters';
import {
  calculateCashChange,
  calculateCopyJobTotal,
  calculateDiscountAndRounding,
  calculateSaleTotals,
  calculateTimerCharge,
  formatTicketNumber,
  getComboAvailableStock,
  isStockLow,
  normalizeScanCode,
  parseCopyPageRanges,
  parseEditableUnitPrice,
  resolveVolumeUnitPrice,
} from '../../utils/posLogic';
import { verifyPinAgainstHash } from '../../utils/pinSecurity';
import { ProductoAvatar } from './ProductoAvatar';

interface PosCajaViewProps {
  config: ConfiguracionNegocio;
  productos: ProductoInterno[];
  productoFotos: Record<string, string>;
  clientes: ClienteInterno[];
  carrito: CarritoItem[];
  setCarrito: React.Dispatch<React.SetStateAction<CarritoItem[]>>;
  carritosPausados: CarritoPausado[];
  setCarritosPausados: React.Dispatch<React.SetStateAction<CarritoPausado[]>>;
  notasMostrador: NotaMostrador[];
  setNotasMostrador: React.Dispatch<React.SetStateAction<NotaMostrador[]>>;
  ultimoTicket?: VentaInterna | null;
  allowedPinHashes: string[];
  atendidoPor: string;
  onRegistrarVenta: (venta: VentaInterna) => void;
  onSaveCliente: (cli: ClienteInterno) => void;
  onVerUltimoTicket: () => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
  onOpenInventario: () => void;
}

export function PosCajaView({
  config,
  productos,
  productoFotos,
  clientes,
  carrito,
  setCarrito,
  carritosPausados,
  setCarritosPausados,
  notasMostrador,
  setNotasMostrador,
  ultimoTicket,
  allowedPinHashes,
  atendidoPor,
  onRegistrarVenta,
  onSaveCliente,
  onVerUltimoTicket,
  onNotify,
  onOpenInventario,
}: PosCajaViewProps) {
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState<string>('Todas');
  const [estadoFiltro, setEstadoFiltro] = useState<string>('Todos');
  const [orden, setOrden] = useState<'nombre' | 'precio' | 'stock' | 'urgencia'>('nombre');
  const [metodoPago, setMetodoPago] = useState<MetodoPagoInterno>('Efectivo');
  const [billeteraTransferencia, setBilleteraTransferencia] = useState<BilleteraTransferencia | ''>('');
  const [referenciaTransferencia, setReferenciaTransferencia] = useState('');
  const [transferenciaVerificada, setTransferenciaVerificada] = useState(false);

  // Pago Mixto bidireccional
  const [mixtoEfectivoStr, setMixtoEfectivoStr] = useState('');
  const [mixtoTransfStr, setMixtoTransfStr] = useState('');

  // Descuento puntual en Caja
  const [descuentoTipo, setDescuentoTipo] = useState<'cop' | 'pct'>('cop');
  const [descuentoValorStr, setDescuentoValorStr] = useState('');
  const [descuentoMotivo, setDescuentoMotivo] = useState('');
  const [showDescuentoBox, setShowDescuentoBox] = useState(false);

  const [clienteId, setClienteId] = useState<string>('');
  const [montoRecibidoStr, setMontoRecibidoStr] = useState<string>('');
  const [observaciones, setObservaciones] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const isSubmittingRef = useRef(false);

  // Modales auxiliares
  const [showLowStockModal, setShowLowStockModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [showConsultarModal, setShowConsultarModal] = useState(false);
  const [consultaQuery, setConsultaQuery] = useState('');
  const [showPausadosModal, setShowPausadosModal] = useState(false);
  const [showCopiasModal, setShowCopiasModal] = useState(false);
  const [copiasRangos, setCopiasRangos] = useState('');
  const [copiasJuegos, setCopiasJuegos] = useState('1');
  const [copiasDobleCara, setCopiasDobleCara] = useState(false);
  const [copiasTipo, setCopiasTipo] = useState<'IMP-BN-C' | 'IMP-BN-O' | 'IMP-COLOR' | 'MANUAL'>('IMP-BN-C');
  const [copiasTarifaManual, setCopiasTarifaManual] = useState('500');

  const [showNotasPanel, setShowNotasPanel] = useState(false);
  const [nuevaNotaTexto, setNuevaNotaTexto] = useState('');

  // Cronómetro opcional
  const [sesionesTimer, setSesionesTimer] = useState<SesionCronometro[]>([]);
  const [nowTick, setNowTick] = useState(Date.now());

  const [showLibreModal, setShowLibreModal] = useState(false);
  const [libreConcepto, setLibreConcepto] = useState('');
  const [librePrecio, setLibrePrecio] = useState('');
  const [libreCantidad, setLibreCantidad] = useState('1');
  const [showClientModal, setShowClientModal] = useState(false);
  const [clientModalTab, setClientModalTab] = useState<'seleccionar' | 'crear'>('seleccionar');
  const [clientSearch, setClientSearch] = useState('');
  const [newCliNombre, setNewCliNombre] = useState('');
  const [newCliDoc, setNewCliDoc] = useState('');
  const [newCliTel, setNewCliTel] = useState('');
  const [newCliCorreo, setNewCliCorreo] = useState('');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState('');

  // Modal PIN para exceso de descuento o cupo de fiado
  const [pinAuthModal, setPinAuthModal] = useState<{
    reason: string;
    onAuthorized: () => void;
  } | null>(null);
  const [pinAuthInput, setPinAuthInput] = useState('');
  const [pinAuthError, setPinAuthError] = useState('');

  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!config.habilitarCronometro || sesionesTimer.length === 0) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [config.habilitarCronometro, sesionesTimer.length]);

  const activeProducts = useMemo(() => productos.filter((p) => p.activo), [productos]);

  const favoritos = useMemo(
    () => activeProducts.filter((p) => p.favorito).slice(0, 12),
    [activeProducts]
  );

  const lowStockProducts = useMemo(
    () =>
      activeProducts.filter((p) =>
        isStockLow(
          p.esCombo ? getComboAvailableStock(p, productos) : p.stockActual,
          p.stockMinimo,
          p.esServicio
        )
      ),
    [activeProducts, productos]
  );

  const filteredProducts = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const list = activeProducts.filter((p) => {
      if (categoria !== 'Todas' && p.categoria !== categoria) return false;
      const effStock = p.esCombo ? getComboAvailableStock(p, productos) : p.stockActual;
      const isOut = !p.esServicio && effStock <= 0;
      const isLow = isStockLow(effStock, p.stockMinimo, p.esServicio);
      if (estadoFiltro === 'Disponibles' && isOut) return false;
      if (estadoFiltro === 'Bajo stock' && (!isLow || isOut)) return false;
      if (estadoFiltro === 'Agotados' && !isOut) return false;
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.codigoBarras.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (orden === 'precio') return a.precioVentaFinal - b.precioVentaFinal;
      if (orden === 'stock') return a.stockActual - b.stockActual;
      if (orden === 'urgencia') {
        const score = (p: ProductoInterno) => {
          const eff = p.esCombo ? getComboAvailableStock(p, productos) : p.stockActual;
          return p.esServicio
            ? 3
            : eff <= 0
              ? 0
              : isStockLow(eff, p.stockMinimo, p.esServicio)
                ? 1
                : 2;
        };
        return score(a) - score(b) || a.stockActual - b.stockActual;
      }
      return a.nombre.localeCompare(b.nombre, 'es');
    });
  }, [activeProducts, productos, busqueda, categoria, estadoFiltro, orden]);

  const baseTotals = useMemo(() => calculateSaleTotals(carrito), [carrito]);
  const discountCalc = useMemo(
    () =>
      calculateDiscountAndRounding({
        subtotal: baseTotals.totalPagar,
        descuentoTipo,
        descuentoValor: Number(descuentoValorStr) || 0,
        redondeoCop: config.redondeoCop || 0,
        topeDescuentoPct: config.topeDescuentoPct ?? 5,
        topeDescuentoCop: config.topeDescuentoCop ?? 1000,
      }),
    [
      baseTotals.totalPagar,
      descuentoTipo,
      descuentoValorStr,
      config.redondeoCop,
      config.topeDescuentoPct,
      config.topeDescuentoCop,
    ]
  );

  const totales = {
    itemCount: baseTotals.itemCount,
    totalUnits: baseTotals.totalUnits,
    subtotal: baseTotals.totalPagar,
    totalPagar: discountCalc.totalPagar,
  };

  const montoRecibidoNum = useMemo(() => {
    const cleaned = Number(montoRecibidoStr.replace(/[^\d]/g, ''));
    return Number.isFinite(cleaned) ? cleaned : 0;
  }, [montoRecibidoStr]);

  const cashCalc = useMemo(
    () => calculateCashChange(totales.totalPagar, montoRecibidoNum),
    [totales.totalPagar, montoRecibidoNum]
  );

  const mixtoEfectivoNum = Math.max(0, Math.round(Number(mixtoEfectivoStr) || 0));
  const mixtoTransfNum = Math.max(0, Math.round(Number(mixtoTransfStr) || 0));
  const mixtoSumOk =
    mixtoEfectivoNum > 0 &&
    mixtoTransfNum > 0 &&
    mixtoEfectivoNum + mixtoTransfNum === totales.totalPagar;

  const selectedClient = clientes.find((c) => c.id === clienteId) || null;
  const clientInitial = (
    (selectedClient?.nombre || 'Consumidor final / Mostrador').trim()[0] || 'C'
  ).toUpperCase();

  const fiadoExcedeCupo =
    metodoPago === 'Fiado' &&
    selectedClient !== null &&
    selectedClient.limiteFiado > 0 &&
    selectedClient.saldoFiado + totales.totalPagar > selectedClient.limiteFiado;

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter(
      (c) =>
        c.nombre.toLowerCase().includes(q) ||
        c.documento.toLowerCase().includes(q) ||
        c.telefono.toLowerCase().includes(q) ||
        (c.correo || '').toLowerCase().includes(q)
    );
  }, [clientes, clientSearch]);

  const consultaResults = useMemo(() => {
    const q = consultaQuery.trim().toLowerCase();
    if (!q) return activeProducts.slice(0, 8);
    const code = normalizeScanCode(q);
    return activeProducts
      .filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          normalizeScanCode(p.sku).includes(code) ||
          normalizeScanCode(p.codigoBarras).includes(code)
      )
      .slice(0, 12);
  }, [activeProducts, consultaQuery]);

  // Tarifas reales para calculadora de copias
  const copyUnitPrice = useMemo(() => {
    if (copiasTipo === 'MANUAL') return Math.max(0, Math.round(Number(copiasTarifaManual) || 0));
    const found = productos.find((p) => normalizeScanCode(p.sku) === copiasTipo);
    if (found) return found.precioVentaFinal;
    return copiasTipo === 'IMP-BN-C' ? 500 : 600;
  }, [copiasTipo, copiasTarifaManual, productos]);

  const parsedRanges = useMemo(() => parseCopyPageRanges(copiasRangos), [copiasRangos]);
  const copyCalc = useMemo(
    () =>
      calculateCopyJobTotal({
        paginas: parsedRanges.totalPaginas,
        juegos: Math.max(1, Math.floor(Number(copiasJuegos) || 1)),
        dobleCara: copiasDobleCara,
        precioPorCara: copyUnitPrice,
      }),
    [parsedRanges.totalPaginas, copiasJuegos, copiasDobleCara, copyUnitPrice]
  );

  const anyModalOpen =
    showLowStockModal ||
    showScannerModal ||
    showConsultarModal ||
    showPausadosModal ||
    showCopiasModal ||
    showLibreModal ||
    showClientModal ||
    Boolean(pinAuthModal);

  const handlePauseCurrentCart = () => {
    if (carrito.length === 0) {
      onNotify('info', 'No hay artículos en el carrito para pausar.');
      return;
    }
    const paused: CarritoPausado = {
      id: `pau-${Date.now()}`,
      etiqueta: selectedClient?.nombre || `Venta en espera #${carritosPausados.length + 1}`,
      fecha: new Date().toISOString(),
      clienteId: clienteId || undefined,
      observaciones: observaciones.trim() || undefined,
      items: carrito,
    };
    setCarritosPausados((prev) => [paused, ...prev]);
    setCarrito([]);
    setClienteId('');
    setObservaciones('');
    setDescuentoValorStr('');
    setDescuentoMotivo('');
    setMontoRecibidoStr('');
    onNotify('info', `Venta pausada: ${paused.etiqueta}`);
  };

  // Atajos de teclado F2/F3/F4/F8/F9 (ignorados dentro de modales)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (anyModalOpen) return;
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F3') {
        e.preventDefault();
        setConsultaQuery('');
        setShowConsultarModal(true);
      } else if (e.key === 'F4') {
        e.preventDefault();
        setLibreConcepto('');
        setLibrePrecio('');
        setLibreCantidad('1');
        setShowLibreModal(true);
      } else if (e.key === 'F8') {
        e.preventDefault();
        if (carrito.length > 0 && totales.totalPagar > 0) {
          setMetodoPago('Efectivo');
          setMontoRecibidoStr(String(totales.totalPagar));
          onNotify('info', `Efectivo exacto cargado: ${formatCOP(totales.totalPagar)}. Presiona Cobrar.`);
        }
      } else if (e.key === 'F9') {
        e.preventDefault();
        handlePauseCurrentCart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleRestorePausedCart = (paused: CarritoPausado) => {
    setCarrito(paused.items);
    setClienteId(paused.clienteId || '');
    setObservaciones(paused.observaciones || '');
    setCarritosPausados((prev) => prev.filter((x) => x.id !== paused.id));
    setShowPausadosModal(false);
    onNotify('success', `Venta recuperada: ${paused.etiqueta}`);
  };

  const handleCreateQuickClient = (e: React.FormEvent) => {
    e.preventDefault();
    const nombreLimpio = newCliNombre.trim();
    if (nombreLimpio.length < 2) {
      onNotify('error', 'Ingresa el Nombre o Razón Social del cliente.');
      return;
    }
    const correoLimpio = newCliCorreo.trim();
    if (correoLimpio && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoLimpio)) {
      onNotify('error', 'El correo electrónico no tiene un formato válido.');
      return;
    }

    const nuevo: ClienteInterno = {
      id: `cli-${Date.now()}`,
      nombre: nombreLimpio,
      documento: newCliDoc.trim(),
      telefono: newCliTel.trim(),
      correo: correoLimpio || undefined,
      direccion: '',
      saldoFiado: 0,
      limiteFiado: 200000,
      notasPedidos: '',
    };

    onSaveCliente(nuevo);
    setClienteId(nuevo.id);
    setNewCliNombre('');
    setNewCliDoc('');
    setNewCliTel('');
    setNewCliCorreo('');
    setClientSearch('');
    setShowClientModal(false);
  };

  const getQtyInCart = (productId: string) =>
    carrito.find((i) => i.productId === productId)?.cantidad || 0;

  const findProductById = (productId: string) =>
    productos.find((p) => p.id === productId);

  const addToCart = (product: ProductoInterno) => {
    const effStock = product.esCombo
      ? getComboAvailableStock(product, productos)
      : product.stockActual;
    if (!product.esServicio && effStock <= 0) {
      onNotify(
        'warning',
        product.esCombo
          ? `Faltan componentes en inventario para armar "${product.nombre}".`
          : `${product.nombre} está agotado. Registra una compra en Inventario.`
      );
      return;
    }

    setCarrito((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        const nextQty = existing.cantidad + 1;
        if (!product.esServicio && nextQty > effStock) {
          onNotify(
            'warning',
            `Solo quedan ${effStock} ${product.unidadVenta}(s) disponibles.`
          );
          return prev;
        }
        const vol = resolveVolumeUnitPrice(product, nextQty);
        return prev.map((i) =>
          i.productId === product.id
            ? {
                ...i,
                cantidad: nextQty,
                valorUnitario: i.precioManual ? i.valorUnitario : vol.unitPrice,
                esMayoristaAplicado: i.precioManual ? i.esMayoristaAplicado : vol.isWholesale,
              }
            : i
        );
      }
      const vol = resolveVolumeUnitPrice(product, 1);
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          nombre: product.nombre,
          unidadVenta: product.unidadVenta,
          cantidad: 1,
          valorUnitario: vol.unitPrice,
          precioBaseUnitario: product.precioVentaFinal,
          esMayoristaAplicado: vol.isWholesale,
          stockDisponible: product.esServicio ? 999999 : effStock,
          esServicio: Boolean(product.esServicio),
          precioVariable: Boolean(product.precioVariable),
          esCombo: product.esCombo,
          componentesCombo: product.componentesCombo,
          costoUnitarioSnapshot: product.esServicio ? 0 : product.costoUnitarioConIva,
        },
      ];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCarrito((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const prod = productos.find((p) => p.id === productId);
          const isService = Boolean(item.esServicio || prod?.esServicio);
          const maxStock = isService
            ? 999999
            : prod
              ? prod.esCombo
                ? getComboAvailableStock(prod, productos)
                : prod.stockActual
              : item.stockDisponible;
          const next = item.cantidad + delta;
          if (!isService && next > maxStock) {
            onNotify('warning', `Stock disponible máximo: ${maxStock}.`);
            return item;
          }
          if (prod && !item.precioManual) {
            const vol = resolveVolumeUnitPrice(prod, next);
            return {
              ...item,
              cantidad: next,
              valorUnitario: vol.unitPrice,
              esMayoristaAplicado: vol.isWholesale,
            };
          }
          return { ...item, cantidad: next };
        })
        .filter((item) => item.cantidad > 0)
    );
  };

  const applyCartUnitPrice = (productId: string, newPrice: number) => {
    const valid = parseEditableUnitPrice(String(newPrice));
    if (valid === null) {
      onNotify('error', 'El precio unitario debe ser un número entero mayor a $0.');
      return false;
    }
    setCarrito((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, valorUnitario: valid, precioManual: true, esMayoristaAplicado: false }
          : item
      )
    );
    return true;
  };

  const commitInlinePrice = (productId: string) => {
    const valid = parseEditableUnitPrice(editingPriceVal);
    if (valid === null) {
      onNotify('error', 'El precio unitario debe ser un número entero mayor a $0.');
      return;
    }
    setCarrito((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, valorUnitario: valid, precioManual: true, esMayoristaAplicado: false }
          : item
      )
    );
    setEditingPriceId(null);
    setEditingPriceVal('');
  };

  const removeFromCart = (productId: string) => {
    if (editingPriceId === productId) {
      setEditingPriceId(null);
      setEditingPriceVal('');
    }
    setCarrito((prev) => prev.filter((i) => i.productId !== productId));
  };

  const handleAddLibreItem = (e: React.FormEvent) => {
    e.preventDefault();
    const concepto = libreConcepto.trim();
    if (!concepto) {
      onNotify('error', 'Escribe el concepto o descripción del ítem.');
      return;
    }
    const precioValid = parseEditableUnitPrice(librePrecio);
    if (precioValid === null) {
      onNotify('error', 'Ingresa un precio final válido mayor a $0.');
      return;
    }
    const cantNum = Math.max(1, Math.floor(Number(libreCantidad) || 1));
    const libreId = `libre-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setCarrito((prev) => [
      ...prev,
      {
        productId: libreId,
        sku: 'LIBRE',
        nombre: concepto,
        unidadVenta: 'Varios',
        cantidad: cantNum,
        valorUnitario: precioValid,
        stockDisponible: 999999,
        esServicio: true,
        esItemLibre: true,
      },
    ]);
    setLibreConcepto('');
    setLibrePrecio('');
    setLibreCantidad('1');
    setShowLibreModal(false);
    onNotify('success', `Agregado: ${concepto}`);
  };

  const handleAddCopyJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedRanges.error || copyCalc.totalCop <= 0) {
      onNotify('error', parsedRanges.error || 'Ingresa páginas válidas para calcular las copias.');
      return;
    }
    const label =
      copiasTipo === 'MANUAL'
        ? 'Copias / Impresión'
        : productos.find((p) => normalizeScanCode(p.sku) === copiasTipo)?.nombre || copiasTipo;
    const desc = `${label} (${parsedRanges.totalPaginas} pág. × ${Math.max(1, Math.floor(Number(copiasJuegos) || 1))} jgo${copiasDobleCara ? ', doble cara' : ''})`;
    setCarrito((prev) => [
      ...prev,
      {
        productId: `libre-cop-${Date.now()}`,
        sku: copiasTipo === 'MANUAL' ? 'COPIAS' : copiasTipo,
        nombre: desc,
        unidadVenta: 'Trabajo',
        cantidad: 1,
        valorUnitario: copyCalc.totalCop,
        stockDisponible: 999999,
        esServicio: true,
        esItemLibre: true,
      },
    ]);
    setCopiasRangos('');
    setCopiasJuegos('1');
    setShowCopiasModal(false);
    onNotify('success', `Trabajo agregado: ${formatCOP(copyCalc.totalCop)}`);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && busqueda.trim()) {
      e.preventDefault();
      const normalized = normalizeScanCode(busqueda);
      const exactCode = activeProducts.find(
        (p) =>
          (p.codigoBarras && normalizeScanCode(p.codigoBarras) === normalized) ||
          (p.sku && normalizeScanCode(p.sku) === normalized)
      );
      if (exactCode) {
        addToCart(exactCode);
        setBusqueda('');
        return;
      }
      // Si parece escaneo (numérico o sin espacios largos) y no coincide, avisa sin agregar otro ítem
      if (/^\d{4,}$/.test(normalized)) {
        onNotify('warning', `Código "${busqueda.trim()}" no encontrado. No se agregó ningún artículo.`);
        return;
      }
      if (filteredProducts.length === 1) {
        addToCart(filteredProducts[0]);
        setBusqueda('');
      } else if (filteredProducts.length === 0) {
        onNotify('warning', `Sin coincidencias para "${busqueda.trim()}".`);
      }
    }
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeScanCode(barcodeInput);
    if (!code) return;
    const found = activeProducts.find(
      (p) =>
        (p.codigoBarras && normalizeScanCode(p.codigoBarras) === code) ||
        (p.sku && normalizeScanCode(p.sku) === code)
    );
    if (!found) {
      onNotify('error', `No se encontró ningún artículo con código "${barcodeInput.trim()}".`);
      return;
    }
    addToCart(found);
    setBarcodeInput('');
    setShowScannerModal(false);
    onNotify('success', `Escaneado: ${found.nombre}`);
  };

  const executeRegistrarVenta = async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setIsSaving(true);
    try {
      const nuevaVenta: VentaInterna = {
        id: `vta-${Date.now()}`,
        numeroTicket: config.consecutivoTicket,
        fecha: new Date().toISOString(),
        clienteId: selectedClient?.id,
        clienteNombre: selectedClient?.nombre || 'Consumidor final / Mostrador',
        clienteDocumento: selectedClient?.documento,
        metodoPago,
        billeteraTransferencia:
          (metodoPago === 'Transferencia' || metodoPago === 'Mixto') && billeteraTransferencia
            ? billeteraTransferencia
            : undefined,
        referenciaTransferencia:
          (metodoPago === 'Transferencia' || metodoPago === 'Mixto') &&
          referenciaTransferencia.trim()
            ? referenciaTransferencia.trim()
            : undefined,
        transferenciaVerificada:
          (metodoPago === 'Transferencia' || metodoPago === 'Mixto') && transferenciaVerificada
            ? true
            : undefined,
        montoEfectivo: metodoPago === 'Mixto' ? mixtoEfectivoNum : undefined,
        montoTransferencia: metodoPago === 'Mixto' ? mixtoTransfNum : undefined,
        items: carrito.map((i) => ({
          productId: i.productId,
          descripcion: i.nombre,
          cantidad: i.cantidad,
          valorUnitario: i.valorUnitario,
          subtotal: Math.round(i.cantidad * i.valorUnitario),
          esItemLibre: i.esItemLibre || undefined,
          costoUnitarioSnapshot: i.costoUnitarioSnapshot,
          esCombo: i.esCombo || undefined,
          componentesCombo: i.componentesCombo,
        })),
        subtotalBruto:
          discountCalc.descuentoCop > 0 || discountCalc.redondeoCop !== 0
            ? discountCalc.subtotal
            : undefined,
        descuentoTipo: discountCalc.descuentoCop > 0 ? descuentoTipo : undefined,
        descuentoValor:
          discountCalc.descuentoCop > 0 ? Number(descuentoValorStr) || 0 : undefined,
        descuentoCop: discountCalc.descuentoCop > 0 ? discountCalc.descuentoCop : undefined,
        descuentoMotivo:
          discountCalc.descuentoCop > 0 && descuentoMotivo.trim()
            ? descuentoMotivo.trim()
            : undefined,
        redondeoCop: discountCalc.redondeoCop !== 0 ? discountCalc.redondeoCop : undefined,
        totalPagar: totales.totalPagar,
        montoRecibido:
          metodoPago === 'Efectivo'
            ? montoRecibidoNum
            : metodoPago === 'Mixto'
              ? mixtoEfectivoNum
              : totales.totalPagar,
        vueltas: metodoPago === 'Efectivo' ? cashCalc.vueltas : 0,
        atendidoPor,
        observaciones: observaciones.trim() || undefined,
        estado: 'Registrada',
      };

      onRegistrarVenta(nuevaVenta);
      setCarrito([]);
      setMontoRecibidoStr('');
      setMixtoEfectivoStr('');
      setMixtoTransfStr('');
      setBilleteraTransferencia('');
      setReferenciaTransferencia('');
      setTransferenciaVerificada(false);
      setDescuentoValorStr('');
      setDescuentoMotivo('');
      setShowDescuentoBox(false);
      setObservaciones('');
      setMobileSheetOpen(false);
      searchRef.current?.focus();
    } finally {
      setIsSaving(false);
      window.setTimeout(() => {
        isSubmittingRef.current = false;
      }, 350);
    }
  };

  const handleCobrar = () => {
    if (isSubmittingRef.current || isSaving) return;
    if (carrito.length === 0) {
      onNotify('error', 'Agrega al menos un producto para registrar la venta.');
      return;
    }
    if (metodoPago === 'Fiado' && !selectedClient) {
      onNotify('error', 'Selecciona un cliente para registrar la venta fiada.');
      return;
    }
    if (metodoPago === 'Efectivo' && !cashCalc.suficiente) {
      onNotify('error', 'El efectivo recibido es menor al total a pagar.');
      return;
    }
    if (metodoPago === 'Mixto' && !mixtoSumOk) {
      onNotify(
        'error',
        `En pago Mixto, Efectivo y Transferencia deben ser mayores a $ 0 y sumar exactamente ${formatCOP(totales.totalPagar)}.`
      );
      return;
    }

    if (discountCalc.excedeTope) {
      setPinAuthInput('');
      setPinAuthError('');
      setPinAuthModal({
        reason: `El descuento de ${formatCOP(discountCalc.descuentoCop)} supera el tope permitido (${config.topeDescuentoPct ?? 5}% o ${formatCOP(config.topeDescuentoCop ?? 1000)}). Ingresa el PIN de Propietaria para autorizar.`,
        onAuthorized: () => {
          if (fiadoExcedeCupo) {
            setPinAuthInput('');
            setPinAuthError('');
            setPinAuthModal({
              reason: `Esta venta fiada supera el cupo máximo de ${selectedClient?.nombre} (${formatCOP(selectedClient?.limiteFiado || 0)}). Autoriza con PIN.`,
              onAuthorized: () => void executeRegistrarVenta(),
            });
          } else {
            void executeRegistrarVenta();
          }
        },
      });
      return;
    }

    if (fiadoExcedeCupo) {
      setPinAuthInput('');
      setPinAuthError('');
      setPinAuthModal({
        reason: `Esta venta fiada supera el cupo máximo de ${selectedClient?.nombre} (${formatCOP(selectedClient?.limiteFiado || 0)}). Ingresa el PIN de Propietaria para autorizar.`,
        onAuthorized: () => void executeRegistrarVenta(),
      });
      return;
    }

    void executeRegistrarVenta();
  };

  const handleConfirmPinAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinAuthModal) return;
    if (!/^\d{4}$/.test(pinAuthInput)) {
      setPinAuthError('Ingresa un PIN numérico de 4 dígitos.');
      return;
    }
    if (allowedPinHashes.length === 0) {
      // Si no hay PIN configurado aún, autoriza con aviso
      const fn = pinAuthModal.onAuthorized;
      setPinAuthModal(null);
      fn();
      return;
    }
    let valid = false;
    for (const h of allowedPinHashes) {
      if (await verifyPinAgainstHash(pinAuthInput, h)) {
        valid = true;
        break;
      }
    }
    if (!valid) {
      setPinAuthInput('');
      setPinAuthError('PIN de Propietaria incorrecto.');
      return;
    }
    const fn = pinAuthModal.onAuthorized;
    setPinAuthModal(null);
    fn();
  };

  const handleAddNota = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = nuevaNotaTexto.trim();
    if (!txt) return;
    setNotasMostrador((prev) => [
      { id: `nota-${Date.now()}`, texto: txt, hecho: false, creadoEn: new Date().toISOString() },
      ...prev,
    ]);
    setNuevaNotaTexto('');
  };

  const checkoutPanel = (
    <div className="flex flex-col h-full bg-white overflow-hidden">
      {/* Zona 1: Encabezado + Cliente */}
      <div className="shrink-0 px-3 py-2 border-b border-slate-200 space-y-2 bg-white">
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[#0A2540] flex items-center gap-1.5 leading-tight">
              <span>Venta actual</span>
              <span
                data-testid="pos-cart-count"
                className="px-1.5 py-0.5 rounded-md bg-[#EAF1FF] text-[#1E5EFF] text-xs font-extrabold tabular-nums"
              >
                ({totales.itemCount})
              </span>
            </h2>
            <p className="text-[11px] font-medium text-[#5B6770] tabular-nums">
              {totales.totalUnits} und · {formatTicketNumber(config.consecutivoTicket)}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handlePauseCurrentCart}
              title="Pausar venta actual (F9)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[#0A2540] text-[11px] font-bold"
            >
              <PauseCircle size={12} />
              <span className="hidden sm:inline">Pausar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLibreConcepto('');
                setLibrePrecio('');
                setLibreCantidad('1');
                setShowLibreModal(true);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-[11px] font-bold whitespace-nowrap"
            >
              <Plus size={12} />
              <span>Varios</span>
            </button>
            {carrito.length > 0 && (
              <button
                type="button"
                onClick={() => setCarrito([])}
                className="text-xs font-bold text-[#B42318] hover:underline px-1.5 py-1 rounded-lg hover:bg-[#FEF3F2]"
              >
                Vaciar
              </button>
            )}
            {mobileSheetOpen && (
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Cerrar panel de cobro"
                className="lg:hidden p-1.5 rounded-xl border border-slate-200 text-[#0A2540]"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Customer block */}
        <div className="flex items-center gap-2 p-2 rounded-xl bg-[#F7F9FC] border border-slate-200">
          <div className="w-8 h-8 rounded-full bg-[#EAF1FF] text-[#1E5EFF] font-extrabold text-xs flex items-center justify-center shrink-0">
            {clientInitial}
          </div>
          <button
            type="button"
            onClick={() => {
              setClientModalTab('seleccionar');
              setShowClientModal(true);
            }}
            data-testid="pos-client-trigger"
            className="flex-1 min-w-0 text-left hover:opacity-85"
          >
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#5B6770]">
              Cliente
            </span>
            <span className="block text-xs font-bold text-[#0A2540] truncate">
              {selectedClient ? selectedClient.nombre : 'Consumidor final / Mostrador'}
            </span>
          </button>
          <div className="flex items-center gap-1 shrink-0">
            {selectedClient && (
              <button
                type="button"
                onClick={() => setClienteId('')}
                aria-label="Restablecer a Consumidor final"
                className="p-1 rounded-lg hover:bg-slate-200 text-[#5B6770]"
              >
                <X size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setClientModalTab('crear');
                setShowClientModal(true);
              }}
              aria-label="Crear nuevo cliente"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-[11px] font-bold"
            >
              <UserPlus size={12} />
              <span>Nuevo</span>
            </button>
          </div>
        </div>
      </div>

      {/* Zona 2: Lista de productos */}
      <div
        data-testid="pos-cart-list"
        className="flex-1 overflow-y-auto min-h-0 p-2 bg-[#F7F9FC] candyfe-scroll-blue space-y-1.5"
      >
        {carrito.length === 0 ? (
          <div className="h-full min-h-[110px] flex flex-col items-center justify-center text-center p-4 border border-dashed border-slate-300 rounded-xl bg-white">
            <div className="w-9 h-9 rounded-full bg-[#EAF1FF] flex items-center justify-center mb-1.5">
              <ShoppingCart size={18} className="text-[#1E5EFF]" />
            </div>
            <p className="text-xs font-bold text-[#0A2540]">Sin artículos en esta venta</p>
            <p className="text-[11px] text-[#5B6770] mt-0.5 max-w-[220px]">
              Toca <strong>Agregar +</strong>, escanea un código o pulsa <strong>F4</strong> para ítem libre.
            </p>
          </div>
        ) : (
          carrito.map((item) => {
            const subtotal = Math.round(item.cantidad * item.valorUnitario);
            const product = findProductById(item.productId);
            const avatarProd = product || {
              id: item.productId,
              sku: item.sku,
              nombre: item.nombre,
              categoria: 'Miscelánea' as const,
              esServicio: item.esServicio,
            };
            return (
              <div
                key={item.productId}
                className="bg-white rounded-xl border border-slate-200 p-2 shadow-xs space-y-1.5"
              >
                <div className="flex items-start gap-2">
                  <div className="w-9 h-9 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-[#F7F9FC]">
                    <ProductoAvatar
                      producto={avatarProd}
                      fotosMap={productoFotos}
                      variant="thumb"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-[#0A2540] leading-snug line-clamp-2">
                      {item.nombre}
                      {item.esItemLibre && (
                        <span className="ml-1 inline-block px-1 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-bold">
                          Libre
                        </span>
                      )}
                      {item.esMayoristaAplicado && (
                        <span className="ml-1 inline-block px-1 py-0.5 rounded bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] text-[9px] font-bold">
                          Mayorista
                        </span>
                      )}
                    </p>
                    {editingPriceId === item.productId ? (
                      <div className="mt-1 flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          autoFocus
                          value={editingPriceVal}
                          onChange={(e) => setEditingPriceVal(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitInlinePrice(item.productId);
                            } else if (e.key === 'Escape') {
                              setEditingPriceId(null);
                              setEditingPriceVal('');
                            }
                          }}
                          className="w-24 h-7 px-2 rounded-md border border-[#1E5EFF] bg-white text-xs font-bold tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => commitInlinePrice(item.productId)}
                          className="h-7 px-2 rounded-md bg-[#1E5EFF] text-white"
                        >
                          <Check size={12} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPriceId(item.productId);
                          setEditingPriceVal(String(item.valorUnitario));
                        }}
                        className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E5EFF] hover:underline tabular-nums"
                      >
                        <span>{formatCOP(item.valorUnitario)} c/u</span>
                        <Pencil size={10} />
                      </button>
                    )}

                    {(item.precioVariable || product?.precioVariable) && (
                      <div className="mt-1 flex items-center gap-1 flex-wrap">
                        {[600, 800, 1000].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => applyCartUnitPrice(item.productId, preset)}
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold tabular-nums ${
                              item.valorUnitario === preset
                                ? 'bg-[#1E5EFF] border-[#1E5EFF] text-white'
                                : 'bg-[#EAF1FF] border-[#DCE6FA] text-[#1E5EFF]'
                            }`}
                          >
                            {formatCOP(preset)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.productId)}
                    aria-label={`Quitar ${item.nombre}`}
                    className="w-7 h-7 rounded-lg text-[#B42318] hover:bg-[#FEF3F2] flex items-center justify-center shrink-0"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.productId, -1)}
                      className="w-7 h-7 rounded-lg border border-slate-300 bg-[#F7F9FC] hover:bg-slate-200 flex items-center justify-center"
                    >
                      <Minus size={13} />
                    </button>
                    <span className="min-w-[24px] text-center text-xs font-extrabold tabular-nums">
                      {item.cantidad}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.productId, 1)}
                      className="w-7 h-7 rounded-lg border border-slate-300 bg-[#F7F9FC] hover:bg-slate-200 flex items-center justify-center"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                  <p className="text-sm font-extrabold text-[#0A2540] tabular-nums">
                    {formatCOP(subtotal)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Zona 3: Cobro */}
      <div className="shrink-0 bg-white border-t border-slate-200 px-3 py-2 space-y-2 max-h-[58vh] overflow-y-auto">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#1B1F24]">Total a pagar</p>
            <p className="text-[10px] text-[#5B6770]">
              No responsable de IVA
              {discountCalc.descuentoCop > 0 ? ` · Desc. -${formatCOP(discountCalc.descuentoCop)}` : ''}
              {discountCalc.redondeoCop !== 0 ? ` · Red. ${formatCOP(discountCalc.redondeoCop)}` : ''}
            </p>
          </div>
          <p
            data-testid="pos-total-pagar"
            className="text-2xl leading-none font-extrabold text-[#1E5EFF] tabular-nums"
          >
            {formatCOP(totales.totalPagar)}
          </p>
        </div>

        {/* Descuento + Nota del ticket */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowDescuentoBox((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold ${
              discountCalc.descuentoCop > 0
                ? 'bg-amber-50 border-amber-300 text-amber-800'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            <Percent size={11} />
            <span>Descuento</span>
          </button>
          <input
            type="text"
            maxLength={120}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Nota del ticket (opcional)…"
            aria-label="Nota del ticket"
            className="flex-1 min-w-0 h-7 px-2 rounded-lg border border-slate-200 bg-[#F7F9FC] text-[11px] focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
          />
        </div>

        {showDescuentoBox && (
          <div className="rounded-lg bg-amber-50/70 border border-amber-200 p-2 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-1.5">
              <div className="inline-flex rounded border border-amber-300 overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => setDescuentoTipo('cop')}
                  className={`px-2 py-1 font-bold ${descuentoTipo === 'cop' ? 'bg-[#1E5EFF] text-white' : 'text-slate-700'}`}
                >
                  $
                </button>
                <button
                  type="button"
                  onClick={() => setDescuentoTipo('pct')}
                  className={`px-2 py-1 font-bold ${descuentoTipo === 'pct' ? 'bg-[#1E5EFF] text-white' : 'text-slate-700'}`}
                >
                  %
                </button>
              </div>
              <input
                type="number"
                min={0}
                value={descuentoValorStr}
                onChange={(e) => setDescuentoValorStr(e.target.value)}
                placeholder={descuentoTipo === 'pct' ? 'Ej: 5' : 'Ej: 500'}
                className="w-20 h-7 px-2 rounded border border-amber-300 bg-white text-right font-bold tabular-nums"
              />
              <input
                type="text"
                value={descuentoMotivo}
                onChange={(e) => setDescuentoMotivo(e.target.value)}
                placeholder="Motivo (ej. cliente frecuente)"
                className="flex-1 min-w-0 h-7 px-2 rounded border border-amber-300 bg-white"
              />
            </div>
            {discountCalc.excedeTope && (
              <p className="text-[10px] font-bold text-[#B42318]">
                Supera el tope ({config.topeDescuentoPct ?? 5}% / {formatCOP(config.topeDescuentoCop ?? 1000)}). Pedirá PIN al cobrar.
              </p>
            )}
          </div>
        )}

        {/* 4 Payment Methods: Efectivo, Transferencia, Mixto, Fiado */}
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              { id: 'Efectivo', label: 'Efectivo', icon: Banknote },
              { id: 'Transferencia', label: 'Transf.', icon: Landmark },
              { id: 'Mixto', label: 'Mixto', icon: SplitSquareHorizontal },
              { id: 'Fiado', label: 'Fiado', icon: HandCoins },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            const selected = metodoPago === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMetodoPago(m.id);
                  if (m.id === 'Mixto' && totales.totalPagar > 0 && !mixtoEfectivoStr && !mixtoTransfStr) {
                    const half = Math.floor(totales.totalPagar / 2);
                    setMixtoEfectivoStr(String(half));
                    setMixtoTransfStr(String(totales.totalPagar - half));
                  }
                }}
                className={`min-h-[36px] px-1 py-1 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF]'
                    : 'bg-white border-slate-200 text-[#5B6770] hover:bg-slate-50'
                }`}
              >
                <Icon size={13} className="shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {metodoPago === 'Efectivo' && (
          <div className="rounded-xl bg-[#F7F9FC] border border-slate-200 p-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="efectivo-recibido-input" className="text-xs font-bold text-[#1B1F24] whitespace-nowrap">
                Recibido (COP)
              </label>
              <input
                id="efectivo-recibido-input"
                type="number"
                min={0}
                value={montoRecibidoStr}
                onChange={(e) => setMontoRecibidoStr(e.target.value)}
                placeholder={String(totales.totalPagar || 0)}
                className="w-36 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-right text-sm font-extrabold text-[#0A2540] tabular-nums"
              />
            </div>

            {totales.totalPagar > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setMontoRecibidoStr(String(totales.totalPagar))}
                  className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:border-[#1E5EFF] text-[10px] font-bold text-[#0A2540]"
                >
                  Exacto
                </button>
                {[10000, 20000, 50000, 100000].map((billete) => (
                  <button
                    key={billete}
                    type="button"
                    onClick={() => setMontoRecibidoStr(String(billete))}
                    className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:border-[#1E5EFF] text-[10px] font-bold text-[#0A2540] tabular-nums"
                  >
                    {formatCOP(billete)}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-0.5 border-t border-slate-200">
              <span className="text-xs font-bold text-[#5B6770]">Vueltas:</span>
              <span
                className={
                  cashCalc.suficiente
                    ? 'text-[#027A48] text-lg font-extrabold tabular-nums'
                    : 'text-[#B42318] text-xs font-bold tabular-nums'
                }
              >
                {cashCalc.suficiente
                  ? formatCOP(cashCalc.vueltas)
                  : `Faltan ${formatCOP(cashCalc.faltante)}`}
              </span>
            </div>
          </div>
        )}

        {(metodoPago === 'Transferencia' || metodoPago === 'Mixto') && (
          <div className="rounded-xl bg-[#F7F9FC] border border-slate-200 p-2 space-y-1.5">
            {metodoPago === 'Mixto' && (
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <label className="block font-semibold text-slate-700 mb-0.5">Efectivo</label>
                  <input
                    type="number"
                    min={1}
                    value={mixtoEfectivoStr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMixtoEfectivoStr(val);
                      const num = Math.max(0, Math.round(Number(val) || 0));
                      setMixtoTransfStr(String(Math.max(0, totales.totalPagar - num)));
                    }}
                    className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-right font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-0.5">Transferencia</label>
                  <input
                    type="number"
                    min={1}
                    value={mixtoTransfStr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setMixtoTransfStr(val);
                      const num = Math.max(0, Math.round(Number(val) || 0));
                      setMixtoEfectivoStr(String(Math.max(0, totales.totalPagar - num)));
                    }}
                    className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-right font-bold tabular-nums"
                  />
                </div>
                {!mixtoSumOk && (
                  <p className="col-span-2 text-[10px] font-bold text-[#B42318]">
                    Ambos valores deben ser &gt; $ 0 y sumar {formatCOP(totales.totalPagar)}.
                  </p>
                )}
              </div>
            )}
            <div className="flex items-center gap-1 flex-wrap">
              {BILLETERAS_TRANSFERENCIA.map((b) => {
                const active = billeteraTransferencia === b;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBilleteraTransferencia(active ? '' : b)}
                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${
                      active
                        ? 'bg-[#1E5EFF] border-[#1E5EFF] text-white'
                        : 'bg-white border-slate-200 text-[#0A2540]'
                    }`}
                  >
                    {b}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              maxLength={60}
              value={referenciaTransferencia}
              onChange={(e) => setReferenciaTransferencia(e.target.value)}
              placeholder="Referencia / nombre (opcional)"
              className="w-full h-7 px-2 rounded-lg border border-slate-200 bg-white text-[11px]"
            />
            <label className="flex items-center gap-1.5 text-[10px] font-semibold text-[#0A2540] cursor-pointer">
              <input
                type="checkbox"
                checked={transferenciaVerificada}
                onChange={(e) => setTransferenciaVerificada(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#1E5EFF]"
              />
              <span>Verificado en app bancaria / Nequi (opcional)</span>
            </label>
          </div>
        )}

        {metodoPago === 'Fiado' && (
          <div className={`rounded-xl border p-2 text-[11px] ${fiadoExcedeCupo ? 'border-[#FDA29B] bg-[#FEF3F2] text-[#B42318]' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
            {selectedClient ? (
              <p>
                Saldo actual: <strong className="tabular-nums">{formatCOP(selectedClient.saldoFiado)}</strong> / Cupo:{' '}
                <strong className="tabular-nums">{formatCOP(selectedClient.limiteFiado)}</strong>.
                {fiadoExcedeCupo && ' Excede el cupo (pedirá PIN al cobrar).'}
              </p>
            ) : (
              <p className="font-semibold">Selecciona un cliente arriba para anotar el fiado.</p>
            )}
          </div>
        )}

        {/* Aviso obligatorio RUT código 49 */}
        <div
          role="note"
          className="rounded-xl border border-[#DCE6FA] bg-[#EAF1FF]/70 px-2.5 py-1.5 text-[10px] leading-snug text-[#0A2540] flex items-start gap-1.5"
        >
          <Info size={13} className="text-[#1E5EFF] shrink-0 mt-0.5" />
          <p>{config.alertaDocumentoSoporte}</p>
        </div>

        <button
          type="button"
          onClick={handleCobrar}
          disabled={isSaving || carrito.length === 0}
          className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm whitespace-nowrap"
        >
          {isSaving ? (
            <Loader2 size={16} className="animate-spin shrink-0" />
          ) : (
            <ReceiptText size={16} className="shrink-0" />
          )}
          <span>{isSaving ? 'Registrando...' : 'Registrar venta y generar recibo'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 w-full lg:h-[calc(100vh-56px)] lg:overflow-hidden">
      {/* Left: Catalog */}
      <section
        aria-label="Catálogo de artículos"
        className="lg:col-span-7 xl:col-span-8 min-w-0 flex flex-col lg:h-full lg:overflow-hidden bg-[#F7F9FC]"
      >
        <div className="bg-white border-b border-slate-200 px-3 lg:px-4 py-2 space-y-2 shrink-0">
          {/* Quick toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowLowStockModal(true)}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-[11px] font-bold whitespace-nowrap"
              >
                <AlertTriangle size={13} className="text-[#D97706]" />
                <span>Stock bajo ({lowStockProducts.length})</span>
              </button>

              {carritosPausados.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPausadosModal(true)}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-[#EAF1FF] border border-[#1E5EFF] text-[#1E5EFF] text-[11px] font-bold whitespace-nowrap"
                >
                  <PauseCircle size={13} />
                  <span>En espera ({carritosPausados.length})</span>
                </button>
              )}

              {ultimoTicket && (
                <button
                  type="button"
                  onClick={onVerUltimoTicket}
                  className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#1E5EFF] text-[11px] font-bold text-[#0A2540] whitespace-nowrap"
                >
                  <ReceiptText size={13} className="text-[#1E5EFF]" />
                  <span>Último ticket</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setConsultaQuery('');
                  setShowConsultarModal(true);
                }}
                className="inline-flex items-center gap-1 h-8 px-2 rounded-xl border border-slate-300 bg-white hover:border-[#1E5EFF] text-[11px] font-bold text-[#0A2540]"
              >
                <Search size={13} className="text-[#1E5EFF]" />
                <span className="hidden sm:inline">Precio</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCopiasModal(true)}
                className="inline-flex items-center gap-1 h-8 px-2 rounded-xl border border-slate-300 bg-white hover:border-[#1E5EFF] text-[11px] font-bold text-[#0A2540]"
              >
                <Calculator size={13} className="text-[#1E5EFF]" />
                <span className="hidden sm:inline">Copias</span>
              </button>
              <button
                type="button"
                onClick={() => setShowScannerModal(true)}
                className="inline-flex items-center gap-1 h-8 px-2 rounded-xl border border-slate-300 bg-white hover:border-[#1E5EFF] text-[11px] font-bold text-[#0A2540]"
              >
                <ScanBarcode size={13} className="text-[#1E5EFF]" />
                <span className="hidden sm:inline">Escanear</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNotasPanel((v) => !v)}
                className={`inline-flex items-center gap-1 h-8 px-2 rounded-xl border text-[11px] font-bold ${
                  showNotasPanel
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'border-slate-300 bg-white text-[#0A2540]'
                }`}
              >
                <StickyNote size={13} />
                <span>{notasMostrador.filter((n) => !n.hecho).length || ''}</span>
              </button>
              <select
                aria-label="Ordenar productos disponibles"
                value={orden}
                onChange={(e) => setOrden(e.target.value as typeof orden)}
                className="h-8 px-2 rounded-xl border border-slate-300 bg-white text-[11px] font-bold text-[#1B1F24]"
              >
                <option value="nombre">Nombre</option>
                <option value="precio">Menor precio</option>
                <option value="stock">Menor stock</option>
                <option value="urgencia">Urgencia</option>
              </select>
            </div>
          </div>

          {/* Search input */}
          <div className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6770]" />
            <input
              ref={searchRef}
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Buscar producto o escanear código + Enter (F2)…"
              className="w-full pl-9 pr-3 py-1.5 text-sm font-medium text-[#0A2540] placeholder:text-[#5B6770] rounded-xl border border-slate-300 bg-[#F7F9FC] focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
            />
          </div>

          {/* Favoritos rápidos */}
          {favoritos.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <Star size={12} className="text-amber-500 shrink-0" />
              {favoritos.map((fav) => (
                <button
                  key={fav.id}
                  type="button"
                  onClick={() => addToCart(fav)}
                  className="px-2 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#0A2540] text-[10px] font-bold whitespace-nowrap shrink-0"
                >
                  {fav.nombre} · {formatCOP(fav.precioVentaFinal)}
                </button>
              ))}
            </div>
          )}

          {/* Post-it mini panel */}
          {showNotasPanel && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 space-y-2 text-xs">
              <form onSubmit={handleAddNota} className="flex gap-1.5">
                <input
                  type="text"
                  value={nuevaNotaTexto}
                  onChange={(e) => setNuevaNotaTexto(e.target.value)}
                  placeholder="Anotar pendiente del mostrador…"
                  className="flex-1 h-7 px-2 rounded-lg border border-amber-300 bg-white text-[11px]"
                />
                <button
                  type="submit"
                  className="px-2.5 h-7 rounded-lg bg-amber-600 text-white text-[11px] font-bold"
                >
                  + Nota
                </button>
              </form>
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {notasMostrador.length === 0 ? (
                  <p className="text-[11px] text-amber-800/80">Sin pendientes.</p>
                ) : (
                  notasMostrador.map((n) => (
                    <div key={n.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <label className="flex items-center gap-1.5 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={n.hecho}
                          onChange={() =>
                            setNotasMostrador((prev) =>
                              prev.map((x) => (x.id === n.id ? { ...x, hecho: !x.hecho } : x))
                            )
                          }
                        />
                        <span className={n.hecho ? 'line-through text-slate-400 truncate' : 'truncate'}>
                          {n.texto}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setNotasMostrador((prev) => prev.filter((x) => x.id !== n.id))}
                        className="text-amber-800 hover:text-[#B42318]"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Cronómetro opcional (PC / Internet) */}
          {config.habilitarCronometro && (
            <div className="rounded-xl bg-[#EAF1FF]/70 border border-[#DCE6FA] p-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 font-bold text-[#0A2540]">
                <Clock size={13} className="text-[#1E5EFF]" />
                <span>Cronómetro PC / Internet</span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {sesionesTimer.map((s) => {
                  const elapsed = (s.pausadoMs ?? 0) + (s.activo ? Math.max(0, nowTick - s.inicioMs) : 0);
                  const charge = calculateTimerCharge({
                    elapsedMs: elapsed,
                    tarifaHora: config.tarifaCronometroHora || 2000,
                    tarifaMinima: config.tarifaCronometroMinimo || 500,
                    redondeoCop: config.redondeoCop,
                  });
                  return (
                    <div
                      key={s.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-slate-200 tabular-nums"
                    >
                      <span className="font-bold">{s.puesto}</span>
                      <span>{charge.minutos}m</span>
                      <strong className="text-[#1E5EFF]">{formatCOP(charge.cobroCop)}</strong>
                      <button
                        type="button"
                        onClick={() => {
                          if (charge.cobroCop > 0) {
                            setCarrito((prev) => [
                              ...prev,
                              {
                                productId: `libre-pc-${Date.now()}`,
                                sku: 'PC',
                                nombre: `Tiempo ${s.puesto} (${charge.minutos} min)`,
                                unidadVenta: 'Servicio',
                                cantidad: 1,
                                valorUnitario: charge.cobroCop,
                                stockDisponible: 999999,
                                esServicio: true,
                                esItemLibre: true,
                              },
                            ]);
                          }
                          setSesionesTimer((prev) => prev.filter((x) => x.id !== s.id));
                        }}
                        className="px-1.5 py-0.5 rounded bg-[#027A48] text-white text-[10px] font-bold"
                      >
                        Cobrar
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    setSesionesTimer((prev) => [
                      ...prev,
                      {
                        id: `tm-${Date.now()}`,
                        puesto: `PC ${prev.length + 1}`,
                        inicioMs: Date.now(),
                        activo: true,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#1E5EFF] text-white font-bold"
                >
                  <Play size={10} />
                  <span>Iniciar PC</span>
                </button>
              </div>
            </div>
          )}

          {/* Category + Status filters */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setCategoria('Todas')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 ${
                  categoria === 'Todas'
                    ? 'bg-[#1E5EFF] text-white'
                    : 'bg-slate-100 text-[#1B1F24] hover:bg-slate-200'
                }`}
              >
                Todas
              </button>
              {CATEGORIAS_PRODUCTO.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoria(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 ${
                    categoria === cat
                      ? 'bg-[#1E5EFF] text-white'
                      : 'bg-slate-100 text-[#1B1F24] hover:bg-slate-200'
                  }`}
                >
                  {cat.split(' ')[0]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {['Todos', 'Disponibles', 'Bajo stock', 'Agotados'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setEstadoFiltro(st)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shrink-0 border ${
                    estadoFiltro === st
                      ? 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF]'
                      : 'bg-white border-slate-300 text-[#5B6770]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Tira discreta de atajos (oculta al imprimir) */}
          <p className="hidden md:flex items-center gap-2 text-[10px] text-[#5B6770] print:hidden no-print">
            <span><kbd className="font-mono font-bold text-[#0A2540]">F2</kbd> Buscar</span>
            <span>·</span>
            <span><kbd className="font-mono font-bold text-[#0A2540]">F3</kbd> Consultar precio</span>
            <span>·</span>
            <span><kbd className="font-mono font-bold text-[#0A2540]">F4</kbd> Varios / Libre</span>
            <span>·</span>
            <span><kbd className="font-mono font-bold text-[#0A2540]">F8</kbd> Efectivo exacto</span>
            <span>·</span>
            <span><kbd className="font-mono font-bold text-[#0A2540]">F9</kbd> Pausar venta</span>
          </p>
        </div>

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto candyfe-scroll-blue min-h-0 p-3 pb-24 lg:pb-4">
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
              <Package size={30} className="mx-auto text-[#5B6770]/60 mb-2" />
              <p className="text-base font-bold text-[#0A2540]">
                No encontramos productos con esos filtros
              </p>
              <button
                type="button"
                onClick={() => {
                  setBusqueda('');
                  setCategoria('Todas');
                  setEstadoFiltro('Todos');
                }}
                className="mt-3 px-4 py-2 rounded-xl bg-[#EAF1FF] text-[#1E5EFF] text-xs font-bold"
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5">
              {filteredProducts.map((p) => {
                const inCartQty = getQtyInCart(p.id);
                const isService = Boolean(p.esServicio);
                const effStock = p.esCombo ? getComboAvailableStock(p, productos) : p.stockActual;
                const isOut = !isService && effStock <= 0;
                const isLow = isStockLow(effStock, p.stockMinimo, p.esServicio);

                return (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-2.5 flex flex-col justify-between transition-all shadow-xs ${
                      isOut
                        ? 'bg-slate-100 border-slate-300'
                        : inCartQty > 0
                          ? 'bg-white border-[#1E5EFF] ring-1 ring-[#1E5EFF]/20'
                          : 'bg-white border-slate-200 hover:border-[#1E5EFF]/70 hover:shadow-sm'
                    }`}
                  >
                    <div>
                      <div className="relative w-full h-24 rounded-lg overflow-hidden bg-[#F7F9FC] border border-slate-100">
                        <ProductoAvatar
                          producto={p}
                          fotosMap={productoFotos}
                          variant="card"
                          muted={isOut}
                        />
                        {isOut && (
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#1B1F24] text-white text-[9px] font-extrabold">
                            AGOTADO
                          </span>
                        )}
                        {!isOut && inCartQty > 0 && (
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#1E5EFF] text-white text-[10px] font-extrabold tabular-nums">
                            {inCartQty}
                          </span>
                        )}
                        {p.esCombo && (
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#0A2540]/85 text-white text-[9px] font-bold">
                            Combo
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-[10px] font-semibold text-[#5B6770] truncate">
                        {p.categoria}
                      </p>
                      <h3
                        title={p.nombre}
                        className="mt-0.5 text-xs font-bold text-[#0A2540] leading-snug line-clamp-2 min-h-[34px]"
                      >
                        {p.nombre}
                      </h3>
                      <p className="mt-1 text-base leading-tight font-extrabold text-[#1E5EFF] tabular-nums">
                        {formatCOP(p.precioVentaFinal)}
                        {p.precioVariable ? (
                          <span className="ml-1 text-[9px] font-bold text-[#B54708]">var.</span>
                        ) : null}
                      </p>
                      {p.cantidadMinMayorista && p.precioMayorista ? (
                        <p className="text-[9.5px] font-semibold text-[#027A48] tabular-nums">
                          {p.cantidadMinMayorista}+ a {formatCOP(p.precioMayorista)}
                        </p>
                      ) : null}

                      <div className="mt-1">
                        {isService ? (
                          <span className="inline-flex px-1.5 py-0.5 rounded bg-[#EAF1FF] text-[#1E5EFF] text-[9.5px] font-bold">
                            Servicio
                          </span>
                        ) : isOut ? (
                          <span className="inline-flex px-1.5 py-0.5 rounded bg-slate-200 text-[#1B1F24] text-[9.5px] font-extrabold">
                            AGOTADO · 0
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex px-1.5 py-0.5 rounded bg-[#FEF3F2] text-[#B42318] text-[9.5px] font-bold tabular-nums">
                            Bajo: {effStock}
                          </span>
                        ) : (
                          <span className="inline-flex px-1.5 py-0.5 rounded bg-[#ECFDF3] text-[#027A48] text-[9.5px] font-bold tabular-nums">
                            Stock: {effStock}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => addToCart(p)}
                      className={`mt-2 w-full min-h-[36px] px-2 py-1 rounded-lg text-xs font-extrabold whitespace-nowrap ${
                        isOut
                          ? 'bg-slate-200 text-[#5B6770] cursor-not-allowed'
                          : 'bg-[#1E5EFF] hover:bg-[#164BE0] text-white'
                      }`}
                    >
                      {isOut ? 'AGOTADO' : 'Agregar +'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right Desktop Sticky Checkout Panel */}
      <aside className="hidden lg:block lg:col-span-5 xl:col-span-4 min-w-0 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] border-l border-slate-200 bg-white">
        {checkoutPanel}
      </aside>

      {/* Mobile Bottom Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg">
        <div>
          <p className="text-xs text-[#5B6770] tabular-nums">
            {totales.itemCount} art. · {totales.totalUnits} und
          </p>
          <p className="text-lg font-extrabold text-[#1E5EFF] tabular-nums">
            {formatCOP(totales.totalPagar)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="min-h-[42px] px-5 py-2 rounded-xl bg-[#1E5EFF] text-white text-sm font-extrabold"
        >
          Cobrar
        </button>
      </div>

      {mobileSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-[#0A2540]/50 flex flex-col justify-end">
          <div className="h-[92vh] bg-white rounded-t-2xl overflow-hidden shadow-2xl">
            {checkoutPanel}
          </div>
        </div>
      )}

      {/* Low Stock Modal */}
      {showLowStockModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-[#FFFBEB]">
              <h3 className="text-sm font-bold text-[#92400E]">
                Artículos por acabarse ({lowStockProducts.length})
              </h3>
              <button type="button" onClick={() => setShowLowStockModal(false)} className="p-1 text-[#92400E]">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
              {lowStockProducts.map((p) => (
                <div key={p.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-[#0A2540]">{p.nombre}</p>
                    <p className="text-[#B42318] tabular-nums">
                      Stock: {p.stockActual} / mín {p.stockMinimo}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowLowStockModal(false);
                      onOpenInventario();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#EAF1FF] text-[#1E5EFF] font-bold"
                  >
                    Reabastecer
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Scanner Modal */}
      {showScannerModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleBarcodeSubmit} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Escanear código de barras o SKU</h3>
              <button type="button" onClick={() => setShowScannerModal(false)}>
                <X size={17} />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Ej: 770123400001"
              className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowScannerModal(false)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">
                Cancelar
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">
                Buscar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Consultar Precio Modal (NO toca carrito) */}
      {showConsultarModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Consultar precio (sin agregar)</h3>
              <button type="button" onClick={() => setShowConsultarModal(false)}>
                <X size={17} />
              </button>
            </div>
            <div className="p-3 border-b border-slate-200">
              <input
                type="search"
                autoFocus
                value={consultaQuery}
                onChange={(e) => setConsultaQuery(e.target.value)}
                placeholder="Escanea o escribe el nombre/SKU…"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
              {consultaResults.map((p) => (
                <div key={p.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0A2540] truncate">{p.nombre}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {p.sku} · {p.esServicio ? 'Servicio' : `Stock: ${p.stockActual}`}
                    </p>
                  </div>
                  <p className="text-lg font-extrabold text-[#1E5EFF] tabular-nums shrink-0">
                    {formatCOP(p.precioVentaFinal)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Carritos Pausados Modal */}
      {showPausadosModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Ventas en espera ({carritosPausados.length})</h3>
              <button type="button" onClick={() => setShowPausadosModal(false)}>
                <X size={17} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
              {carritosPausados.map((p) => {
                const sum = calculateSaleTotals(p.items);
                return (
                  <div key={p.id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#0A2540] truncate">{p.etiqueta}</p>
                      <p className="text-slate-500 tabular-nums">
                        {sum.totalUnits} und · {formatCOP(sum.totalPagar)}
                      </p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleRestorePausedCart(p)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1E5EFF] text-white font-bold"
                      >
                        Retomar
                      </button>
                      <button
                        type="button"
                        onClick={() => setCarritosPausados((prev) => prev.filter((x) => x.id !== p.id))}
                        className="p-1.5 rounded-lg border border-slate-200 text-[#B42318]"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Calculadora Rápida de Copias */}
      {showCopiasModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddCopyJob} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Calculadora rápida de copias</h3>
              <button type="button" onClick={() => setShowCopiasModal(false)}>
                <X size={17} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Páginas o rangos (ej: 1-5, 14-47 o 20)
              </label>
              <input
                type="text"
                autoFocus
                required
                value={copiasRangos}
                onChange={(e) => setCopiasRangos(e.target.value)}
                placeholder="Ej: 1-5, 14-47"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 font-mono text-xs"
              />
              {parsedRanges.error && (
                <p className="text-[11px] text-[#B42318] mt-1">{parsedRanges.error}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tarifa</label>
                <select
                  value={copiasTipo}
                  onChange={(e) => setCopiasTipo(e.target.value as typeof copiasTipo)}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                >
                  <option value="IMP-BN-C">B/N Carta</option>
                  <option value="IMP-BN-O">B/N Oficio</option>
                  <option value="IMP-COLOR">Color</option>
                  <option value="MANUAL">Tarifa manual</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Juegos</label>
                <input
                  type="number"
                  min={1}
                  value={copiasJuegos}
                  onChange={(e) => setCopiasJuegos(e.target.value)}
                  className="w-full h-9 px-2 rounded-lg border border-slate-300 text-center font-bold tabular-nums"
                />
              </div>
            </div>
            {copiasTipo === 'MANUAL' && (
              <input
                type="number"
                min={1}
                value={copiasTarifaManual}
                onChange={(e) => setCopiasTarifaManual(e.target.value)}
                placeholder="Precio por cara COP"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-right font-bold tabular-nums"
              />
            )}
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={copiasDobleCara}
                onChange={(e) => setCopiasDobleCara(e.target.checked)}
              />
              <span>Doble cara</span>
            </label>
            <div className="rounded-lg bg-[#EAF1FF] p-2.5 text-xs space-y-0.5 tabular-nums">
              <p>Páginas / caras: <strong>{copyCalc.totalCaras}</strong> · Hojas físicas: <strong>{copyCalc.hojasFisicas}</strong></p>
              <p>Tarifa aplicada: <strong>{formatCOP(copyUnitPrice)}</strong> c/u</p>
              <p className="text-base font-extrabold text-[#1E5EFF]">Total: {formatCOP(copyCalc.totalCop)}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCopiasModal(false)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">
                Cancelar
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">
                Agregar al carrito
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cliente Modal */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0A2540]">Cliente de la venta</h3>
              <button type="button" onClick={() => setShowClientModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="px-4 pt-3">
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7F9FC] border border-slate-200 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setClientModalTab('seleccionar')}
                  className={`py-1.5 rounded-lg ${clientModalTab === 'seleccionar' ? 'bg-white text-[#1E5EFF]' : 'text-[#5B6770]'}`}
                >
                  Seleccionar
                </button>
                <button
                  type="button"
                  onClick={() => setClientModalTab('crear')}
                  className={`py-1.5 rounded-lg ${clientModalTab === 'crear' ? 'bg-white text-[#1E5EFF]' : 'text-[#5B6770]'}`}
                >
                  + Nuevo
                </button>
              </div>
            </div>
            {clientModalTab === 'seleccionar' ? (
              <div className="flex-1 flex flex-col min-h-0 p-4 space-y-2">
                <input
                  type="search"
                  autoFocus
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Buscar por nombre, doc. o teléfono…"
                  className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs"
                />
                <div className="flex-1 overflow-y-auto space-y-1.5 max-h-64">
                  <button
                    type="button"
                    onClick={() => {
                      setClienteId('');
                      setShowClientModal(false);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border text-xs font-bold ${
                      clienteId === '' ? 'bg-[#EAF1FF] border-[#1E5EFF]' : 'border-slate-200'
                    }`}
                  >
                    Consumidor final / Mostrador
                  </button>
                  {filteredClients.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setClienteId(c.id);
                        setShowClientModal(false);
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border text-xs ${
                        clienteId === c.id ? 'bg-[#EAF1FF] border-[#1E5EFF]' : 'border-slate-200'
                      }`}
                    >
                      <p className="font-bold text-[#0A2540]">{c.nombre}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Saldo: {formatCOP(c.saldoFiado)} / Cupo: {formatCOP(c.limiteFiado)}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateQuickClient} className="p-4 space-y-2.5 text-xs">
                <input type="text" required autoFocus value={newCliNombre} onChange={(e) => setNewCliNombre(e.target.value)} placeholder="Nombre / Razón Social *" className="w-full h-9 px-3 rounded-lg border border-slate-300" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" value={newCliDoc} onChange={(e) => setNewCliDoc(e.target.value)} placeholder="Cédula / NIT" className="h-9 px-3 rounded-lg border border-slate-300" />
                  <input type="tel" value={newCliTel} onChange={(e) => setNewCliTel(e.target.value)} placeholder="Teléfono" className="h-9 px-3 rounded-lg border border-slate-300" />
                </div>
                <input type="email" value={newCliCorreo} onChange={(e) => setNewCliCorreo(e.target.value)} placeholder="Correo (opcional)" className="w-full h-9 px-3 rounded-lg border border-slate-300" />
                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setShowClientModal(false)} className="px-3 py-1.5 rounded-lg border font-semibold">Cancelar</button>
                  <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#1E5EFF] text-white font-bold">Guardar</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Varios / Libre Modal */}
      {showLibreModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAddLibreItem} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Agregar ítem Varios / Libre</h3>
              <button type="button" onClick={() => setShowLibreModal(false)}>
                <X size={17} />
              </button>
            </div>
            <input type="text" required autoFocus value={libreConcepto} onChange={(e) => setLibreConcepto(e.target.value)} placeholder="Concepto / Descripción *" className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs" />
            <div className="grid grid-cols-3 gap-2">
              <input type="number" min={1} required value={librePrecio} onChange={(e) => setLibrePrecio(e.target.value)} placeholder="Precio COP *" className="col-span-2 h-9 px-3 rounded-lg border border-slate-300 text-right font-bold tabular-nums" />
              <input type="number" min={1} value={libreCantidad} onChange={(e) => setLibreCantidad(e.target.value)} className="h-9 px-2 rounded-lg border border-slate-300 text-center font-bold tabular-nums" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowLibreModal(false)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">Cancelar</button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">Agregar</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Autorización PIN (Descuento > tope / Fiado > cupo) */}
      {pinAuthModal && (
        <div className="fixed inset-0 z-[60] bg-[#0A2540]/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleConfirmPinAuth} className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm p-4 space-y-3 text-sm">
            <div className="flex items-center gap-2 text-[#B42318]">
              <Lock size={16} />
              <h3 className="text-sm font-bold text-[#0A2540]">Autorización con PIN</h3>
            </div>
            <p className="text-xs text-slate-600">{pinAuthModal.reason}</p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinAuthInput}
              onChange={(e) => {
                setPinAuthInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                setPinAuthError('');
              }}
              placeholder="••••"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-center text-lg font-bold tracking-[0.4em]"
            />
            {pinAuthError && <p className="text-xs font-bold text-[#B42318]">{pinAuthError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPinAuthModal(null)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">
                Cancelar
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-[#1E5EFF] text-white text-xs font-bold">
                Autorizar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
