import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Banknote,
  CheckCircle2,
  CreditCard,
  Eye,
  FileText,
  Landmark,
  Loader2,
  Mail,
  Minus,
  MoreVertical,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  ScanBarcode,
  Search,
  Send,
  ShoppingBag,
  Smartphone,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  Category,
  Customer,
  DeliveryChannel,
  DocumentType,
  Invoice,
  InvoiceItem,
  MessageTemplate,
  PaymentMethod,
  PriceListType,
  Product,
  StoreConfig,
  TaxRegime,
  User,
} from '../types';
import { COLOMBIAN_CITIES, COLOMBIAN_DEPARTMENTS } from '../data/seedData';
import {
  calculateInvoiceTotals,
  calculateLineTotals,
  canPerformAction,
  computeNextDeliveryStatus,
  CONSUMIDOR_FINAL_PRESET,
  formatDisplayName,
  generateCufe,
  generateDianXml,
  getMissingUnitsToMinimum,
  getProductPriceByList,
  getStockStatus,
  getStockUrgencyRank,
  getUserInitial,
  validateCustomer,
  validateCustomerDocument,
  validateCustomerName,
  validateDeliveryEmail,
} from '../utils/businessLogic';
import { formatCOP, formatDateTimeCO, roundTo100 } from '../utils/formatters';
import {
  OnboardingBanner,
  ProductThumb,
  QrCodeVisual,
  StockStatusBadge,
} from './ui/SharedUI';
import {
  DeliveryStatusBadge,
  SendInvoiceModal,
  SendInvoicePayload,
  WhatsAppIcon,
} from './SendInvoiceModal';

const CATEGORIES: Category[] = [
  'Cuadernos y Libros',
  'Escritura',
  'Papel y Resmas',
  'Arte y Manualidades',
  'Oficina y Archivadores',
  'Escolares',
  'Impresión y Fotocopias',
  'Otros',
];

