import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Check,
  HandCoins,
  Info,
  Landmark,
  Loader2,
  Minus,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CarritoItem,
  ClienteInterno,
  ConfiguracionNegocio,
  MetodoPagoInterno,
  ProductoInterno,
  VentaInterna,
} from '../../types/pos';
import { CATEGORIAS_PRODUCTO } from '../../data/candyfeSeed';
import { formatCOP } from '../../utils/formatters';
import {
  calculateCashChange,
  calculateSaleTotals,
  formatTicketNumber,
  isStockLow,
  parseEditableUnitPrice,
} from '../../utils/posLogic';
import { ProductoAvatar } from './ProductoAvatar';

interface PosCajaViewProps {
  config: ConfiguracionNegocio;
  productos: ProductoInterno[];
  productoFotos: Record<string, string>;
  clientes: ClienteInterno[];
  carrito: CarritoItem[];
  setCarrito: React.Dispatch<React.SetStateAction<CarritoItem[]>>;
  atendidoPor: string;
  onRegistrarVenta: (venta: VentaInterna) => void;
  onSaveCliente: (cli: ClienteInterno) => void;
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
  atendidoPor,
  onRegistrarVenta,
  onSaveCliente,
  onNotify,
  onOpenInventario,
}: PosCajaViewProps) {
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState<string>('Todas');
  const [estadoFiltro, setEstadoFiltro] = useState<string>('Todos');
  const [orden, setOrden] = useState<'nombre' | 'precio' | 'stock' | 'urgencia'>('nombre');
  const [metodoPago, setMetodoPago] = useState<MetodoPagoInterno>('Efectivo');
  const [clienteId, setClienteId] = useState<string>('');
  const [montoRecibidoStr, setMontoRecibidoStr] = useState<string>('');
  const [observaciones, setObservaciones] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showLowStockModal, setShowLowStockModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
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
  const searchRef = useRef<HTMLInputElement | null>(null);

  const activeProducts = useMemo(() => productos.filter((p) => p.activo), [productos]);

  const lowStockProducts = useMemo(
    () => activeProducts.filter((p) => isStockLow(p.stockActual, p.stockMinimo, p.esServicio)),
    [activeProducts]
  );

  const filteredProducts = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const list = activeProducts.filter((p) => {
      if (categoria !== 'Todas' && p.categoria !== categoria) return false;
      const isOut = !p.esServicio && p.stockActual <= 0;
      const isLow = isStockLow(p.stockActual, p.stockMinimo, p.esServicio);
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
        const score = (p: ProductoInterno) =>
          p.esServicio
            ? 3
            : p.stockActual <= 0
              ? 0
              : isStockLow(p.stockActual, p.stockMinimo, p.esServicio)
                ? 1
                : 2;
        return score(a) - score(b) || a.stockActual - b.stockActual;
      }
      return a.nombre.localeCompare(b.nombre, 'es');
    });
  }, [activeProducts, busqueda, categoria, estadoFiltro, orden]);

  const totales = useMemo(() => calculateSaleTotals(carrito), [carrito]);
  const montoRecibidoNum = useMemo(() => {
    const cleaned = Number(montoRecibidoStr.replace(/[^\d]/g, ''));
    return Number.isFinite(cleaned) ? cleaned : 0;
  }, [montoRecibidoStr]);

  const cashCalc = useMemo(
    () => calculateCashChange(totales.totalPagar, montoRecibidoNum),
    [totales.totalPagar, montoRecibidoNum]
  );

  const selectedClient = clientes.find((c) => c.id === clienteId) || null;
  const clientInitial = ((selectedClient?.nombre || 'Consumidor final / Mostrador').trim()[0] || 'C').toUpperCase();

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
    if (!product.esServicio && product.stockActual <= 0) {
      onNotify('warning', `${product.nombre} está agotado. Registra una compra en Inventario.`);
      return;
    }

    setCarrito((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        if (!product.esServicio && existing.cantidad + 1 > product.stockActual) {
          onNotify('warning', `Solo quedan ${product.stockActual} ${product.unidadVenta}(s) disponibles.`);
          return prev;
        }
        return prev.map((i) =>
          i.productId === product.id ? { ...i, cantidad: i.cantidad + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          nombre: product.nombre,
          unidadVenta: product.unidadVenta,
          cantidad: 1,
          valorUnitario: product.precioVentaFinal,
          stockDisponible: product.esServicio ? 999999 : product.stockActual,
          esServicio: Boolean(product.esServicio),
          precioVariable: Boolean(product.precioVariable),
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
          const maxStock = isService ? 999999 : prod ? prod.stockActual : item.stockDisponible;
          const next = item.cantidad + delta;
          if (!isService && next > maxStock) {
            onNotify('warning', `Stock disponible máximo: ${maxStock}.`);
            return item;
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
      prev.map((item) => (item.productId === productId ? { ...item, valorUnitario: valid } : item))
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
      prev.map((item) => (item.productId === productId ? { ...item, valorUnitario: valid } : item))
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

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && busqueda.trim()) {
      e.preventDefault();
      const q = busqueda.trim().toLowerCase();
      const exactBarcode = activeProducts.find(
        (p) => p.codigoBarras.toLowerCase() === q || p.sku.toLowerCase() === q
      );
      const target = exactBarcode || filteredProducts[0];
      if (target) {
        addToCart(target);
        setBusqueda('');
      }
    }
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return;
    const found = activeProducts.find(
      (p) => p.codigoBarras.toLowerCase() === code || p.sku.toLowerCase() === code
    );
    if (!found) {
      onNotify('error', `No se encontró ningún artículo con código "${barcodeInput}".`);
      return;
    }
    addToCart(found);
    setBarcodeInput('');
    setShowScannerModal(false);
    onNotify('success', `Escaneado: ${found.nombre}`);
  };

  const handleCobrar = async () => {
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

    setIsSaving(true);
    let ticketAsignado = config.consecutivoTicket;
    try {
      const resp = await fetch('/api/ventas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numeroTicket: config.consecutivoTicket,
          clienteNombre: selectedClient?.nombre || 'Consumidor final / Mostrador',
          metodoPago,
          montoRecibido: metodoPago === 'Efectivo' ? montoRecibidoNum : totales.totalPagar,
          items: carrito.map((i) => ({
            productId: i.productId,
            descripcion: i.nombre,
            cantidad: i.cantidad,
            valorUnitario: i.valorUnitario,
          })),
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { numeroTicket?: number };
        if (data.numeroTicket) ticketAsignado = data.numeroTicket;
      }
    } catch {
      // Operación local continúa sin interrumpir el mostrador
    } finally {
      setIsSaving(false);
    }

    const nuevaVenta: VentaInterna = {
      id: `vta-${Date.now()}`,
      numeroTicket: ticketAsignado,
      fecha: new Date().toISOString(),
      clienteId: selectedClient?.id,
      clienteNombre: selectedClient?.nombre || 'Consumidor final / Mostrador',
      clienteDocumento: selectedClient?.documento,
      metodoPago,
      items: carrito.map((i) => ({
        productId: i.productId,
        descripcion: i.nombre,
        cantidad: i.cantidad,
        valorUnitario: i.valorUnitario,
        subtotal: Math.round(i.cantidad * i.valorUnitario),
      })),
      totalPagar: totales.totalPagar,
      montoRecibido: metodoPago === 'Efectivo' ? montoRecibidoNum : totales.totalPagar,
      vueltas: metodoPago === 'Efectivo' ? cashCalc.vueltas : 0,
      atendidoPor,
      observaciones: observaciones.trim() || undefined,
      estado: 'Registrada',
    };

    onRegistrarVenta(nuevaVenta);
    setCarrito([]);
    setMontoRecibidoStr('');
    setObservaciones('');
    setMobileSheetOpen(false);
    searchRef.current?.focus();
  };

  // Right Panel: 3 strict zones matching original CandyFe design
  const checkoutPanel = (
    <div className="flex flex-col h-full bg-white overflow-hidden">
      {/* Zona 1: Encabezado + Cliente (shrink-0) */}
      <div className="shrink-0 px-3 py-2.5 border-b border-slate-200 space-y-2 bg-white">
        <div className="flex items-center justify-between gap-2">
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
              {totales.totalUnits} unidad(es) · {formatTicketNumber(config.consecutivoTicket)}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {carrito.length > 0 && (
              <button
                type="button"
                onClick={() => setCarrito([])}
                className="text-xs font-bold text-[#B42318] hover:underline px-2 py-1 rounded-lg hover:bg-[#FEF3F2]"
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

        {/* Customer block: default Consumidor final / Mostrador + quick selector & create modal */}
        <div className="flex items-center gap-2.5 p-2 rounded-xl bg-[#F7F9FC] border border-slate-200">
          <div className="w-9 h-9 rounded-full bg-[#EAF1FF] text-[#1E5EFF] font-extrabold text-sm flex items-center justify-center shrink-0">
            {clientInitial}
          </div>
          <button
            type="button"
            onClick={() => {
              setClientModalTab('seleccionar');
              setShowClientModal(true);
            }}
            data-testid="pos-client-trigger"
            className="flex-1 min-w-0 text-left hover:opacity-85 transition-opacity"
          >
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#5B6770]">
              Cliente
            </span>
            <span className="block text-xs font-bold text-[#0A2540] truncate">
              {selectedClient ? selectedClient.nombre : 'Consumidor final / Mostrador'}
            </span>
            {selectedClient && (selectedClient.documento || selectedClient.telefono || selectedClient.correo) && (
              <span className="block text-[10px] text-[#5B6770] truncate">
                {[selectedClient.documento, selectedClient.telefono, selectedClient.correo]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {selectedClient && (
              <button
                type="button"
                onClick={() => setClienteId('')}
                title="Volver a Consumidor final / Mostrador"
                aria-label="Restablecer a Consumidor final / Mostrador"
                className="p-1.5 rounded-lg hover:bg-slate-200 text-[#5B6770]"
              >
                <X size={14} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setClientModalTab('crear');
                setShowClientModal(true);
              }}
              aria-label="Crear nuevo cliente"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-[11px] font-bold whitespace-nowrap transition-colors"
            >
              <UserPlus size={13} />
              <span>Nuevo</span>
            </button>
          </div>
        </div>
      </div>

      {/* Zona 2: Lista de productos con scroll (flex-1 min-h-0) */}
      <div
        data-testid="pos-cart-list"
        className="flex-1 overflow-y-auto min-h-0 p-2.5 bg-[#F7F9FC] candyfe-scroll-blue space-y-2"
      >
        {carrito.length === 0 ? (
          <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center p-4 border border-dashed border-slate-300 rounded-xl bg-white">
            <div className="w-10 h-10 rounded-full bg-[#EAF1FF] flex items-center justify-center mb-2">
              <ShoppingCart size={20} className="text-[#1E5EFF]" />
            </div>
            <p className="text-xs font-bold text-[#0A2540]">Sin artículos en esta venta</p>
            <p className="text-[11px] text-[#5B6770] mt-0.5 max-w-[220px]">
              Toca <strong>Agregar +</strong> en cualquier tarjeta o escanea un código de barras.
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
                className="bg-white rounded-xl border border-slate-200 p-2.5 shadow-xs space-y-1.5"
              >
                <div className="flex items-start gap-2">
                  <div className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-[#F7F9FC]">
                    <ProductoAvatar
                      producto={avatarProd}
                      fotosMap={productoFotos}
                      variant="thumb"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-[#0A2540] leading-snug line-clamp-2">
                      {item.nombre}
                    </p>
                    {editingPriceId === item.productId ? (
                      <div className="mt-1 flex items-center gap-1 flex-wrap">
                        <input
                          type="number"
                          min={1}
                          step={1}
                          autoFocus
                          aria-label={`Nuevo precio unitario de ${item.nombre}`}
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
                          className="w-24 h-7 px-2 rounded-md border border-[#1E5EFF] bg-white text-xs font-bold text-[#0A2540] tabular-nums focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitInlinePrice(item.productId)}
                          aria-label="Aplicar precio"
                          className="h-7 px-2 rounded-md bg-[#1E5EFF] text-white text-[11px] font-bold inline-flex items-center"
                        >
                          <Check size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPriceId(null);
                            setEditingPriceVal('');
                          }}
                          aria-label="Cancelar edición de precio"
                          className="h-7 px-1.5 rounded-md border border-slate-300 bg-white text-[#5B6770] text-[11px]"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPriceId(item.productId);
                          setEditingPriceVal(String(item.valorUnitario));
                        }}
                        title="Haz clic para editar el precio unitario"
                        className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-[#1E5EFF] hover:underline tabular-nums"
                      >
                        <span>{formatCOP(item.valorUnitario)} c/u</span>
                        <Pencil size={11} />
                        <span className="text-[#5B6770] font-normal">· {item.unidadVenta}</span>
                      </button>
                    )}

                    {(item.precioVariable || product?.precioVariable) && (
                      <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                        {[600, 800, 1000].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              applyCartUnitPrice(item.productId, preset);
                              if (editingPriceId === item.productId) {
                                setEditingPriceVal(String(preset));
                              }
                            }}
                            className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold tabular-nums transition-colors ${
                              item.valorUnitario === preset
                                ? 'bg-[#1E5EFF] border-[#1E5EFF] text-white'
                                : 'bg-[#EAF1FF] border-[#DCE6FA] text-[#1E5EFF] hover:bg-[#DCE6FA]'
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
                    className="w-8 h-8 rounded-lg text-[#B42318] hover:bg-[#FEF3F2] flex items-center justify-center shrink-0"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.productId, -1)}
                      aria-label={`Disminuir cantidad de ${item.nombre}`}
                      className="w-8 h-8 rounded-lg border border-slate-300 bg-[#F7F9FC] hover:bg-slate-200 text-[#0A2540] flex items-center justify-center transition-colors"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="min-w-[24px] text-center text-sm font-extrabold text-[#0A2540] tabular-nums">
                      {item.cantidad}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.productId, 1)}
                      aria-label={`Aumentar cantidad de ${item.nombre}`}
                      className="w-8 h-8 rounded-lg border border-slate-300 bg-[#F7F9FC] hover:bg-slate-200 text-[#0A2540] flex items-center justify-center transition-colors"
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  <p className="text-base font-extrabold text-[#0A2540] tabular-nums">
                    {formatCOP(subtotal)}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Zona 3: Cobro, método de pago, alerta RUT 49 y botón Registrar venta (shrink-0) */}
      <div className="shrink-0 bg-white border-t border-slate-200 px-3 py-2.5 space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#1B1F24]">Total a pagar</p>
            <p className="text-[10px] text-[#5B6770]">Valor final único · No responsable de IVA</p>
          </div>
          <p
            data-testid="pos-total-pagar"
            className="text-2xl leading-none font-extrabold text-[#1E5EFF] tabular-nums"
          >
            {formatCOP(totales.totalPagar)}
          </p>
        </div>

        {/* 3 Payment Methods */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'Efectivo', label: 'Efectivo', icon: Banknote },
              { id: 'Transferencia', label: 'Transferencia', icon: Landmark },
              { id: 'Fiado', label: 'Fiado', icon: HandCoins },
            ] as const
          ).map((m) => {
            const Icon = m.icon;
            const selected = metodoPago === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetodoPago(m.id)}
                className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  selected
                    ? 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF]'
                    : 'bg-white border-slate-200 text-[#5B6770] hover:bg-slate-50'
                }`}
              >
                <Icon size={15} className="shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {metodoPago === 'Efectivo' && (
          <div className="rounded-xl bg-[#F7F9FC] border border-slate-200 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="efectivo-recibido-input"
                className="text-xs font-bold text-[#1B1F24] whitespace-nowrap"
              >
                Recibido (COP)
              </label>
              <input
                id="efectivo-recibido-input"
                type="number"
                min={0}
                value={montoRecibidoStr}
                onChange={(e) => setMontoRecibidoStr(e.target.value)}
                placeholder={String(totales.totalPagar || 0)}
                className="w-40 h-9 px-3 rounded-lg border border-slate-300 bg-white text-right text-sm font-extrabold text-[#0A2540] tabular-nums focus:border-[#1E5EFF] focus:outline-none"
              />
            </div>

            {totales.totalPagar > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setMontoRecibidoStr(String(totales.totalPagar))}
                  className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#1E5EFF] text-[11px] font-semibold text-[#0A2540]"
                >
                  Exacto
                </button>
                {[10000, 20000, 50000].map((billete) => (
                  <button
                    key={billete}
                    type="button"
                    onClick={() => setMontoRecibidoStr(String(billete))}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#1E5EFF] text-[11px] font-semibold text-[#0A2540] tabular-nums"
                  >
                    {formatCOP(billete)}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between text-xs font-bold tabular-nums pt-0.5">
              <span className="text-[#5B6770]">Vueltas:</span>
              <span className={cashCalc.suficiente ? 'text-[#027A48] text-sm font-extrabold' : 'text-[#B42318]'}>
                {cashCalc.suficiente
                  ? formatCOP(cashCalc.vueltas)
                  : `Faltan ${formatCOP(cashCalc.faltante)}`}
              </span>
            </div>
          </div>
        )}

        {metodoPago === 'Fiado' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            {selectedClient ? (
              <p>
                Se sumará <strong>{formatCOP(totales.totalPagar)}</strong> al saldo fiado de{' '}
                <strong>{selectedClient.nombre}</strong> (saldo actual:{' '}
                <strong className="tabular-nums">{formatCOP(selectedClient.saldoFiado)}</strong>).
              </p>
            ) : (
              <p className="font-semibold">
                Selecciona arriba un cliente registrado para anotar esta venta fiada.
              </p>
            )}
          </div>
        )}

        {/* Aviso obligatorio RUT código 49 */}
        <div
          role="note"
          className="rounded-xl border border-[#DCE6FA] bg-[#EAF1FF]/70 px-3 py-2 text-[11px] leading-snug text-[#0A2540] flex items-start gap-2"
        >
          <Info size={14} className="text-[#1E5EFF] shrink-0 mt-0.5" />
          <p>{config.alertaDocumentoSoporte}</p>
        </div>

        {/* Botón principal estrictamente de control interno */}
        <button
          type="button"
          onClick={handleCobrar}
          disabled={isSaving || carrito.length === 0}
          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap"
        >
          {isSaving ? (
            <Loader2 size={17} className="animate-spin shrink-0" />
          ) : (
            <ReceiptText size={17} className="shrink-0" />
          )}
          <span>{isSaving ? 'Registrando...' : 'Registrar venta y generar recibo'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 w-full lg:h-[calc(100vh-56px)] lg:overflow-hidden">
      {/* Left: Catalog matching original CandyFe e-commerce grid */}
      <section
        aria-label="Catálogo de artículos"
        className="lg:col-span-7 xl:col-span-8 min-w-0 flex flex-col lg:h-full lg:overflow-hidden bg-[#F7F9FC]"
      >
        {/* Rich compact toolbar */}
        <div className="bg-white border-b border-slate-200 px-3 lg:px-4 py-2 space-y-2 shrink-0">
          {/* Top row: Ver productos por acabarse + Escanear + Orden */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowLowStockModal(true)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-xs font-bold transition-colors whitespace-nowrap"
            >
              <AlertTriangle size={15} className="text-[#D97706] shrink-0" />
              <span>Ver productos por acabarse ({lowStockProducts.length})</span>
            </button>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowScannerModal(true)}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:border-[#1E5EFF] text-xs font-bold text-[#0A2540] whitespace-nowrap transition-colors"
              >
                <ScanBarcode size={15} className="text-[#1E5EFF]" />
                <span>Escanear</span>
              </button>

              <select
                aria-label="Ordenar productos disponibles"
                value={orden}
                onChange={(e) => setOrden(e.target.value as typeof orden)}
                className="min-h-[36px] px-2 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24]"
              >
                <option value="nombre">Orden: Nombre</option>
                <option value="precio">Orden: Menor precio</option>
                <option value="stock">Orden: Menor stock</option>
                <option value="urgencia">Orden: Urgencia</option>
              </select>
            </div>
          </div>

          {/* Large high-contrast search input */}
          <div className="relative">
            <Search
              size={19}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B6770]"
            />
            <input
              ref={searchRef}
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Buscar producto por nombre, código o categoría…"
              className="w-full pl-10 pr-3 py-2 text-sm font-medium text-[#0A2540] placeholder:text-[#5B6770] rounded-xl border border-slate-300 bg-[#F7F9FC] focus:bg-white focus:border-[#1E5EFF] focus:outline-none transition-colors"
            />
          </div>

          {/* Category pills + Status filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto lg:flex-wrap lg:overflow-visible pb-0.5">
              <button
                type="button"
                onClick={() => setCategoria('Todas')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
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
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    categoria === cat
                      ? 'bg-[#1E5EFF] text-white'
                      : 'bg-slate-100 text-[#1B1F24] hover:bg-slate-200'
                  }`}
                >
                  {cat.split(' ')[0]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {['Todos', 'Disponibles', 'Bajo stock', 'Agotados'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setEstadoFiltro(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                    estadoFiltro === st
                      ? 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF]'
                      : 'bg-white border-slate-300 text-[#5B6770] hover:bg-slate-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Product Grid: Compact fluid e-commerce cards WITH PHOTOS */}
        <div className="flex-1 overflow-y-auto candyfe-scroll-blue min-h-0 p-3 lg:p-3.5 pb-24 lg:pb-4">
          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
              <Package size={30} className="mx-auto text-[#5B6770]/60 mb-2" />
              <p className="text-base font-bold text-[#0A2540]">
                No encontramos productos con esos filtros
              </p>
              <p className="text-xs text-[#5B6770] mt-1">
                Prueba limpiando la búsqueda o seleccionando otra categoría.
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
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 lg:gap-3">
              {filteredProducts.map((p) => {
                const inCartQty = getQtyInCart(p.id);
                const isService = Boolean(p.esServicio);
                const isOut = !isService && p.stockActual <= 0;
                const isLow = isStockLow(p.stockActual, p.stockMinimo, p.esServicio);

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
                      {/* Compact product photo or distinctive visual card */}
                      <div className="relative w-full h-24 lg:h-28 rounded-lg overflow-hidden bg-[#F7F9FC] border border-slate-100">
                        <ProductoAvatar
                          producto={p}
                          fotosMap={productoFotos}
                          variant="card"
                          muted={isOut}
                        />
                        {isOut && (
                          <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-md bg-[#1B1F24] text-white text-[10px] font-extrabold tracking-wide">
                            AGOTADO
                          </span>
                        )}
                        {!isOut && inCartQty > 0 && (
                          <span className="absolute top-1.5 right-1.5 px-2 py-0.5 rounded-md bg-[#1E5EFF] text-white text-[10px] font-extrabold tabular-nums shadow-sm">
                            {inCartQty}
                          </span>
                        )}
                      </div>

                      {/* Category */}
                      <p className="mt-2 text-[11px] font-semibold text-[#5B6770] truncate">
                        {p.categoria}
                      </p>

                      {/* Product Name */}
                      <h3
                        title={p.nombre}
                        className="mt-0.5 text-sm font-bold text-[#0A2540] leading-snug line-clamp-2 min-h-[38px]"
                      >
                        {p.nombre}
                      </h3>

                      {/* Blue final price (NO IVA) */}
                      <p className="mt-1 text-base lg:text-lg leading-tight font-extrabold text-[#1E5EFF] tabular-nums">
                        {formatCOP(p.precioVentaFinal)}
                        {p.precioVariable ? (
                          <span className="ml-1 text-[10px] font-bold text-[#B54708] align-middle">
                            variable
                          </span>
                        ) : null}
                      </p>

                      {/* Green / Red / Service tag */}
                      <div className="mt-1.5 flex items-center flex-wrap gap-1">
                        {isService ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#EAF1FF] border border-[#DCE6FA] text-[#1E5EFF] text-[10px] font-bold">
                            Servicio · sin stock
                          </span>
                        ) : isOut ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-200 border border-slate-300 text-[#1B1F24] text-[10px] font-extrabold tracking-wide">
                            AGOTADO · 0
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] text-[10px] font-bold tabular-nums">
                            Bajo: {p.stockActual} disp.
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] text-[10px] font-bold tabular-nums">
                            Stock: {p.stockActual}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Touch-friendly Agregar + button */}
                    <button
                      type="button"
                      disabled={isOut}
                      onClick={() => addToCart(p)}
                      aria-label={isOut ? `${p.nombre} agotado` : `Agregar ${p.nombre}`}
                      className={`mt-2.5 w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition-colors flex items-center justify-center gap-1 whitespace-nowrap ${
                        isOut
                          ? 'bg-slate-200 text-[#5B6770] border border-slate-300 cursor-not-allowed'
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

      {/* Right Desktop Sticky Checkout Panel (fluid cols, no fixed px width) */}
      <aside className="hidden lg:block lg:col-span-5 xl:col-span-4 min-w-0 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] border-l border-slate-200 bg-white">
        {checkoutPanel}
      </aside>

      {/* Mobile Floating Bottom Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg">
        <div>
          <p className="text-xs text-[#5B6770] font-medium tabular-nums">
            {totales.itemCount} art. · {totales.totalUnits} und
          </p>
          <p className="text-lg font-extrabold text-[#1E5EFF] tabular-nums leading-tight">
            {formatCOP(totales.totalPagar)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1E5EFF] text-white text-sm font-extrabold whitespace-nowrap"
        >
          Cobrar
        </button>
      </div>

      {/* Mobile Checkout Sheet */}
      {mobileSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-[#0A2540]/50 flex flex-col justify-end">
          <div className="h-[92vh] bg-white rounded-t-2xl overflow-hidden shadow-2xl">
            {checkoutPanel}
          </div>
        </div>
      )}

      {/* Low Stock Modal */}
      {showLowStockModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-[#FFFBEB]">
              <h3 className="text-sm font-bold text-[#92400E] flex items-center gap-2">
                <AlertTriangle size={16} />
                Artículos por acabarse o agotados ({lowStockProducts.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowLowStockModal(false)}
                aria-label="Cerrar alerta de stock"
                className="p-1.5 rounded-lg hover:bg-amber-100 text-[#92400E]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
              {lowStockProducts.length === 0 ? (
                <p className="p-6 text-sm text-[#5B6770] text-center">
                  Todos los artículos tienen existencias suficientes.
                </p>
              ) : (
                lowStockProducts.map((p) => (
                  <div key={p.id} className="px-5 py-3 flex items-center gap-3">
                    <div className="w-11 h-11 rounded-lg overflow-hidden border border-slate-200 shrink-0 bg-[#F7F9FC]">
                      <ProductoAvatar
                        producto={p}
                        fotosMap={productoFotos}
                        variant="thumb"
                        muted={p.stockActual <= 0}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-[#0A2540] truncate">{p.nombre}</p>
                      <p className="text-xs text-[#B42318] font-semibold tabular-nums">
                        Stock: {p.stockActual} / mínimo: {p.stockMinimo} {p.unidadVenta}(s)
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={p.stockActual <= 0}
                      onClick={() => addToCart(p)}
                      className="px-3 py-1.5 rounded-xl bg-[#1E5EFF] disabled:bg-slate-200 text-white disabled:text-[#5B6770] text-xs font-bold whitespace-nowrap"
                    >
                      {p.stockActual <= 0 ? 'Agotado' : 'Agregar +'}
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex justify-between items-center bg-[#F7F9FC]">
              <button
                type="button"
                onClick={() => {
                  setShowLowStockModal(false);
                  onOpenInventario();
                }}
                className="text-xs font-bold text-[#1E5EFF] hover:underline"
              >
                Ir a Inventario para reabastecer
              </button>
              <button
                type="button"
                onClick={() => setShowLowStockModal(false)}
                className="px-4 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24]"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barcode Scanner Modal */}
      {showScannerModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleBarcodeSubmit}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] overflow-y-auto p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0A2540] flex items-center gap-2">
                <ScanBarcode size={19} className="text-[#1E5EFF]" />
                Escanear código de barras o SKU
              </h3>
              <button
                type="button"
                onClick={() => setShowScannerModal(false)}
                aria-label="Cerrar escáner"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#5B6770]"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-[#5B6770]">
              Pasa el lector de código de barras o escribe el código (ej. <code>770123400001</code> o <code>MAR-PERM-01</code>) y presiona Enter.
            </p>
            <input
              type="text"
              autoFocus
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value)}
              placeholder="Ej: 770123400001"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-mono font-semibold text-[#0A2540] focus:border-[#1E5EFF] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowScannerModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold"
              >
                Buscar y agregar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cliente Modal: Seleccionar / Crear cliente rápido */}
      {showClientModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cliente-modal-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 id="cliente-modal-title" className="text-base font-bold text-[#0A2540]">
                Cliente de la venta
              </h3>
              <button
                type="button"
                onClick={() => setShowClientModal(false)}
                aria-label="Cerrar ventana de clientes"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#5B6770]"
              >
                <X size={18} />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-5 pt-3 shrink-0">
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7F9FC] border border-slate-200 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setClientModalTab('seleccionar')}
                  className={`py-2 rounded-lg transition-colors ${
                    clientModalTab === 'seleccionar'
                      ? 'bg-white text-[#1E5EFF] shadow-xs'
                      : 'text-[#5B6770] hover:text-[#0A2540]'
                  }`}
                >
                  Seleccionar cliente
                </button>
                <button
                  type="button"
                  onClick={() => setClientModalTab('crear')}
                  className={`py-2 rounded-lg transition-colors ${
                    clientModalTab === 'crear'
                      ? 'bg-white text-[#1E5EFF] shadow-xs'
                      : 'text-[#5B6770] hover:text-[#0A2540]'
                  }`}
                >
                  + Nuevo cliente
                </button>
              </div>
            </div>

            {clientModalTab === 'seleccionar' ? (
              <div className="flex-1 flex flex-col min-h-0 p-5 pt-3 space-y-3">
                <div className="relative shrink-0">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#5B6770]" />
                  <input
                    type="search"
                    autoFocus
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="Buscar por nombre, Cédula/NIT o teléfono…"
                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 bg-[#F7F9FC] text-sm focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
                  />
                </div>

                <div className="flex-1 overflow-y-auto space-y-1.5 min-h-[160px]">
                  {/* Default: Consumidor final / Mostrador */}
                  <button
                    type="button"
                    onClick={() => {
                      setClienteId('');
                      setShowClientModal(false);
                    }}
                    className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                      clienteId === ''
                        ? 'bg-[#EAF1FF]/70 border-[#1E5EFF]'
                        : 'bg-white border-slate-200 hover:bg-[#F7F9FC]'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-[#0A2540]">
                        Consumidor final / Mostrador
                      </p>
                      <p className="text-xs text-[#5B6770]">
                        Opción por defecto para ventas rápidas
                      </p>
                    </div>
                    {clienteId === '' && <Check size={18} className="text-[#1E5EFF] shrink-0" />}
                  </button>

                  {filteredClients.length === 0 ? (
                    <div className="text-center py-6 space-y-2">
                      <p className="text-xs text-[#5B6770]">
                        No se encontraron clientes con esa búsqueda.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setNewCliNombre(clientSearch);
                          setClientModalTab('crear');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#EAF1FF] text-[#1E5EFF] text-xs font-bold"
                      >
                        Crear "{clientSearch}"
                      </button>
                    </div>
                  ) : (
                    filteredClients.map((c) => {
                      const active = clienteId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setClienteId(c.id);
                            setShowClientModal(false);
                          }}
                          className={`w-full text-left p-3 rounded-xl border flex items-center justify-between gap-2 transition-colors ${
                            active
                              ? 'bg-[#EAF1FF]/70 border-[#1E5EFF]'
                              : 'bg-white border-slate-200 hover:bg-[#F7F9FC]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#0A2540] truncate">{c.nombre}</p>
                            <p className="text-xs text-[#5B6770] truncate">
                              {[c.documento, c.telefono, c.correo].filter(Boolean).join(' · ') || 'Sin datos adicionales'}
                            </p>
                            {c.saldoFiado > 0 && (
                              <p className="text-[11px] font-bold text-[#B54708] tabular-nums mt-0.5">
                                Saldo fiado: {formatCOP(c.saldoFiado)}
                              </p>
                            )}
                          </div>
                          {active && <Check size={18} className="text-[#1E5EFF] shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateQuickClient} className="p-5 space-y-3.5 text-sm">
                <div>
                  <label htmlFor="quick-cli-nombre" className="block text-xs font-bold text-[#1B1F24] mb-1">
                    Nombre / Razón Social *
                  </label>
                  <input
                    id="quick-cli-nombre"
                    type="text"
                    required
                    autoFocus
                    value={newCliNombre}
                    onChange={(e) => setNewCliNombre(e.target.value)}
                    placeholder="Ej: Papelería El Estudiante o María López"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 focus:border-[#1E5EFF] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="quick-cli-doc" className="block text-xs font-bold text-[#1B1F24] mb-1">
                      Cédula / NIT <span className="font-normal text-[#5B6770]">(opcional)</span>
                    </label>
                    <input
                      id="quick-cli-doc"
                      type="text"
                      value={newCliDoc}
                      onChange={(e) => setNewCliDoc(e.target.value)}
                      placeholder="Ej: 52.123.456 o 900..."
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 focus:border-[#1E5EFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="quick-cli-tel" className="block text-xs font-bold text-[#1B1F24] mb-1">
                      Teléfono <span className="font-normal text-[#5B6770]">(opcional)</span>
                    </label>
                    <input
                      id="quick-cli-tel"
                      type="tel"
                      value={newCliTel}
                      onChange={(e) => setNewCliTel(e.target.value)}
                      placeholder="Ej: 310 555 1234"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 focus:border-[#1E5EFF] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="quick-cli-correo" className="block text-xs font-bold text-[#1B1F24] mb-1">
                    Correo <span className="font-normal text-[#5B6770]">(opcional)</span>
                  </label>
                  <input
                    id="quick-cli-correo"
                    type="email"
                    value={newCliCorreo}
                    onChange={(e) => setNewCliCorreo(e.target.value)}
                    placeholder="Ej: cliente@correo.com"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 focus:border-[#1E5EFF] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowClientModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold"
                  >
                    Guardar y seleccionar
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