interface NuevaFacturaViewProps {
  currentUser: User;
  products: Product[];
  customers: Customer[];
  storeConfig: StoreConfig;
  invoiceItems: InvoiceItem[];
  setInvoiceItems: React.Dispatch<React.SetStateAction<InvoiceItem[]>>;
  customer: Customer;
  setCustomer: React.Dispatch<React.SetStateAction<Customer>>;
  onSaveCustomer: (customer: Customer, saveToDirectory?: boolean) => void;
  offlineMode: boolean;
  showOnboarding: boolean;
  onDismissOnboarding: () => void;
  onEmitInvoice: (invoice: Invoice) => void;
  onSaveDraft: (invoice: Invoice) => void;
  messageTemplates: MessageTemplate[];
  onSaveTemplates: (next: MessageTemplate[]) => void;
  onSendInvoice: (invoice: Invoice, payload: SendInvoicePayload) => void;
  onToast: (
    type: 'success' | 'error' | 'warning' | 'info',
    message: string,
    undo?: () => void
  ) => void;
  onNavigateToProducts: () => void;
  nextInvoiceNumber: string;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function NuevaFacturaView({
  currentUser,
  products,
  customers,
  storeConfig,
  invoiceItems,
  setInvoiceItems,
  customer,
  setCustomer,
  onSaveCustomer,
  offlineMode,
  showOnboarding,
  onDismissOnboarding,
  onEmitInvoice,
  onSaveDraft,
  messageTemplates,
  onSaveTemplates,
  onSendInvoice,
  onToast,
  onNavigateToProducts,
  nextInvoiceNumber,
  searchInputRef,
}: NuevaFacturaViewProps) {
  const canEmit = canPerformAction(currentUser.role, 'emitir_factura');
  const canDraft = canPerformAction(currentUser.role, 'guardar_borrador');
  const canSendInvoice = canPerformAction(currentUser.role, 'enviar_factura');

  // Search & filters
  const [rawSearch, setRawSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [sortBy, setSortBy] = useState<'nombre' | 'precio' | 'stock' | 'urgencia'>('nombre');
  const [priceList, setPriceList] = useState<PriceListType>('publico');

  // Invoice panel state
  const [invoiceSort, setInvoiceSort] = useState<'agregado' | 'nombre' | 'precio'>('agregado');
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [customerTouched, setCustomerTouched] = useState(false);
  const [saveCustomerForFuture, setSaveCustomerForFuture] = useState(true);
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const [amountPaidInput, setAmountPaidInput] = useState<string>('');
  const [roundCashTo100, setRoundCashTo100] = useState(false);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [confirmClearModal, setConfirmClearModal] = useState(false);
  const [confirmRemoveZeroItem, setConfirmRemoveZeroItem] = useState<InvoiceItem | null>(null);

  // Modals & Popovers: Low stock modal, Depleted warning, Barcode scanner, Preview/Print, DIAN Simulation, More options menu
  const [showLowStockModal, setShowLowStockModal] = useState(false);
  const [showMoreOptionsMenu, setShowMoreOptionsMenu] = useState(false);
  const [depletedProductPrompt, setDepletedProductPrompt] = useState<Product | null>(null);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [previewModalMode, setPreviewModalMode] = useState<'preview' | 'print' | null>(null);
  const [printFormat, setPrintFormat] = useState<'80mm' | '58mm' | 'carta'>(
    storeConfig.posWidth === '58mm' ? '58mm' : '80mm'
  );
  const [dianStep, setDianStep] = useState<number>(0); // 0 idle, 1..4 steps
  const [dianResultStatus, setDianResultStatus] = useState<'Aceptada' | 'Rechazada' | null>(null);
  const [emittedInvoicePreview, setEmittedInvoicePreview] = useState<Invoice | null>(null);
  const [isEmittingFactura, setIsEmittingFactura] = useState(false);
  const [emitAlert, setEmitAlert] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [sendModalState, setSendModalState] = useState<{
    invoice: Invoice;
    channel: DeliveryChannel;
  } | null>(null);

  // Responsive layout switcher (mounts only desktop or mobile tree, avoiding duplicate refs/controls)
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Mobile 390px tabs & bottom sheet
  const [mobileTab, setMobileTab] = useState<'disponibles' | 'factura'>('disponibles');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const localSearchRef = useRef<HTMLInputElement | null>(null);
  const effectiveSearchRef = searchInputRef || localSearchRef;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(rawSearch.trim().toLowerCase()), 180);
    return () => clearTimeout(timer);
  }, [rawSearch]);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  const porAcabarseProducts = useMemo(() => {
    return activeProducts
      .filter((p) => {
        const s = getStockStatus(p.stock, p.minStock);
        return s === 'por_acabarse' || s === 'agotado';
      })
      .sort((a, b) => {
        const diffA = a.stock - a.minStock;
        const diffB = b.stock - b.minStock;
        if (a.stock === 0 && b.stock > 0) return 1;
        if (b.stock === 0 && a.stock > 0) return -1;
        return diffA - diffB;
      });
  }, [activeProducts]);

  const porAcabarseStrictCount = useMemo(
    () => activeProducts.filter((p) => getStockStatus(p.stock, p.minStock) === 'por_acabarse').length,
    [activeProducts]
  );

  const disponiblesStrictCount = useMemo(
    () => activeProducts.filter((p) => p.stock > 0).length,
    [activeProducts]
  );

  const filteredCenterProducts = useMemo(() => {
    return activeProducts
      .filter((p) => {
        if (selectedCategory !== 'Todas' && p.category !== selectedCategory) return false;
        const status = getStockStatus(p.stock, p.minStock);
        if (statusFilter === 'Disponibles' && p.stock <= 0) return false;
        if (statusFilter === 'Bajo stock' && status !== 'bajo_stock') return false;
        if (statusFilter === 'Por acabarse' && status !== 'por_acabarse') return false;
        if (statusFilter === 'Agotados' && status !== 'agotado') return false;

        if (debouncedSearch) {
          const matches =
            p.name.toLowerCase().includes(debouncedSearch) ||
            p.sku.toLowerCase().includes(debouncedSearch) ||
            p.barcode.toLowerCase().includes(debouncedSearch) ||
            p.category.toLowerCase().includes(debouncedSearch);
          if (!matches) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'precio') return a.price - b.price;
        if (sortBy === 'stock') return a.stock - b.stock;
        if (sortBy === 'urgencia') return getStockUrgencyRank(a) - getStockUrgencyRank(b);
        return a.name.localeCompare(b.name, 'es');
      });
  }, [activeProducts, selectedCategory, statusFilter, debouncedSearch, sortBy]);

  const sortedInvoiceItems = useMemo(() => {
    const copy = [...invoiceItems];
    if (invoiceSort === 'nombre') return copy.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    if (invoiceSort === 'precio') return copy.sort((a, b) => b.unitPrice - a.unitPrice);
    return copy.sort((a, b) => a.addedOrder - b.addedOrder);
  }, [invoiceItems, invoiceSort]);

  const customerDiscountPct = customer.isFrequent ? 5 : 0;
  const totals = useMemo(
    () => calculateInvoiceTotals(invoiceItems, customerDiscountPct),
    [invoiceItems, customerDiscountPct]
  );

  const customerValidation = useMemo(() => validateCustomer(customer), [customer]);
  const customerNameLiveError = useMemo(
    () => validateCustomerName(customer.name),
    [customer.name]
  );
  const customerDocLiveError = useMemo(
    () => validateCustomerDocument(customer.documentNumber),
    [customer.documentNumber]
  );
  const customerEmailLiveError = useMemo(
    () => validateDeliveryEmail(customer.email),
    [customer.email]
  );

  const matchingCustomerSuggestions = useMemo(() => {
    const q = customer.name.trim().toLowerCase();
    if (!q) return customers.slice(0, 6);
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.documentNumber.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [customers, customer.name]);

  const canSaveCustomerRecord = useMemo(() => {
    return !customerNameLiveError && !customerDocLiveError && !customerEmailLiveError;
  }, [customerNameLiveError, customerDocLiveError, customerEmailLiveError]);

  useEffect(() => {
    if (roundCashTo100) {
      setAmountPaidInput(String(roundTo100(totals.total)));
    }
  }, [roundCashTo100, totals.total]);

  const paidNumber = useMemo(() => {
    if (amountPaidInput.trim() === '') {
      return paymentMethod === 'Efectivo' ? 0 : totals.total;
    }
    const cleaned = Number(amountPaidInput.replace(/[^\d]/g, ''));
    return Number.isFinite(cleaned) ? cleaned : 0;
  }, [paymentMethod, amountPaidInput, totals.total]);

  const changeAmount = Math.max(0, paidNumber - totals.total);
  const pendingBalance = Math.max(0, totals.total - paidNumber);

  const getQtyInInvoice = (productId: string) =>
    invoiceItems.find((i) => i.productId === productId)?.quantity || 0;

  const addProductToInvoice = (product: Product, allowZeroStock = false) => {
    if (product.stock <= 0 && !allowZeroStock) {
      setDepletedProductPrompt(product);
      return;
    }

    const status = getStockStatus(product.stock, product.minStock);
    if (status === 'por_acabarse' || status === 'bajo_stock') {
      onToast('warning', `Quedan pocas unidades de ${product.name} (${product.stock} disp.)`);
    }

    const effectivePrice = getProductPriceByList(product, priceList);

    setInvoiceItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        if (product.stock > 0 && existing.quantity + 1 > product.stock && !allowZeroStock) {
          onToast('warning', `Stock máximo alcanzado (${product.stock} unidades disponibles).`);
          return prev;
        }
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      const nextOrder = prev.reduce((max, i) => Math.max(max, i.addedOrder), 0) + 1;
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          sku: product.sku,
          image: product.image,
          iconKey: product.iconKey,
          unitPrice: effectivePrice,
          ivaRate: product.ivaRate,
          quantity: 1,
          availableStock: product.stock,
          discountType: 'percent',
          discountValue: 0,
          addedOrder: nextOrder,
        },
      ];
    });

    setLastAddedId(product.id);
    setTimeout(() => {
      const targetRow = document.querySelector(
        `[data-invoice-item-id="${product.id}"]`
      );
      if (targetRow) {
        targetRow.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 60);
    setTimeout(() => setLastAddedId(null), 1200);
  };

  // Price list change updates unitPrice in cart
  const handlePriceListChange = (nextList: PriceListType) => {
    setPriceList(nextList);
    setInvoiceItems((prev) =>
      prev.map((item) => {
        const prod = products.find((p) => p.id === item.productId);
        if (!prod) return item;
        return { ...item, unitPrice: getProductPriceByList(prod, nextList) };
      })
    );
  };

  const updateItemQty = (item: InvoiceItem, delta: number) => {
    const nextQty = item.quantity + delta;
    if (nextQty <= 0) {
      setConfirmRemoveZeroItem(item);
      return;
    }
    const prod = products.find((p) => p.id === item.productId);
    if (prod && prod.stock > 0 && nextQty > prod.stock) {
      onToast('warning', `Solo hay ${prod.stock} unidades disponibles en inventario.`);
      return;
    }
    setInvoiceItems((prev) =>
      prev.map((i) => (i.productId === item.productId ? { ...i, quantity: nextQty } : i))
    );
  };

  const removeItemWithUndo = (item: InvoiceItem) => {
    const snapshot = [...invoiceItems];
    setInvoiceItems((prev) => prev.filter((i) => i.productId !== item.productId));
    onToast('info', 'Producto eliminado', () => {
      setInvoiceItems(snapshot);
    });
  };

  const updateItemDiscount = (
    productId: string,
    discountType: 'percent' | 'fixed',
    discountValue: number
  ) => {
    setInvoiceItems((prev) =>
      prev.map((i) =>
        i.productId === productId
          ? { ...i, discountType, discountValue: Math.max(0, discountValue) }
          : i
      )
    );
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return;
    const found = activeProducts.find(
      (p) => p.barcode.toLowerCase() === code || p.sku.toLowerCase() === code
    );
    if (!found) {
      onToast('error', `No se encontró ningún producto con código "${barcodeInput}".`);
      return;
    }
    addProductToInvoice(found);
    setBarcodeInput('');
    setShowScannerModal(false);
    onToast('success', `Escaneado: ${found.name}`);
  };

  const buildCurrentInvoice = (
    status: Invoice['dianStatus'],
    numOverride?: string,
    cufeOverride?: string
  ): Invoice => {
    const invNum = numOverride || nextInvoiceNumber;
    const cufe =
      status === 'Borrador'
        ? ''
        : cufeOverride || generateCufe(invNum, storeConfig.nit, totals.total);
    const inv: Invoice = {
      id: `inv-${Date.now()}`,
      number: invNum,
      cufe,
      date: new Date().toISOString(),
      customer: { ...customer },
      items: invoiceItems.map((i) => ({ ...i })),
      subtotal: totals.netSubtotal,
      totalDiscount: totals.totalDiscount,
      ivaTotal: totals.ivaTotal,
      total: totals.total,
      paymentMethod,
      amountPaid: paidNumber,
      change: changeAmount,
      dianStatus: status,
      cashierName: currentUser.name,
      cashierRole: currentUser.role,
      priceList,
      offlineQueued: offlineMode && status !== 'Borrador',
      deliveryStatus: 'Pendiente',
      deliveryHistory: [],
    };
    inv.xmlContent = generateDianXml(inv, storeConfig);
    return inv;
  };

  const handleEmitirFactura = async () => {
    if (!canEmit) {
      onToast('error', 'No tienes permisos para esta acción');
      return;
    }
    if (invoiceItems.length === 0) {
      onToast('error', 'Agrega al menos un producto para facturar');
      return;
    }
    setCustomerTouched(true);
    if (!customerValidation.valid) {
      setShowCustomerForm(true);
      onToast('error', 'Completa los datos del cliente');
      return;
    }
    if (paymentMethod === 'Efectivo' && paidNumber < totals.total) {
      onToast('error', 'El valor pagado en efectivo es menor al total a pagar.');
      return;
    }

    setEmitAlert(null);
    setIsEmittingFactura(true);
    setDianResultStatus(null);
    setEmittedInvoicePreview(null);
    setDianStep(1);

    try {
      const response = await fetch('http://localhost:3000/api/facturar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          numeroFactura: nextInvoiceNumber,
          establecimiento: {
            nombre: storeConfig.businessName,
            nit: storeConfig.nit,
          },
          cliente: customer,
          productos: invoiceItems.map((item) => ({
            productId: item.productId,
            name: item.name,
            sku: item.sku,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            ivaRate: item.ivaRate,
            discountType: item.discountType,
            discountValue: item.discountValue,
          })),
          subtotal: totals.netSubtotal,
          iva: totals.ivaTotal,
          total: totals.total,
          metodoPago: paymentMethod,
          montoPagado: paidNumber,
          cambio: changeAmount,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        cufe?: string;
        numeroFactura?: string;
      };
      const cufe = (data.cufe || '').trim();
      if (!cufe) {
        throw new Error('CUFE vacío en respuesta');
      }

      const issued = buildCurrentInvoice('Aceptada', data.numeroFactura, cufe);
      setDianStep(4);
      setDianResultStatus('Aceptada');
      setEmittedInvoicePreview(issued);
      onEmitInvoice(issued);
      setAmountPaidInput('');
      setMobileSheetOpen(false);

      const successMessage = 'Factura aprobada. CUFE: ' + cufe;
      setEmitAlert({ type: 'success', message: successMessage });
    } catch {
      setDianStep(0);
      const errorMessage = 'Error de conexión con el servidor';
      setEmitAlert({ type: 'error', message: errorMessage });
      onToast('error', errorMessage);
    } finally {
      setIsEmittingFactura(false);
    }
  };

  const handleSaveDraftClick = () => {
    if (!canDraft) {
      onToast('error', 'No tienes permisos para esta acción');
      return;
    }
    if (invoiceItems.length === 0) {
      onToast('error', 'Agrega al menos un producto para guardar el borrador.');
      return;
    }
    const draftNum = `BOR-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const draft = buildCurrentInvoice('Borrador', draftNum);
    onSaveDraft(draft);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && filteredCenterProducts.length > 0) {
      e.preventDefault();
      addProductToInvoice(filteredCenterProducts[0]);
    }
  };

  // Column 1 (Left, wide & airy): Catálogo de productos disponibles
  const columnDisponibles = (
    <section
      aria-label="Catálogo de productos disponibles"
      className="flex flex-col h-full bg-[#F7F9FC] overflow-hidden min-w-0"
    >
      {/* Top toolbar with generous spacing */}
      <div className="bg-white border-b border-slate-200 px-4 lg:px-5 py-3 space-y-2.5 shrink-0">
        {/* Top Row: Ver productos por acabarse + Escanear + Tarifa + Orden */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowLowStockModal(true)}
            className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-sm font-bold transition-colors whitespace-nowrap"
          >
            <AlertTriangle size={17} className="text-[#D97706] shrink-0" />
            <span>Ver productos por acabarse ({porAcabarseStrictCount})</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowScannerModal(true)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#1E5EFF] text-sm font-bold text-[#0A2540] whitespace-nowrap transition-colors"
            >
              <ScanBarcode size={17} className="text-[#1E5EFF]" />
              <span>Escanear</span>
            </button>

            <select
              aria-label="Lista de precios"
              value={priceList}
              onChange={(e) => handlePriceListChange(e.target.value as PriceListType)}
              className="min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#333333]"
            >
              <option value="publico">Tarifa: Público</option>
              <option value="mayorista">Tarifa: Mayorista (-12%)</option>
              <option value="colegios">Tarifa: Colegios (-15%)</option>
            </select>

            <select
              aria-label="Ordenar productos disponibles"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#333333]"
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
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#333333]"
          />
          <input
            ref={effectiveSearchRef}
            type="search"
            value={rawSearch}
            onChange={(e) => setRawSearch(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Buscar producto por nombre, código o categoría…"
            className="w-full pl-11 pr-4 py-2.5 text-base font-medium text-[#0A2540] placeholder:text-[#4B5563] rounded-xl border border-slate-300 bg-[#F7F9FC] focus:bg-white focus:border-[#1E5EFF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5EFF]/25 transition-colors"
          />
        </div>

        {/* Category & Status Filters (readable larger buttons) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('Todas')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === 'Todas'
                  ? 'bg-[#1E5EFF] text-white'
                  : 'bg-slate-100 text-[#333333] hover:bg-slate-200'
              }`}
            >
              Todas
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === cat
                    ? 'bg-[#1E5EFF] text-white'
                    : 'bg-slate-100 text-[#333333] hover:bg-slate-200'
                }`}
              >
                {cat.split(' ')[0]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto">
            {['Todos', 'Disponibles', 'Bajo stock', 'Por acabarse', 'Agotados'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                  statusFilter === st
                    ? 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF]'
                    : 'bg-white border-slate-300 text-[#333333] hover:bg-slate-50'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product Grid: Taller E-commerce cards */}
      <div className="flex-1 overflow-y-auto candyfe-scroll-blue p-4 lg:p-5 min-h-0">
        <OnboardingBanner show={showOnboarding} onClose={onDismissOnboarding} />
        {filteredCenterProducts.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
            <Search size={34} className="mx-auto text-[#333333]/50 mb-3" />
            <p className="text-lg font-bold text-[#0A2540]">
              No encontramos productos con esos filtros
            </p>
            <p className="text-sm text-[#333333] mt-1">
              Prueba limpiando la búsqueda o seleccionando otra categoría.
            </p>
            <button
              type="button"
              onClick={() => {
                setRawSearch('');
                setSelectedCategory('Todas');
                setStatusFilter('Todos');
              }}
              className="mt-4 px-5 py-2.5 rounded-xl bg-[#EAF1FF] text-[#1E5EFF] text-sm font-bold"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4 lg:gap-5">
            {filteredCenterProducts.map((p) => {
              const inCartQty = getQtyInInvoice(p.id);
              const unitPrice = getProductPriceByList(p, priceList);
              const isOut = p.stock <= 0;
              const stockStatus = getStockStatus(p.stock, p.minStock);
              const isCriticalOrLow = stockStatus === 'por_acabarse' || stockStatus === 'bajo_stock';

              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-4 flex flex-col justify-between transition-colors ${
                    isOut
                      ? 'bg-slate-100 border-slate-300'
                      : inCartQty > 0
                        ? 'bg-white border-[#1E5EFF]'
                        : 'bg-white border-slate-200 hover:border-[#1E5EFF]/70'
                  }`}
                >
                  <div>
                    {/* Large e-commerce product image */}
                    <div className="relative">
                      <ProductThumb product={p} size="card" />
                      {isOut && (
                        <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#333333] text-white text-xs font-extrabold tracking-wide">
                          AGOTADO
                        </span>
                      )}
                      {!isOut && inCartQty > 0 && (
                        <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#1E5EFF] text-white text-xs font-extrabold tabular-nums">
                          En factura: {inCartQty}
                        </span>
                      )}
                    </div>

                    {/* Category (high contrast #333, clean unboxed text) */}
                    <p className="mt-3 text-xs font-semibold text-[#333333] truncate">
                      {p.category}
                    </p>

                    {/* Product Name in Bold */}
                    <h3
                      title={p.name}
                      className="mt-1 text-base font-bold text-[#0A2540] leading-snug line-clamp-2 min-h-[44px]"
                    >
                      {p.name}
                    </h3>

                    {/* LARGE Blue Price (min 20px, NO IVA 19% clutter) */}
                    <p className="mt-2 text-[20px] leading-tight font-extrabold text-[#1E5EFF] tabular-nums">
                      {formatCOP(unitPrice)}
                    </p>

                    {/* Green / Red / Gray Stock Tag */}
                    <div className="mt-2.5">
                      {isOut ? (
                        <span className="inline-flex items-center px-3 py-1 rounded-lg bg-slate-200 border border-slate-300 text-[#333333] text-xs font-extrabold tracking-wide">
                          AGOTADO · 0 disponibles
                        </span>
                      ) : isCriticalOrLow ? (
                        <span className="inline-flex items-center px-3 py-1 rounded-lg bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] text-xs font-bold tabular-nums">
                          Stock bajo: {p.stock} disp.
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-3 py-1 rounded-lg bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] text-xs font-bold tabular-nums">
                          Disponible: {p.stock} disp.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Large touch-friendly Agregar + button */}
                  <button
                    type="button"
                    onClick={() => addProductToInvoice(p)}
                    aria-label={isOut ? `${p.name} agotado` : `Agregar ${p.name}`}
                    className={`mt-4 w-full min-h-[46px] px-4 py-2.5 rounded-xl text-sm font-extrabold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      isOut
                        ? 'bg-slate-200 hover:bg-slate-300 text-[#333333] border border-slate-300'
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
  );

  // Column 2 (Right): 3 zonas estrictas — Superior (flex-shrink-0), Lista (flex-1 min-h-0), Inferior (flex-shrink-0)
  const columnFacturaContent = (
    <div className="flex flex-col h-full bg-white overflow-hidden">
      {/* ZONA SUPERIOR: Encabezado + Cliente (flex-shrink-0) */}
      <div className="relative z-20 flex-shrink-0 px-4 py-2.5 border-b border-gray-200 bg-white space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold text-[#0A2540] flex items-center gap-2 leading-tight">
              <span>Factura actual</span>
              <span
                data-testid="invoice-item-count"
                className="px-2 py-0.5 rounded-lg bg-[#EAF1FF] text-[#1E5EFF] text-sm font-extrabold tabular-nums"
              >
                ({totals.itemCount})
              </span>
            </h2>
            <p className="text-xs font-medium text-[#333333] tabular-nums">
              {totals.totalUnits} unidades · {nextInvoiceNumber}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1">
              <ArrowUpDown size={14} className="text-[#333333]" />
              <select
                aria-label="Ordenar productos en factura"
                value={invoiceSort}
                onChange={(e) => setInvoiceSort(e.target.value as typeof invoiceSort)}
                className="text-xs font-semibold text-[#333333] bg-[#F7F9FC] border border-slate-300 rounded-lg px-2 py-1"
              >
                <option value="agregado">Orden agregado</option>
                <option value="nombre">Nombre</option>
                <option value="precio">Mayor precio</option>
              </select>
            </div>

            {mobileSheetOpen && (
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Cerrar panel de factura"
                className="lg:hidden p-2 rounded-xl border border-slate-300 text-[#333333]"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        {/* Cliente compacto con botón claro "Editar cliente" */}
        <div
          className={`rounded-xl border p-2.5 transition-colors ${
            !customerValidation.valid && customerTouched
              ? 'border-[#F04438] bg-[#FEF3F2]/50'
              : 'border-slate-200 bg-[#F7F9FC]'
          }`}
        >
          <div className="flex items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div
                aria-hidden="true"
                className="w-9 h-9 rounded-full bg-[#EAF1FF] border border-[#C7D9FF] text-[#1E5EFF] text-sm font-extrabold flex items-center justify-center shrink-0"
              >
                {getUserInitial(customer.name)}
              </div>
              <div className="min-w-0 flex-1">
                <p
                  data-testid="invoice-customer-summary-name"
                  className="text-sm sm:text-base font-bold text-[#0A2540] truncate leading-tight"
                >
                  {formatDisplayName(customer.name, 'Cliente no registrado')}
                </p>
                <p className="text-xs font-medium text-[#333333] truncate tabular-nums">
                  {customer.documentType} {customer.documentNumber || '—'} ·{' '}
                  {customer.email || 'Sin correo'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCustomerForm((prev) => !prev)}
              aria-expanded={showCustomerForm}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#1E5EFF]/50 hover:bg-[#EAF1FF] hover:border-[#1E5EFF] text-xs sm:text-sm font-bold text-[#1E5EFF] inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap transition-colors"
            >
              <UserPlus size={15} />
              <span>{showCustomerForm ? 'Ocultar' : 'Editar cliente'}</span>
            </button>
          </div>

          {!customerValidation.valid && customerTouched && !showCustomerForm && (
            <p aria-live="polite" className="text-xs text-[#B42318] mt-1.5 font-bold">
              Completa los datos obligatorios del cliente para emitir.
            </p>
          )}

          {showCustomerForm && (
            <div className="absolute left-3 right-3 top-[calc(100%-6px)] z-30 bg-white rounded-xl border border-[#1E5EFF]/35 shadow-2xl p-3 max-h-[58vh] overflow-y-auto candyfe-scroll-blue space-y-2.5 text-xs">
              {/* Quick Consumidor Final chip & Frequent Customers selector */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCustomer({ ...CONSUMIDOR_FINAL_PRESET });
                    setCustomerTouched(false);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-[11px] font-semibold transition-colors"
                >
                  <RotateCcw size={11} />
                  <span>Consumidor Final</span>
                </button>

                <div className="flex items-center gap-1.5 min-w-0">
                  <label
                    htmlFor="frequent-customer-select"
                    className="text-[11px] font-semibold text-[#5B6770] whitespace-nowrap"
                  >
                    Clientes frecuentes:
                  </label>
                  <select
                    id="frequent-customer-select"
                    aria-label="Seleccionar cliente frecuente"
                    value=""
                    onChange={(e) => {
                      const found = customers.find((c) => c.documentNumber === e.target.value);
                      if (found) {
                        setCustomer({ ...found });
                        setCustomerTouched(false);
                      }
                    }}
                    className="text-[11px] border border-slate-200 rounded-lg px-2 py-1 bg-white max-w-[155px] text-[#0A2540]"
                  >
                    <option value="">Elegir cliente…</option>
                    {customers.map((c) => (
                      <option key={`${c.documentNumber}-${c.name}`} value={c.documentNumber}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Document Type & Number */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="customer-doctype-select"
                    className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                  >
                    Tipo de documento *
                  </label>
                  <select
                    id="customer-doctype-select"
                    value={customer.documentType}
                    onChange={(e) =>
                      setCustomer((prev) => ({
                        ...prev,
                        documentType: e.target.value as DocumentType,
                      }))
                    }
                    className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-[#1B1F24]"
                  >
                    <option value="CC">CC</option>
                    <option value="NIT">NIT</option>
                    <option value="CE">CE</option>
                    <option value="Pasaporte">Pasaporte</option>
                    <option value="TI">TI</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="customer-docnum-input"
                    className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                  >
                    Número de documento *
                  </label>
                  <input
                    id="customer-docnum-input"
                    type="text"
                    inputMode="numeric"
                    placeholder="Mínimo 6 dígitos"
                    value={customer.documentNumber}
                    onChange={(e) =>
                      setCustomer((prev) => ({
                        ...prev,
                        documentNumber: e.target.value.replace(/\D/g, ''),
                      }))
                    }
                    onBlur={() => setCustomerTouched(true)}
                    aria-invalid={Boolean((customerTouched || customer.documentNumber) && customerDocLiveError)}
                    aria-describedby="customer-doc-error"
                    className={`w-full px-2.5 py-1.5 text-xs rounded-lg border bg-white text-[#1B1F24] tabular-nums focus:outline-none focus-visible:ring-2 ${
                      (customerTouched || customer.documentNumber.length > 0) && customerDocLiveError
                        ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                        : 'border-slate-200 focus:border-[#1E5EFF] focus-visible:ring-[#1E5EFF]/25'
                    }`}
                  />
                  {(customerTouched || customer.documentNumber.length > 0) && customerDocLiveError && (
                    <p id="customer-doc-error" aria-live="polite" className="text-[11px] text-[#F04438] mt-0.5 font-medium">
                      {customerDocLiveError}
                    </p>
                  )}
                </div>
              </div>

              {/* Name / Razón social with live autocomplete */}
              <div className="relative">
                <label
                  htmlFor="customer-name-input"
                  className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                >
                  Nombre / Razón social *
                </label>
                <input
                  id="customer-name-input"
                  type="text"
                  autoComplete="off"
                  placeholder="Nombre completo o razón social"
                  value={customer.name}
                  onFocus={() => setShowCustomerSuggestions(true)}
                  onBlur={() => {
                    setCustomerTouched(true);
                    setTimeout(() => setShowCustomerSuggestions(false), 160);
                  }}
                  onChange={(e) => {
                    setCustomer((prev) => ({ ...prev, name: e.target.value }));
                    setShowCustomerSuggestions(true);
                  }}
                  aria-invalid={Boolean(customerNameLiveError)}
                  aria-describedby="customer-name-error"
                  className={`w-full px-2.5 py-1.5 text-xs rounded-lg border bg-white text-[#1B1F24] focus:outline-none focus-visible:ring-2 ${
                    customerNameLiveError
                      ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                      : 'border-slate-200 focus:border-[#1E5EFF] focus-visible:ring-[#1E5EFF]/25'
                  }`}
                />
                {showCustomerSuggestions && matchingCustomerSuggestions.length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Sugerencias de clientes guardados"
                    className="absolute left-0 right-0 mt-1 max-h-36 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg z-30 divide-y divide-slate-100"
                  >
                    {matchingCustomerSuggestions.map((c) => (
                      <button
                        key={`${c.documentNumber}-${c.name}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setCustomer({ ...c });
                          setShowCustomerSuggestions(false);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-[#EAF1FF]/70 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-semibold text-[#0A2540] truncate">{c.name}</span>
                        <span className="text-[10px] font-mono text-[#5B6770] shrink-0">
                          {c.documentType} {c.documentNumber}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <p
                  id="customer-name-error"
                  aria-live="polite"
                  className={`text-[11px] mt-0.5 min-h-[15px] ${
                    customerNameLiveError ? 'text-[#F04438] font-medium' : 'text-[#5B6770]'
                  }`}
                >
                  {customerNameLiveError ? 'Mínimo 3 caracteres' : 'Mínimo 3 caracteres.'}
                </p>
              </div>

              {/* Email & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="customer-email-input"
                    className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                  >
                    Correo electrónico *
                  </label>
                  <input
                    id="customer-email-input"
                    type="email"
                    placeholder="cliente@correo.co"
                    value={customer.email}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, email: e.target.value }))}
                    onBlur={() => setCustomerTouched(true)}
                    aria-invalid={Boolean((customerTouched || customer.email) && customerEmailLiveError)}
                    aria-describedby="customer-email-error"
                    className={`w-full px-2.5 py-1.5 text-xs rounded-lg border bg-white text-[#1B1F24] focus:outline-none focus-visible:ring-2 ${
                      (customerTouched || customer.email.length > 0) && customerEmailLiveError
                        ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                        : 'border-slate-200 focus:border-[#1E5EFF] focus-visible:ring-[#1E5EFF]/25'
                    }`}
                  />
                  {(customerTouched || customer.email.length > 0) && customerEmailLiveError && (
                    <p id="customer-email-error" aria-live="polite" className="text-[11px] text-[#F04438] mt-0.5 font-medium">
                      Ingresa un correo válido
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="customer-phone-input"
                    className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                  >
                    Teléfono
                  </label>
                  <input
                    id="customer-phone-input"
                    type="tel"
                    placeholder="310 000 0000"
                    value={customer.phone}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, phone: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-[#1B1F24] tabular-nums"
                  />
                </div>
              </div>

              {/* Address */}
              <div>
                <label
                  htmlFor="customer-address-input"
                  className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                >
                  Dirección
                </label>
                <input
                  id="customer-address-input"
                  type="text"
                  placeholder="Mostrador Principal — Bogotá"
                  value={customer.address}
                  onChange={(e) => setCustomer((prev) => ({ ...prev, address: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-[#1B1F24]"
                />
              </div>

              {/* City & Department */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="customer-city-input"
                    className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                  >
                    Ciudad
                  </label>
                  <input
                    id="customer-city-input"
                    type="text"
                    list="colombian-cities-list"
                    placeholder="Bogotá"
                    value={customer.city || ''}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, city: e.target.value }))}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-[#1B1F24]"
                  />
                  <datalist id="colombian-cities-list">
                    {COLOMBIAN_CITIES.map((city) => (
                      <option key={city} value={city} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="customer-dept-select"
                    className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                  >
                    Departamento
                  </label>
                  <select
                    id="customer-dept-select"
                    value={customer.department || 'Bogotá D.C.'}
                    onChange={(e) =>
                      setCustomer((prev) => ({ ...prev, department: e.target.value }))
                    }
                    className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-[#1B1F24]"
                  >
                    {COLOMBIAN_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Tax Regime & Economic Activity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="customer-regime-select"
                    className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                  >
                    Régimen tributario
                  </label>
                  <select
                    id="customer-regime-select"
                    value={customer.taxRegime || 'No responsable de IVA'}
                    onChange={(e) =>
                      setCustomer((prev) => ({
                        ...prev,
                        taxRegime: e.target.value as TaxRegime,
                      }))
                    }
                    className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-[#1B1F24]"
                  >
                    <option value="No responsable de IVA">No responsable de IVA</option>
                    <option value="Simplificado">Simplificado</option>
                    <option value="Común">Común</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="customer-activity-input"
                    className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                  >
                    Actividad económica
                  </label>
                  <input
                    id="customer-activity-input"
                    type="text"
                    placeholder="Ej. 4761 Comercio papelería"
                    value={customer.economicActivity || ''}
                    onChange={(e) =>
                      setCustomer((prev) => ({ ...prev, economicActivity: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-[#1B1F24]"
                  />
                </div>
              </div>

              {/* Customer Notes */}
              <div>
                <label
                  htmlFor="customer-notes-input"
                  className="block text-[11px] font-semibold text-[#1B1F24] mb-1"
                >
                  Notas del cliente
                </label>
                <textarea
                  id="customer-notes-input"
                  rows={2}
                  placeholder="Indicaciones de entrega o facturación…"
                  value={customer.notes || ''}
                  onChange={(e) => setCustomer((prev) => ({ ...prev, notes: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white text-[#1B1F24]"
                />
              </div>

              {/* Save checkbox & action buttons */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={saveCustomerForFuture}
                  onChange={(e) => setSaveCustomerForFuture(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#1E5EFF] rounded"
                />
                <span className="text-[11px] font-medium text-[#1B1F24]">
                  Guardar este cliente para futuras facturas
                </span>
              </label>

              <div className="flex flex-col sm:flex-row sm:justify-end gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setCustomer({
                      documentType: 'CC',
                      documentNumber: '',
                      name: '',
                      email: '',
                      address: '',
                      phone: '',
                      city: 'Bogotá',
                      department: 'Bogotá D.C.',
                      taxRegime: 'No responsable de IVA',
                      economicActivity: '',
                      notes: '',
                      isFrequent: false,
                    });
                    setCustomerTouched(true);
                  }}
                  className="w-full sm:w-auto px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#5B6770] text-[11px] font-semibold"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  disabled={!canSaveCustomerRecord}
                  onClick={() => {
                    setCustomerTouched(true);
                    if (!canSaveCustomerRecord) return;
                    onSaveCustomer(customer, saveCustomerForFuture);
                    setShowCustomerForm(false);
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-[11px] font-semibold transition-colors"
                >
                  <Save size={12} />
                  <span>Guardar cliente</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ZONA CENTRAL: Lista de productos con scroll (flex-1 overflow-y-auto min-h-0 p-4) */}
      <div
        data-testid="invoice-products-list"
        className="flex-1 overflow-y-auto min-h-0 p-4 bg-[#F7F9FC] candyfe-scroll-blue"
      >
        {sortedInvoiceItems.length === 0 ? (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center p-6 border border-dashed border-slate-300 rounded-xl bg-white">
            <ShoppingBag size={36} className="text-[#1E5EFF]/60 mb-3" />
            <p className="text-base font-bold text-[#0A2540]">
              Tu factura está vacía
            </p>
            <p className="text-sm font-medium text-[#333333] max-w-[290px] mt-1 leading-relaxed">
              Aún no has agregado productos. Busca en el centro o escanea un código para empezar.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {sortedInvoiceItems.map((item) => {
              const calc = calculateLineTotals(item);
              const prod = products.find((p) => p.id === item.productId);
              const currentStock = prod?.stock ?? item.availableStock;
              const remainingAfterSale = Math.max(0, currentStock - item.quantity);
              const isHighlighted = lastAddedId === item.productId;

              return (
                <div
                  key={item.productId}
                  data-invoice-item-id={item.productId}
                  className={`p-3 sm:p-3.5 border-b border-gray-200 last:border-b-0 transition-colors duration-300 ${
                    isHighlighted ? 'bg-[#EAF1FF]/70' : 'bg-white'
                  }`}
                >
                  <div className="flex items-start gap-2.5 sm:gap-3">
                    <ProductThumb
                      product={{
                        name: item.name,
                        image: item.image,
                        iconKey: item.iconKey,
                        category: 'Otros',
                      }}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            title={item.name}
                            className="text-lg font-bold text-[#0A2540] leading-snug line-clamp-2"
                          >
                            {item.name}
                          </p>
                          <p className="text-sm font-semibold text-[#333333] tabular-nums mt-0.5">
                            {formatCOP(item.unitPrice)} c/u ·{' '}
                            <span
                              className={
                                remainingAfterSale <= 5 ? 'text-[#B42318] font-bold' : ''
                              }
                            >
                              Quedarán {remainingAfterSale} uds
                            </span>
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItemWithUndo(item)}
                          aria-label={`Eliminar ${item.name} de la factura`}
                          title={`Eliminar ${item.name}`}
                          className="w-10 h-10 rounded-xl bg-[#FEF3F2] hover:bg-[#FEE4E2] border border-[#FECDCA] text-[#F04438] flex items-center justify-center shrink-0 transition-colors"
                        >
                          <Trash2 size={19} />
                        </button>
                      </div>

                      {/* Cantidad 40x40 + Descuento + Subtotal en negrita a la derecha */}
                      <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-1.5 sm:gap-2">
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateItemQty(item, -1)}
                            aria-label={`Disminuir cantidad de ${item.name}`}
                            className="w-10 h-10 rounded-xl border border-slate-300 bg-[#F7F9FC] hover:bg-slate-200 text-[#0A2540] flex items-center justify-center transition-colors"
                          >
                            <Minus size={18} />
                          </button>
                          <span className="min-w-[26px] sm:min-w-[30px] text-center text-lg font-extrabold text-[#0A2540] tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateItemQty(item, 1)}
                            aria-label={`Aumentar cantidad de ${item.name}`}
                            className="w-10 h-10 rounded-xl border border-slate-300 bg-[#F7F9FC] hover:bg-slate-200 text-[#0A2540] flex items-center justify-center transition-colors"
                          >
                            <Plus size={18} />
                          </button>
                        </div>

                        <div className="inline-flex items-center gap-1 shrink-0">
                          <span className="text-[11px] font-bold text-[#333333] hidden sm:inline">
                            Dto%
                          </span>
                          <span className="text-[11px] font-bold text-[#333333] sm:hidden">
                            -%
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            aria-label={`Descuento porcentual para ${item.name}`}
                            value={item.discountValue || ''}
                            placeholder="0"
                            onChange={(e) =>
                              updateItemDiscount(
                                item.productId,
                                'percent',
                                Math.min(100, Math.max(0, Number(e.target.value)))
                              )
                            }
                            className="w-10 sm:w-11 h-10 px-1 text-sm font-bold text-[#0A2540] rounded-xl border border-slate-300 bg-white tabular-nums text-right"
                          />
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-base sm:text-lg font-extrabold text-[#0A2540] tabular-nums whitespace-nowrap">
                            {formatCOP(calc.totalLine)}
                          </p>
                          {calc.discountAmount > 0 && (
                            <p className="text-xs font-semibold text-[#027A48] tabular-nums whitespace-nowrap">
                              -{formatCOP(calc.discountAmount)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* ZONA INFERIOR: Totales, métodos de pago, Pagado y Cobrar (flex-shrink-0) */}
      <div className="flex-shrink-0 bg-white border-t border-gray-200 z-10 px-4 py-2.5 space-y-2 max-h-[52vh] lg:max-h-none overflow-y-auto lg:overflow-visible">
        {/* Resumen + TOTAL A PAGAR gigante (>= 28px) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs sm:text-sm font-medium text-[#333333] tabular-nums gap-2">
            <span>
              Subtotal ({totals.itemCount} prod. · {totals.totalUnits} uds):{' '}
              <strong className="text-[#0A2540]">{formatCOP(totals.grossSubtotal)}</strong>
            </span>
            <span>
              IVA 19%: <strong className="text-[#0A2540]">{formatCOP(totals.ivaTotal)}</strong>
            </span>
          </div>
          {totals.totalDiscount > 0 && (
            <div className="flex justify-between text-xs sm:text-sm font-semibold text-[#027A48] tabular-nums">
              <span>Descuentos aplicados</span>
              <span>-{formatCOP(totals.totalDiscount)}</span>
            </div>
          )}
          <div className="flex justify-between items-center pt-1 border-t border-slate-200">
            <span className="text-sm sm:text-base font-extrabold text-[#0A2540]">
              TOTAL A PAGAR
            </span>
            <span
              data-testid="invoice-total"
              className="text-[28px] sm:text-[30px] leading-none font-extrabold text-[#1E5EFF] tabular-nums"
            >
              {formatCOP(totals.total)}
            </span>
          </div>
        </div>

        {/* Métodos de pago en cuadrícula compacta y muy clara */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'Efectivo', label: 'Efectivo', icon: Banknote },
              { id: 'Tarjeta', label: 'Tarjeta', icon: CreditCard },
              { id: 'Nequi', label: 'Nequi', icon: Smartphone },
              { id: 'Daviplata', label: 'Daviplata', icon: Smartphone },
              { id: 'Transferencia', label: 'Transferencia', icon: Landmark },
            ] as const
          ).map((pm) => {
            const Icon = pm.icon;
            const selected = paymentMethod === pm.id;
            return (
              <button
                key={pm.id}
                type="button"
                title={pm.id}
                aria-label={pm.id}
                onClick={() => setPaymentMethod(pm.id)}
                className={`min-h-[38px] py-1.5 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  selected
                    ? 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF]'
                    : 'bg-white border-slate-300 text-[#333333] hover:bg-slate-50'
                }`}
              >
                <Icon size={15} className="shrink-0" />
                <span className="whitespace-nowrap">{pm.label}</span>
              </button>
            );
          })}
        </div>

        {/* Pagado (COP) + Redondear a 100 + Cambio */}
        <div className="bg-[#F7F9FC] rounded-xl p-2 border border-slate-200 space-y-1.5">
          <div className="flex items-center gap-2.5">
            <label
              htmlFor="cash-paid-input"
              className="text-sm font-bold text-[#0A2540] whitespace-nowrap"
            >
              Pagado (COP)
            </label>
            <input
              id="cash-paid-input"
              type="number"
              min={0}
              value={amountPaidInput}
              onChange={(e) => {
                setRoundCashTo100(false);
                setAmountPaidInput(e.target.value);
              }}
              placeholder={String(totals.total)}
              className="flex-1 min-w-0 h-10 px-3 text-base font-extrabold text-[#0A2540] rounded-xl border border-slate-300 bg-white text-right tabular-nums focus:border-[#1E5EFF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none font-bold text-[#1E5EFF]">
              <input
                type="checkbox"
                checked={roundCashTo100}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setRoundCashTo100(checked);
                  if (checked) {
                    setAmountPaidInput(String(roundTo100(totals.total)));
                  }
                }}
                className="w-4 h-4 accent-[#1E5EFF] rounded"
              />
              <span>Redondear a 100</span>
            </label>

            <div className="tabular-nums font-bold">
              <span className="text-[#333333]">Cambio: </span>
              <strong className="text-[#027A48] text-base">{formatCOP(changeAmount)}</strong>
              {paymentMethod === 'Efectivo' && pendingBalance > 0 && totals.total > 0 && (
                <span className="ml-2 text-[#B42318]">
                  · Falta: {formatCOP(pendingBalance)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Main CTA: Botón azul "Emitir factura electrónica" + "Más opciones" (⋮) menu */}
        <div className="relative flex items-stretch gap-2">
          <button
            type="button"
            onClick={handleEmitirFactura}
            disabled={!canEmit || isEmittingFactura}
            title={
              !canEmit
                ? 'No tienes permisos para esta acción'
                : 'Emitir factura electrónica ante la DIAN'
            }
            className={`flex-1 min-h-[60px] py-3 px-4 rounded-xl text-white text-base font-extrabold tracking-wide inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              !canEmit || isEmittingFactura
                ? 'bg-slate-300 cursor-not-allowed'
                : 'bg-[#1E5EFF] hover:bg-[#164BE0]'
            }`}
          >
            {isEmittingFactura ? (
              <Loader2 size={20} className="shrink-0 animate-spin" />
            ) : (
              <Send size={20} className="shrink-0" />
            )}
            <span>
              {isEmittingFactura ? 'Emitiendo factura...' : 'Emitir factura electrónica'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowMoreOptionsMenu((prev) => !prev)}
            aria-label="Más opciones"
            aria-expanded={showMoreOptionsMenu}
            title="Más opciones (Borrador, Vista previa, Imprimir, Enviar, Vaciar)"
            className="relative z-40 min-h-[60px] w-14 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] flex items-center justify-center shrink-0 transition-colors"
          >
            <MoreVertical size={22} />
          </button>

          {showMoreOptionsMenu && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setShowMoreOptionsMenu(false)}
                className="fixed inset-0 z-30"
              />
              <div
                role="menu"
                aria-label="Más opciones de factura"
                className="absolute bottom-full right-0 mb-2 w-64 bg-white rounded-xl border border-slate-200 shadow-xl py-2 z-40 divide-y divide-slate-100"
              >
                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!canDraft}
                    onClick={() => {
                      setShowMoreOptionsMenu(false);
                      handleSaveDraftClick();
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-semibold text-[#0A2540] hover:bg-[#F7F9FC] disabled:opacity-45 flex items-center gap-2.5"
                  >
                    <Save size={16} className="text-[#1E5EFF]" />
                    <span>Guardar borrador</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={invoiceItems.length === 0}
                    onClick={() => {
                      setShowMoreOptionsMenu(false);
                      setPreviewModalMode('preview');
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-semibold text-[#0A2540] hover:bg-[#F7F9FC] disabled:opacity-45 flex items-center gap-2.5"
                  >
                    <Eye size={16} className="text-[#333333]" />
                    <span>Vista previa</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={invoiceItems.length === 0}
                    onClick={() => {
                      setShowMoreOptionsMenu(false);
                      setPreviewModalMode('print');
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-semibold text-[#0A2540] hover:bg-[#F7F9FC] disabled:opacity-45 flex items-center gap-2.5"
                  >
                    <Printer size={16} className="text-[#333333]" />
                    <span>Imprimir</span>
                  </button>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!canSendInvoice || invoiceItems.length === 0}
                    title={
                      !canSendInvoice
                        ? 'Solo el cajero o administrador pueden enviar facturas'
                        : 'Enviar por correo'
                    }
                    onClick={() => {
                      setShowMoreOptionsMenu(false);
                      setSendModalState({
                        invoice:
                          emittedInvoicePreview ||
                          buildCurrentInvoice('Aceptada', nextInvoiceNumber),
                        channel: 'correo',
                      });
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-semibold text-[#1E5EFF] hover:bg-[#EAF1FF]/60 disabled:opacity-45 flex items-center gap-2.5"
                  >
                    <Mail size={16} />
                    <span>Enviar por correo</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!canSendInvoice || invoiceItems.length === 0}
                    title={
                      !canSendInvoice
                        ? 'Solo el cajero o administrador pueden enviar facturas'
                        : 'Enviar por WhatsApp'
                    }
                    onClick={() => {
                      setShowMoreOptionsMenu(false);
                      setSendModalState({
                        invoice:
                          emittedInvoicePreview ||
                          buildCurrentInvoice('Aceptada', nextInvoiceNumber),
                        channel: 'whatsapp',
                      });
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-semibold text-[#027A48] hover:bg-[#ECFDF3] disabled:opacity-45 flex items-center gap-2.5"
                  >
                    <WhatsAppIcon size={16} />
                    <span>Enviar por WhatsApp</span>
                  </button>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={invoiceItems.length === 0}
                    onClick={() => {
                      setShowMoreOptionsMenu(false);
                      setConfirmClearModal(true);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-bold text-[#F04438] hover:bg-[#FEF3F2] disabled:opacity-45 flex items-center gap-2.5"
                  >
                    <Trash2 size={16} />
                    <span>Vaciar factura</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );

  const activePreviewInvoice =
    emittedInvoicePreview || buildCurrentInvoice('Borrador', nextInvoiceNumber);

  return (
    <>
      {isDesktop ? (
        /* DESKTOP 2-COLUMN LAYOUT (>= 1024px): Izquierda Productos + Derecha Factura */
        <div className="flex flex-row h-[calc(100vh-64px)] overflow-hidden">
          <div className="flex-1 min-w-0 h-full">{columnDisponibles}</div>
          <div
            data-testid="invoice-panel"
            className="w-[480px] xl:w-[510px] shrink-0 h-full border-l border-slate-200"
          >
            {columnFacturaContent}
          </div>
        </div>
      ) : (
        /* MOBILE / TABLET LAYOUT (< 1024px, including 390px) */
        <div className="flex flex-col h-[calc(100vh-64px)] overflow-hidden">
          {/* Top 2 tabs */}
          <div
            role="tablist"
            aria-label="Secciones de facturación"
            className="grid grid-cols-2 bg-white border-b border-slate-200 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'disponibles'}
              onClick={() => setMobileTab('disponibles')}
              className={`py-3 px-3 text-sm font-bold border-b-2 transition-colors whitespace-nowrap ${
                mobileTab === 'disponibles'
                  ? 'border-[#1E5EFF] text-[#1E5EFF] bg-[#EAF1FF]/40'
                  : 'border-transparent text-[#333333]'
              }`}
            >
              Productos ({disponiblesStrictCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'factura'}
              onClick={() => {
                setMobileTab('factura');
                setMobileSheetOpen(true);
              }}
              className={`py-3 px-3 text-sm font-bold border-b-2 transition-colors whitespace-nowrap ${
                mobileTab === 'factura'
                  ? 'border-[#1E5EFF] text-[#1E5EFF] bg-[#EAF1FF]/40'
                  : 'border-transparent text-[#333333]'
              }`}
            >
              Factura ({totals.itemCount})
            </button>
          </div>

          {/* Active Tab Content */}
          <div className="flex-1 min-h-0 overflow-hidden pb-16">
            {columnDisponibles}
          </div>

          {/* Compact Floating Bottom Bar (<= 15% mobile viewport) */}
          <div className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(10,37,64,0.1)] px-4 py-2.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#333333] font-semibold tabular-nums">
                ({totals.itemCount}) productos · {totals.totalUnits} uds
              </p>
              <p className="text-lg font-extrabold text-[#1E5EFF] tabular-nums leading-tight">
                {formatCOP(totals.total)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#1E5EFF] text-white text-sm font-bold whitespace-nowrap"
            >
              Ver factura
            </button>
          </div>

          {/* Mobile 90vh Bottom Sheet for Factura */}
          {mobileSheetOpen && (
            <div className="fixed inset-0 z-50 flex flex-col justify-end bg-[#0A2540]/50">
              <div className="h-[90vh] bg-white rounded-t-2xl overflow-hidden shadow-2xl flex flex-col">
                {columnFacturaContent}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal flotante: Productos por acabarse */}
      {showLowStockModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="low-stock-modal-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#FFFBEB] border border-[#FCD34D] text-[#D97706] flex items-center justify-center shrink-0">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 id="low-stock-modal-title" className="text-lg font-extrabold text-[#0A2540]">
                    Productos por acabarse ({porAcabarseStrictCount})
                  </h3>
                  <p className="text-xs font-medium text-[#333333]">
                    Artículos con inventario crítico o agotado que requieren reposición.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLowStockModal(false)}
                aria-label="Cerrar modal de productos por acabarse"
                className="w-10 h-10 rounded-xl hover:bg-slate-100 text-[#333333] flex items-center justify-center"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto candyfe-scroll-blue p-4 space-y-3 bg-[#F7F9FC]">
              {porAcabarseProducts.length === 0 ? (
                <div className="p-8 text-center text-sm font-medium text-[#333333] bg-white rounded-xl border border-slate-200">
                  No hay productos por acabarse en este momento.
                </div>
              ) : (
                porAcabarseProducts.map((p) => {
                  const isOut = p.stock <= 0;
                  const faltan = getMissingUnitsToMinimum(p.stock, p.minStock);
                  return (
                    <div
                      key={p.id}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isOut
                          ? 'bg-slate-100 border-slate-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ProductThumb product={p} size="md" />
                        <div className="min-w-0">
                          <p className="text-base font-bold text-[#0A2540] truncate">
                            {p.name}
                          </p>
                          <p className="text-xs font-semibold text-[#333333] mt-0.5">
                            {p.category} ·{' '}
                            <span className="text-[#1E5EFF] font-extrabold text-sm">
                              {formatCOP(getProductPriceByList(p, priceList))}
                            </span>
                          </p>
                          <p className="text-xs font-bold mt-1 text-[#B42318]">
                            {isOut
                              ? 'AGOTADO · 0 unidades'
                              : `Stock: ${p.stock} / mín ${p.minStock} · ${
                                  faltan > 0 ? `Faltan ${faltan} uds` : 'Nivel crítico'
                                }`}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={isOut}
                        onClick={() => {
                          addProductToInvoice(p);
                          setShowLowStockModal(false);
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:text-[#333333] disabled:cursor-not-allowed text-white text-sm font-bold whitespace-nowrap shrink-0"
                      >
                        {isOut ? 'AGOTADO' : 'Agregar +'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowLowStockModal(false);
                  onNavigateToProducts();
                }}
                className="text-sm font-bold text-[#1E5EFF] hover:underline"
              >
                Ir al módulo de Productos
              </button>
              <button
                type="button"
                onClick={() => setShowLowStockModal(false)}
                className="min-h-[42px] px-5 py-2 rounded-xl border border-slate-300 text-sm font-bold text-[#0A2540] hover:bg-slate-50"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Depleted Product Warning Modal */}
      {depletedProductPrompt && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFFAEB] text-[#F79009] flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0A2540]">
                  Este producto está agotado
                </h3>
                <p className="text-xs text-[#5B6770] mt-1">
                  <strong>{depletedProductPrompt.name}</strong> registra 0 unidades en inventario. ¿Deseas agregarlo de todas formas con stock en 0?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setDepletedProductPrompt(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const prod = depletedProductPrompt;
                  setDepletedProductPrompt(null);
                  addProductToInvoice(prod, true);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#1E5EFF] text-white text-xs font-semibold"
              >
                Continuar con stock 0
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm remove when decrementing to 0 */}
      {confirmRemoveZeroItem && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-5">
            <h3 className="text-sm font-bold text-[#0A2540]">
              ¿Eliminar producto de la factura?
            </h3>
            <p className="text-xs text-[#5B6770] mt-1">
              La cantidad de <strong>{confirmRemoveZeroItem.name}</strong> llegó a 0. ¿Deseas retirarlo de la factura actual?
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setConfirmRemoveZeroItem(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770]"
              >
                Mantener en 1
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmRemoveZeroItem;
                  setConfirmRemoveZeroItem(null);
                  removeItemWithUndo(target);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#F04438] text-white text-xs font-semibold"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm clear entire invoice */}
      {confirmClearModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-5">
            <h3 className="text-sm font-bold text-[#0A2540]">
              ¿Vaciar factura actual?
            </h3>
            <p className="text-xs text-[#5B6770] mt-1">
              Se eliminarán los {totals.itemCount} productos agregados a la factura en curso.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                type="button"
                onClick={() => setConfirmClearModal(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setInvoiceItems([]);
                  setAmountPaidInput('');
                  setConfirmClearModal(false);
                  onToast('info', 'Factura vaciada correctamente');
                }}
                className="px-3.5 py-2 rounded-xl bg-[#F04438] text-white text-xs font-semibold"
              >
                Vaciar factura
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Visual Barcode Scanner Modal */}
      {showScannerModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ScanBarcode size={18} className="text-[#1E5EFF]" />
                <h3 className="text-base font-bold text-[#0A2540]">
                  Escáner de código de barras
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowScannerModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X size={16} />
              </button>
            </div>
            <div className="bg-[#0A2540] rounded-xl p-5 flex flex-col items-center justify-center mb-4 relative overflow-hidden">
              <div className="w-48 h-20 border-2 border-[#1E5EFF] rounded-lg flex items-center justify-center relative">
                <div className="w-full h-0.5 bg-[#F04438] animate-pulse" />
              </div>
              <p className="text-[11px] text-blue-100 mt-2">
                Lectura óptica lista · Escanea o digita el código EAN-13 / SKU
              </p>
            </div>
            <form onSubmit={handleBarcodeSubmit} className="space-y-3">
              <input
                type="text"
                autoFocus
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Ej: 7702111450050 o CF-ESC-001"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-200 focus:border-[#1E5EFF]"
              />
              <div className="flex flex-wrap gap-1.5">
                <span className="text-[11px] text-[#5B6770] w-full">Prueba rápida:</span>
                {activeProducts.slice(0, 3).map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => setBarcodeInput(sample.barcode)}
                    className="px-2 py-1 rounded bg-[#EAF1FF] text-[#1E5EFF] text-[11px] font-mono"
                  >
                    {sample.barcode}
                  </button>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowScannerModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770]"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#1E5EFF] text-white text-xs font-semibold"
                >
                  Agregar producto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DIAN Electronic Invoice Simulation Modal */}
      {dianStep > 0 && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/55 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-6">
            <h3 className="text-base font-bold text-[#0A2540] mb-1">
              Emisión Factura Electrónica DIAN
            </h3>
            <p className="text-xs text-[#5B6770] mb-4">
              Validación en tiempo real bajo estándar UBL 2.1
            </p>

            <div className="space-y-2.5">
              {[
                { step: 1, label: 'Generando documento XML UBL 2.1' },
                { step: 2, label: 'Firmando con certificado digital GSE' },
                { step: 3, label: 'Transmitiendo a servicios web DIAN' },
                { step: 4, label: 'Factura aceptada · CUFE asignado' },
              ].map((s) => {
                const done = dianStep > s.step || (dianStep === 4 && s.step === 4);
                const active = dianStep === s.step && dianStep < 4;
                return (
                  <div
                    key={s.step}
                    className={`flex items-center gap-3 p-2.5 rounded-xl border text-xs ${
                      done
                        ? 'bg-[#ECFDF3] border-[#ABEFC6] text-[#027A48] font-semibold'
                        : active
                          ? 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF] font-semibold'
                          : 'bg-slate-50 border-slate-200 text-[#5B6770]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 size={16} className="shrink-0" />
                    ) : active ? (
                      <Loader2 size={16} className="animate-spin shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-slate-300 shrink-0" />
                    )}
                    <span>{s.label}</span>
                  </div>
                );
              })}
            </div>

            {dianResultStatus === 'Aceptada' && emittedInvoicePreview && (
              <div className="mt-4 pt-4 border-t border-slate-200 space-y-3">
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] text-xs font-bold break-all"
                >
                  Factura aprobada. CUFE: {emittedInvoicePreview.cufe}
                </div>

                <div className="p-3 rounded-xl bg-[#F7F9FC] border border-slate-200 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#0A2540]">
                      Factura {emittedInvoicePreview.number} · {formatCOP(emittedInvoicePreview.total)}
                    </p>
                    <DeliveryStatusBadge status={emittedInvoicePreview.deliveryStatus} />
                  </div>
                  <p className="font-mono text-[10px] text-[#5B6770] break-all">
                    CUFE: {emittedInvoicePreview.cufe}
                  </p>
                </div>

                {/* 3 Delivery & Print options */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={!canSendInvoice}
                    title={
                      !canSendInvoice
                        ? 'Solo el cajero o administrador pueden enviar facturas'
                        : 'Enviar factura electrónica por correo'
                    }
                    onClick={() =>
                      setSendModalState({
                        invoice: emittedInvoicePreview,
                        channel: 'correo',
                      })
                    }
                    className="py-2.5 px-3 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Mail size={14} />
                    <span>Enviar por correo</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canSendInvoice}
                    title={
                      !canSendInvoice
                        ? 'Solo el cajero o administrador pueden enviar facturas'
                        : 'Enviar factura electrónica por WhatsApp'
                    }
                    onClick={() =>
                      setSendModalState({
                        invoice: emittedInvoicePreview,
                        channel: 'whatsapp',
                      })
                    }
                    className="py-2.5 px-3 rounded-xl bg-[#25D366] hover:bg-[#1FB858] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <WhatsAppIcon size={14} />
                    <span>Enviar por WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDianStep(0);
                      setPreviewModalMode('print');
                    }}
                    className="py-2.5 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#0A2540] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Printer size={14} />
                    <span>Imprimir</span>
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setDianStep(0);
                      setEmittedInvoicePreview(null);
                    }}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold"
                  >
                    Nueva venta
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Alerta de error de conexión con el servidor */}
      {emitAlert?.type === 'error' && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="emit-error-alert-title"
        >
          <div className="bg-white rounded-xl border border-[#FECDCA] shadow-2xl max-w-sm w-full p-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3F2] text-[#F04438] flex items-center justify-center shrink-0">
                <AlertCircle size={20} />
              </div>
              <div className="min-w-0">
                <h3 id="emit-error-alert-title" className="text-base font-bold text-[#0A2540]">
                  Error de emisión
                </h3>
                <p className="text-sm font-semibold text-[#B42318] mt-1">
                  {emitAlert.message}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setEmitAlert(null)}
                className="px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-bold"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Preview / POS Print Modal */}
      {previewModalMode && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2">
                <FileText size={18} className="text-[#1E5EFF]" />
                <h3 className="text-sm font-bold text-[#0A2540]">
                  {previewModalMode === 'print'
                    ? 'Impresión de factura'
                    : 'Vista previa de factura'}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-xs">
                  {(['80mm', '58mm', 'carta'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setPrintFormat(fmt)}
                      className={`px-2.5 py-1 rounded-md font-semibold uppercase ${
                        printFormat === fmt
                          ? 'bg-white text-[#1E5EFF] shadow-xs'
                          : 'text-[#5B6770]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewModalMode(null);
                    setEmittedInvoicePreview(null);
                  }}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-[#5B6770]"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-slate-100 flex justify-center">
              <div
                className={`bg-white border border-slate-200 shadow-sm p-5 text-[#1B1F24] ${
                  printFormat === '58mm'
                    ? 'w-[260px] text-[11px]'
                    : printFormat === '80mm'
                      ? 'w-[340px] text-xs'
                      : 'w-full max-w-[640px] text-xs'
                }`}
              >
                <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
                  <p
                    data-testid="receipt-store-name"
                    className="text-sm font-extrabold text-[#0A2540]"
                  >
                    {formatDisplayName(storeConfig.businessName, 'Sin nombre')}
                  </p>
                  <p>NIT: {storeConfig.nit}</p>
                  <p>{storeConfig.regime}</p>
                  <p>{storeConfig.address}</p>
                  <p>{storeConfig.city}</p>
                  <p className="mt-1 font-semibold">
                    Resolución DIAN {storeConfig.dianResolution}
                  </p>
                  <p>
                    Autorizada {storeConfig.dianPrefix}-{storeConfig.dianRangeFrom} al{' '}
                    {storeConfig.dianPrefix}-{storeConfig.dianRangeTo}
                  </p>
                </div>

                <div className="space-y-0.5 border-b border-dashed border-slate-300 pb-2.5 mb-2.5">
                  <p>
                    <strong>Factura:</strong> {activePreviewInvoice.number}
                  </p>
                  <p>
                    <strong>Fecha:</strong> {formatDateTimeCO(activePreviewInvoice.date)}
                  </p>
                  <p data-testid="receipt-customer-name">
                    <strong>Cliente:</strong>{' '}
                    {formatDisplayName(activePreviewInvoice.customer.name, 'Cliente no registrado')}
                  </p>
                  <p>
                    <strong>{activePreviewInvoice.customer.documentType}:</strong>{' '}
                    {activePreviewInvoice.customer.documentNumber || '—'}
                  </p>
                  <p>
                    <strong>Atendido por:</strong>{' '}
                    {formatDisplayName(activePreviewInvoice.cashierName, 'Sin nombre')}
                  </p>
                </div>

                <table className="w-full mb-3">
                  <thead>
                    <tr className="border-b border-slate-300 text-left">
                      <th className="py-1">Producto</th>
                      <th className="py-1 text-center">Cant</th>
                      <th className="py-1 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activePreviewInvoice.items.map((it) => {
                      const c = calculateLineTotals(it);
                      return (
                        <tr key={it.productId}>
                          <td className="py-1.5 pr-1">
                            <p className="font-medium">
                              {formatDisplayName(it.name, 'Sin nombre')}
                            </p>
                            <p className="text-[10px] text-[#5B6770] tabular-nums">
                              {formatCOP(it.unitPrice)} {it.ivaRate > 0 ? '(IVA 19%)' : '(Exento)'}
                            </p>
                          </td>
                          <td className="py-1.5 text-center tabular-nums">{it.quantity}</td>
                          <td className="py-1.5 text-right font-semibold tabular-nums">
                            {formatCOP(c.totalLine)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1 tabular-nums">
                  <div className="flex justify-between">
                    <span>Subtotal gravable/base:</span>
                    <span>{formatCOP(activePreviewInvoice.subtotal)}</span>
                  </div>
                  {activePreviewInvoice.totalDiscount > 0 && (
                    <div className="flex justify-between text-[#12B76A]">
                      <span>Descuentos:</span>
                      <span>-{formatCOP(activePreviewInvoice.totalDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>IVA 19%:</span>
                    <span>{formatCOP(activePreviewInvoice.ivaTotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-extrabold text-[#0A2540] pt-1 border-t border-slate-200">
                    <span>TOTAL COP:</span>
                    <span>{formatCOP(activePreviewInvoice.total)}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span>Método: {activePreviewInvoice.paymentMethod}</span>
                    <span>Pagado: {formatCOP(activePreviewInvoice.amountPaid)}</span>
                  </div>
                  {activePreviewInvoice.change > 0 && (
                    <div className="flex justify-between font-semibold">
                      <span>Cambio:</span>
                      <span>{formatCOP(activePreviewInvoice.change)}</span>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-dashed border-slate-300 flex flex-col items-center text-center gap-2">
                  <QrCodeVisual
                    value={activePreviewInvoice.cufe || activePreviewInvoice.number}
                    size={72}
                  />
                  <p className="font-mono text-[9px] text-[#5B6770] break-all">
                    CUFE: {activePreviewInvoice.cufe || 'VISTA PREVIA BORRADOR'}
                  </p>
                  <p className="text-[10px] text-[#5B6770]">
                    Gracias por tu compra en {formatDisplayName(storeConfig.businessName, 'Sin nombre')}
                  </p>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 flex flex-wrap justify-between gap-2 no-print">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!canSendInvoice || !emittedInvoicePreview}
                  title={
                    !canSendInvoice
                      ? 'Solo el cajero o administrador pueden enviar facturas'
                      : !emittedInvoicePreview
                        ? 'Emite la factura primero para enviarla'
                        : 'Enviar factura por correo'
                  }
                  onClick={() =>
                    emittedInvoicePreview &&
                    setSendModalState({
                      invoice: emittedInvoicePreview,
                      channel: 'correo',
                    })
                  }
                  className="px-3.5 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Mail size={14} />
                  <span>Enviar por correo</span>
                </button>
                <button
                  type="button"
                  disabled={!canSendInvoice || !emittedInvoicePreview}
                  title={
                    !canSendInvoice
                      ? 'Solo el cajero o administrador pueden enviar facturas'
                      : !emittedInvoicePreview
                        ? 'Emite la factura primero para enviarla'
                        : 'Enviar factura por WhatsApp'
                  }
                  onClick={() =>
                    emittedInvoicePreview &&
                    setSendModalState({
                      invoice: emittedInvoicePreview,
                      channel: 'whatsapp',
                    })
                  }
                  className="px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1FB858] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <WhatsAppIcon size={14} />
                  <span>Enviar por WhatsApp</span>
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewModalMode(null);
                    setEmittedInvoicePreview(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770]"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl bg-[#0A2540] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer size={14} />
                  Imprimir ahora
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Send Invoice Modal (Email / WhatsApp / Both) */}
      {sendModalState && (
        <SendInvoiceModal
          invoice={sendModalState.invoice}
          initialChannel={sendModalState.channel}
          storeConfig={storeConfig}
          templates={messageTemplates}
          onSaveTemplates={onSaveTemplates}
          savedCustomerMessage={
            customers.find((c) =>
              sendModalState.invoice.customer.documentNumber
                ? c.documentNumber === sendModalState.invoice.customer.documentNumber
                : c.name === sendModalState.invoice.customer.name
            )?.lastCustomMessage
          }
          onClose={() => setSendModalState(null)}
          onConfirmSend={(payload) => {
            onSendInvoice(sendModalState.invoice, payload);
            setEmittedInvoicePreview((prev) =>
              prev && prev.id === sendModalState.invoice.id
                ? {
                    ...prev,
                    deliveryStatus: computeNextDeliveryStatus(
                      prev.deliveryStatus,
                      payload.channel
                    ),
                  }
                : prev
            );
          }}
          onToast={onToast}
        />
      )}
    </>
  );
}
