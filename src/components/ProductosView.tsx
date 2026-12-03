import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  GitCompare,
  History,
  LayoutGrid,
  List,
  Maximize2,
  MoreVertical,
  Package,
  Plus,
  Printer,
  RotateCcw,
  ScanBarcode,
  Search,
  Share2,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AuditEntry,
  Category,
  Invoice,
  Product,
  ProductTag,
  SavedFilter,
  TrashItem,
  User,
} from '../types';
import {
  calculateSuggestedRestock,
  canPerformAction,
  formatDisplayName,
  getStockStatus,
  getStockStatusMeta,
  getStockUrgencyRank,
  suggestAlternativeSku,
  validateProductName,
} from '../utils/businessLogic';
import { formatCOP, formatDateCO, formatDateTimeCO } from '../utils/formatters';
import { IMG_CUADERNOS, IMG_ESCRITURA, IMG_PAPEL_OFICINA } from '../data/seedData';
import {
  BarcodeVisual,
  ProductThumb,
  QrCodeVisual,
  SkeletonRows,
  StockProgressBar,
  StockStatusBadge,
} from './ui/SharedUI';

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

interface ProductosViewProps {
  currentUser: User;
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  trash: TrashItem[];
  setTrash: React.Dispatch<React.SetStateAction<TrashItem[]>>;
  invoices: Invoice[];
  auditLog: AuditEntry[];
  onAddAudit: (action: string, entity: string, detail: string) => void;
  onSyncProductInInvoice?: (product: Product) => void;
  onAddToInvoice: (product: Product) => void;
  onToast: (
    type: 'success' | 'error' | 'warning' | 'info',
    message: string,
    undo?: () => void
  ) => void;
  focusedProductId?: string | null;
  onClearFocusedProduct?: () => void;
  externalOpenCreate?: boolean;
  onClearExternalOpenCreate?: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function ProductosView({
  currentUser,
  products,
  setProducts,
  trash,
  setTrash,
  invoices,
  auditLog,
  onAddAudit,
  onSyncProductInInvoice,
  onAddToInvoice,
  onToast,
  focusedProductId,
  onClearFocusedProduct,
  externalOpenCreate,
  onClearExternalOpenCreate,
  searchInputRef,
}: ProductosViewProps) {
  const canCreate = canPerformAction(currentUser.role, 'create_product');
  const canEdit = canPerformAction(currentUser.role, 'edit_product');
  const canDelete = canPerformAction(currentUser.role, 'delete_product');
  const canImport = canPerformAction(currentUser.role, 'import_products');
  const canAdjust = canPerformAction(currentUser.role, 'adjust_stock');

  // Search & filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas');
  const [statusFilter, setStatusFilter] = useState<string>('Todos');
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [ivaFilter, setIvaFilter] = useState<'Todos' | '19' | '0'>('Todos');
  const [unitFilter, setUnitFilter] = useState<string>('Todas');
  const [sortBy, setSortBy] = useState<'nombre' | 'precio' | 'stock' | 'categoria' | 'fecha' | 'urgencia'>('urgencia');
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([
    { id: 'sf-1', name: 'Críticos < mínimo', category: 'Todas', status: 'Por acabarse', priceMin: '', priceMax: '' },
    { id: 'sf-2', name: 'Escritura económica', category: 'Escritura', status: 'Todos', priceMin: '', priceMax: '3000' },
  ]);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);

  // Density & pagination
  const [viewMode, setViewMode] = useState<'comoda' | 'compacta' | 'galeria'>('comoda');
  const [isLoadingSim, setIsLoadingSim] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = viewMode === 'galeria' ? 12 : 10;

  // Configurable columns
  const [visibleCols, setVisibleCols] = useState({
    sku: true,
    barcode: false,
    category: true,
    price: true,
    iva: true,
    stock: true,
    minStock: true,
    status: true,
  });
  const [showColMenu, setShowColMenu] = useState(false);
  const [showQuickActions, setShowQuickActions] = useState(false);

  // Multi-selection & comparator
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Modals & Drawers
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailTab, setDetailTab] = useState<'info' | 'inventario' | 'facturas' | 'historial' | 'relacionados'>('info');
  const [detailZoomImg, setDetailZoomImg] = useState<string | null>(null);
  const [labelPrintProduct, setLabelPrintProduct] = useState<{ product: Product; width: '58mm' | '80mm' } | null>(null);

  const [formDrawerOpen, setFormDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [inlineEditName, setInlineEditName] = useState('');

  const [adjustStockTarget, setAdjustStockTarget] = useState<Product | null>(null);
  const [adjustDelta, setAdjustDelta] = useState<string>('10');
  const [adjustReason, setAdjustReason] = useState('Reposición de proveedor');

  const [bulkStockModal, setBulkStockModal] = useState(false);
  const [bulkStockValue, setBulkStockValue] = useState('10');

  // Delete 3s countdown modal
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [deleteCountdown, setDeleteCountdown] = useState(3);

  // Trash, History, Import Modals
  const [showTrashModal, setShowTrashModal] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  const localSearchRef = useRef<HTMLInputElement | null>(null);
  const effectiveSearchRef = searchInputRef || localSearchRef;

  useEffect(() => {
    if (focusedProductId) {
      const target = products.find((p) => p.id === focusedProductId);
      if (target) {
        setDetailProduct(target);
        setDetailTab('inventario');
      }
      onClearFocusedProduct?.();
    }
  }, [focusedProductId, products, onClearFocusedProduct]);

  useEffect(() => {
    if (externalOpenCreate && canCreate) {
      openCreateDrawer();
      onClearExternalOpenCreate?.();
    }
  }, [externalOpenCreate, canCreate]);

  // 3s Countdown effect when delete modal is open
  useEffect(() => {
    if (!deleteTarget && !bulkDeleteOpen) return;
    setDeleteCountdown(3);
    const interval = setInterval(() => {
      setDeleteCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [deleteTarget, bulkDeleteOpen]);

  // Product KPIs
  const kpis = useMemo(() => {
    let activos = 0;
    let inactivos = 0;
    let porAcabarse = 0;
    let bajoStock = 0;
    let saludables = 0;
    let agotados = 0;
    let valorInventario = 0;
    let totalUnidades = 0;

    for (const p of products) {
      if (p.active) activos++;
      else inactivos++;
      valorInventario += p.price * p.stock;
      totalUnidades += p.stock;
      const st = getStockStatus(p.stock, p.minStock);
      if (st === 'por_acabarse') porAcabarse++;
      else if (st === 'bajo_stock') bajoStock++;
      else if (st === 'saludable') saludables++;
      else agotados++;
    }

    return {
      total: products.length,
      activos,
      inactivos,
      porAcabarse,
      bajoStock,
      saludables,
      agotados,
      valorInventario,
      totalUnidades,
    };
  }, [products]);

  const uniqueUnits = useMemo(
    () => Array.from(new Set(products.map((p) => p.unit))),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minP = priceMin ? Number(priceMin) : null;
    const maxP = priceMax ? Number(priceMax) : null;

    return products
      .filter((p) => {
        if (q) {
          const hit =
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.barcode.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (categoryFilter !== 'Todas' && p.category !== categoryFilter) return false;
        if (ivaFilter === '19' && p.ivaRate !== 0.19) return false;
        if (ivaFilter === '0' && p.ivaRate !== 0) return false;
        if (unitFilter !== 'Todas' && p.unit !== unitFilter) return false;
        if (minP !== null && p.price < minP) return false;
        if (maxP !== null && p.price > maxP) return false;

        const st = getStockStatus(p.stock, p.minStock);
        if (statusFilter === 'Activos' && !p.active) return false;
        if (statusFilter === 'Inactivos' && p.active) return false;
        if (statusFilter === 'Por acabarse' && st !== 'por_acabarse') return false;
        if (statusFilter === 'Bajo stock' && st !== 'bajo_stock') return false;
        if (statusFilter === 'Saludables' && st !== 'saludable') return false;
        if (statusFilter === 'Agotados' && st !== 'agotado') return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'precio') return a.price - b.price;
        if (sortBy === 'stock') return a.stock - b.stock;
        if (sortBy === 'categoria') return a.category.localeCompare(b.category, 'es');
        if (sortBy === 'fecha') return b.updatedAt.localeCompare(a.updatedAt);
        if (sortBy === 'urgencia') return getStockUrgencyRank(a) - getStockUrgencyRank(b);
        return a.name.localeCompare(b.name, 'es');
      });
  }, [
    products,
    search,
    categoryFilter,
    statusFilter,
    priceMin,
    priceMax,
    ivaFilter,
    unitFilter,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const paginatedProducts = filteredProducts.slice((page - 1) * pageSize, page * pageSize);

  const productHasInvoices = (productId: string) =>
    invoices.some((inv) => inv.items.some((it) => it.productId === productId));

  const clearAllFilters = () => {
    setSearch('');
    setCategoryFilter('Todas');
    setStatusFilter('Todos');
    setPriceMin('');
    setPriceMax('');
    setIvaFilter('Todos');
    setUnitFilter('Todas');
    setPage(1);
  };

  const handleSaveCurrentFilter = () => {
    const name = `${categoryFilter === 'Todas' ? 'Todo' : categoryFilter} · ${statusFilter}`;
    const next: SavedFilter = {
      id: `sf-${Date.now()}`,
      name,
      category: categoryFilter,
      status: statusFilter,
      priceMin,
      priceMax,
    };
    setSavedFilters((prev) => [next, ...prev]);
    onToast('success', `Filtro "${name}" guardado`);
  };

  // Export CSV helper
  const exportProductsCsv = (list: Product[], filenamePrefix: string) => {
    const headers = ['Nombre', 'SKU', 'CodigoBarras', 'Categoria', 'PrecioCOP', 'IVA', 'Stock', 'Minimo', 'Estado'];
    const rows = list.map((p) => [
      `"${p.name.replace(/"/g, '""')}"`,
      p.sku,
      p.barcode,
      `"${p.category}"`,
      p.price,
      p.ivaRate === 0.19 ? '19%' : '0%',
      p.stock,
      p.minStock,
      getStockStatusMeta(getStockStatus(p.stock, p.minStock)).label,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filenamePrefix}_${formatDateCO(new Date()).replace(/\//g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('success', `Exportados ${list.length} productos a CSV`);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === paginatedProducts.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginatedProducts.map((p) => p.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        onToast('warning', 'Puedes comparar máximo 3 productos a la vez.');
        return prev;
      }
      return [...prev, id];
    });
  };

  // Form Drawer State
  const emptyDraft = (): Omit<Product, 'id' | 'updatedAt' | 'priceHistory' | 'recentSales30d'> => ({
    name: '',
    sku: `CF-NEW-${String(products.length + 1).padStart(3, '0')}`,
    barcode: `770211145${String(products.length + 100).padStart(4, '0')}`,
    category: 'Cuadernos y Libros',
    subcategory: 'General',
    price: 3500,
    wholesalePrice: 3000,
    schoolPrice: 2900,
    cost: 2000,
    ivaRate: 0.19,
    stock: 20,
    minStock: 5,
    unit: 'Unidad',
    supplier: 'Carvajal Educación (Norma)',
    image: IMG_CUADERNOS,
    iconKey: 'notebook',
    gallery: [IMG_CUADERNOS, IMG_ESCRITURA],
    description: '',
    specs: { Origen: 'Colombia' },
    tags: [],
    active: true,
    notes: '',
    customFields: {},
  });

  const [formState, setFormState] = useState(emptyDraft());

  const openCreateDrawer = () => {
    if (!canCreate) {
      onToast('error', 'No tienes permisos para esta acción');
      return;
    }
    setEditingProduct(null);
    setFormState(emptyDraft());
    setFormDrawerOpen(true);
  };

  const openEditDrawer = (prod: Product) => {
    if (!canEdit) {
      onToast('error', 'No tienes permisos para esta acción');
      return;
    }
    setEditingProduct(prod);
    setFormState({
      name: prod.name,
      sku: prod.sku,
      barcode: prod.barcode,
      category: prod.category,
      subcategory: prod.subcategory,
      price: prod.price,
      wholesalePrice: prod.wholesalePrice,
      schoolPrice: prod.schoolPrice,
      cost: prod.cost,
      ivaRate: prod.ivaRate,
      stock: prod.stock,
      minStock: prod.minStock,
      unit: prod.unit,
      supplier: prod.supplier,
      image: prod.image,
      iconKey: prod.iconKey,
      gallery: prod.gallery,
      description: prod.description,
      specs: prod.specs,
      tags: prod.tags,
      active: prod.active,
      notes: prod.notes || '',
      customFields: prod.customFields || {},
    });
    setFormDrawerOpen(true);
  };

  const duplicateSkuExists = useMemo(() => {
    const clean = formState.sku.trim().toUpperCase();
    return products.some(
      (p) => p.sku.toUpperCase() === clean && p.id !== editingProduct?.id
    );
  }, [formState.sku, products, editingProduct]);

  const suggestedSku = useMemo(
    () =>
      duplicateSkuExists
        ? suggestAlternativeSku(
            products.filter((p) => p.id !== editingProduct?.id).map((p) => p.sku),
            formState.sku
          )
        : '',
    [duplicateSkuExists, products, editingProduct, formState.sku]
  );

  const productNameError = useMemo(
    () => validateProductName(formState.name, products, editingProduct?.id),
    [formState.name, products, editingProduct]
  );

  const hasFormChanges = useMemo(() => {
    if (!editingProduct) return true;
    return (
      formState.name.trim() !== editingProduct.name.trim() ||
      formState.sku.trim() !== editingProduct.sku.trim() ||
      formState.barcode.trim() !== editingProduct.barcode.trim() ||
      formState.category !== editingProduct.category ||
      formState.subcategory !== editingProduct.subcategory ||
      formState.price !== editingProduct.price ||
      formState.cost !== editingProduct.cost ||
      formState.ivaRate !== editingProduct.ivaRate ||
      formState.stock !== editingProduct.stock ||
      formState.minStock !== editingProduct.minStock ||
      formState.unit !== editingProduct.unit ||
      formState.supplier !== editingProduct.supplier ||
      formState.active !== editingProduct.active ||
      formState.description !== editingProduct.description ||
      (formState.notes || '') !== (editingProduct.notes || '')
    );
  }, [editingProduct, formState]);

  const canSaveForm =
    !productNameError &&
    formState.sku.trim().length > 0 &&
    !duplicateSkuExists &&
    formState.price > 0 &&
    hasFormChanges;

  const inlineEditError = useMemo(
    () =>
      inlineEditId
        ? validateProductName(inlineEditName, products, inlineEditId)
        : '',
    [inlineEditId, inlineEditName, products]
  );

  const startInlineEdit = (prod: Product) => {
    if (!canEdit) return;
    setInlineEditId(prod.id);
    setInlineEditName(prod.name);
  };

  const cancelInlineEdit = () => {
    setInlineEditId(null);
    setInlineEditName('');
  };

  const commitInlineEdit = (prod: Product) => {
    const cleanName = inlineEditName.trim();
    const error = validateProductName(cleanName, products, prod.id);
    if (error) {
      onToast('error', error);
      return;
    }
    if (cleanName === prod.name.trim()) {
      cancelInlineEdit();
      return;
    }
    const updated: Product = {
      ...prod,
      name: cleanName,
      updatedAt: new Date().toISOString(),
    };
    setProducts((prev) => prev.map((p) => (p.id === prod.id ? updated : p)));
    onSyncProductInInvoice?.(updated);
    if (quickViewProduct?.id === prod.id) setQuickViewProduct(updated);
    if (detailProduct?.id === prod.id) setDetailProduct(updated);
    onAddAudit('Editar producto', prod.sku, `Nombre actualizado de "${prod.name}" a "${cleanName}"`);
    onToast('success', 'Producto guardado correctamente');
    cancelInlineEdit();
  };

  const handleSaveProductForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (productNameError || !formState.sku.trim() || duplicateSkuExists || formState.price <= 0) {
      onToast('error', productNameError || 'Revisa los campos obligatorios antes de guardar.');
      return;
    }

    const now = new Date().toISOString();
    const cleanName = formState.name.trim();
    if (editingProduct) {
      const updatedProduct: Product = {
        ...editingProduct,
        ...formState,
        name: cleanName,
        updatedAt: now,
        priceHistory:
          editingProduct.price !== formState.price
            ? [
                ...editingProduct.priceHistory,
                {
                  date: formatDateCO(new Date()),
                  price: formState.price,
                  reason: 'Edición manual de tarifa',
                  user: currentUser.name,
                },
              ]
            : editingProduct.priceHistory,
      };
      setProducts((prev) =>
        prev.map((p) => (p.id === editingProduct.id ? updatedProduct : p))
      );
      onSyncProductInInvoice?.(updatedProduct);
      if (quickViewProduct?.id === editingProduct.id) setQuickViewProduct(updatedProduct);
      if (detailProduct?.id === editingProduct.id) setDetailProduct(updatedProduct);
      onAddAudit('Editar producto', formState.sku, `Actualizado "${cleanName}" (${formatCOP(formState.price)})`);
      onToast('success', 'Producto guardado correctamente');
    } else {
      const created: Product = {
        id: `p-${Date.now()}`,
        ...formState,
        name: cleanName,
        updatedAt: now,
        recentSales30d: 0,
        priceHistory: [
          {
            date: formatDateCO(new Date()),
            price: formState.price,
            reason: 'Creación inicial',
            user: currentUser.name,
          },
        ],
      };
      setProducts((prev) => [created, ...prev]);
      onAddAudit('Crear producto', created.sku, `Creado "${created.name}" con stock ${created.stock}`);
      onToast('success', 'Producto guardado correctamente');
    }
    setFormDrawerOpen(false);
  };

  const handleDuplicateProduct = (prod: Product) => {
    if (!canCreate) {
      onToast('error', 'No tienes permisos para esta acción');
      return;
    }
    const newSku = suggestAlternativeSku(
      products.map((p) => p.sku),
      `${prod.sku}-COPIA`
    );
    const copy: Product = {
      ...prod,
      id: `p-${Date.now()}`,
      name: `${prod.name} (Copia)`,
      sku: newSku,
      barcode: `770${Date.now().toString().slice(-10)}`,
      updatedAt: new Date().toISOString(),
    };
    setProducts((prev) => [copy, ...prev]);
    onAddAudit('Duplicar producto', newSku, `Duplicado desde ${prod.sku}`);
    onToast('success', `Producto duplicado como ${newSku}`);
  };

  const confirmDeleteSingle = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    if (productHasInvoices(target.id)) {
      onToast('error', 'El producto tiene facturas asociadas y no puede eliminarse.');
      return;
    }
    const prevProducts = [...products];
    const prevTrash = [...trash];
    setProducts((prev) => prev.filter((p) => p.id !== target.id));
    setTrash((prev) => [
      { product: target, deletedAt: new Date().toISOString(), deletedBy: currentUser.name },
      ...prev,
    ]);
    onAddAudit('Eliminar producto', target.sku, `Movido a papelera: ${target.name}`);
    setDeleteTarget(null);
    if (detailProduct?.id === target.id) setDetailProduct(null);
    onToast('success', 'Producto eliminado correctamente', () => {
      setProducts(prevProducts);
      setTrash(prevTrash);
    });
  };

  const confirmDeleteBulk = () => {
    const deletable = products.filter(
      (p) => selectedIds.includes(p.id) && !productHasInvoices(p.id)
    );
    const blockedCount = selectedIds.length - deletable.length;
    if (deletable.length === 0) {
      onToast('warning', 'Los productos seleccionados tienen facturas asociadas. Puedes desactivarlos.');
      setBulkDeleteOpen(false);
      return;
    }
    const prevProducts = [...products];
    const prevTrash = [...trash];
    const deletableIds = new Set(deletable.map((d) => d.id));
    setProducts((prev) => prev.filter((p) => !deletableIds.has(p.id)));
    setTrash((prev) => [
      ...deletable.map((d) => ({
        product: d,
        deletedAt: new Date().toISOString(),
        deletedBy: currentUser.name,
      })),
      ...prev,
    ]);
    setSelectedIds([]);
    setBulkDeleteOpen(false);
    onAddAudit('Eliminación masiva', `${deletable.length} productos`, 'Movidos a papelera');
    onToast(
      'success',
      blockedCount > 0
        ? `Eliminados ${deletable.length}. ${blockedCount} omitidos por tener facturas.`
        : `${deletable.length} productos eliminados correctamente`,
      () => {
        setProducts(prevProducts);
        setTrash(prevTrash);
      }
    );
  };

  const handleAdjustStockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustStockTarget) return;
    const delta = Number(adjustDelta);
    if (!Number.isFinite(delta) || delta === 0) return;
    const nextStock = Math.max(0, adjustStockTarget.stock + delta);
    setProducts((prev) =>
      prev.map((p) =>
        p.id === adjustStockTarget.id
          ? { ...p, stock: nextStock, updatedAt: new Date().toISOString() }
          : p
      )
    );
    onAddAudit(
      'Ajustar stock',
      adjustStockTarget.sku,
      `${adjustStockTarget.stock} → ${nextStock} (${adjustReason})`
    );
    onToast('success', `Stock actualizado a ${nextStock} unidades`);
    setAdjustStockTarget(null);
  };

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#5B6770]">
            CandyFe / Productos
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#0A2540]">
            Gestión de Productos
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateDrawer}
            disabled={!canCreate}
            title={!canCreate ? 'No tienes permisos para esta acción' : 'Nuevo producto (F2)'}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-xs whitespace-nowrap"
          >
            <Plus size={15} />
            Agregar producto
          </button>

          <button
            type="button"
            onClick={() => {
              if (!canImport) {
                onToast('error', 'No tienes permisos para esta acción');
                return;
              }
              setShowImportModal(true);
            }}
            disabled={!canImport}
            title={!canImport ? 'No tienes permisos para esta acción' : 'Importar CSV/Excel'}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-[#0A2540] whitespace-nowrap"
          >
            <Upload size={14} />
            Cargar productos
          </button>

          <button
            type="button"
            onClick={() => exportProductsCsv(filteredProducts, 'candyfe_inventario')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A2540] whitespace-nowrap"
          >
            <Download size={14} />
            Exportar
          </button>

          {/* Quick Actions Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowQuickActions((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0A2540]"
            >
              <MoreVertical size={14} />
              Acciones
            </button>
            {showQuickActions && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-xl z-30 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickActions(false);
                    if (!canImport) return onToast('error', 'No tienes permisos para esta acción');
                    setShowImportModal(true);
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#F7F9FC] flex items-center gap-2 text-[#1B1F24]"
                >
                  <FileSpreadsheet size={14} className="text-[#1E5EFF]" />
                  Importar CSV / Excel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickActions(false);
                    exportProductsCsv(products.slice(0, 3), 'plantilla_candyfe');
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#F7F9FC] flex items-center gap-2 text-[#1B1F24]"
                >
                  <Download size={14} className="text-[#12B76A]" />
                  Descargar plantilla CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickActions(false);
                    exportProductsCsv(
                      products.filter((p) => getStockStatus(p.stock, p.minStock) === 'por_acabarse'),
                      'reporte_por_acabarse'
                    );
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#F7F9FC] flex items-center gap-2 text-[#B42318]"
                >
                  <AlertCircle size={14} />
                  Exportar Por acabarse
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickActions(false);
                    exportProductsCsv(
                      products.filter((p) => getStockStatus(p.stock, p.minStock) === 'saludable'),
                      'reporte_stock_saludable'
                    );
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#F7F9FC] flex items-center gap-2 text-[#027A48]"
                >
                  <CheckCircle2 size={14} />
                  Exportar Stock saludable
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickActions(false);
                    setShowTrashModal(true);
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#F7F9FC] flex items-center justify-between text-[#1B1F24]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Trash2 size={14} className="text-[#F04438]" />
                    Ver papelera
                  </span>
                  <span className="font-bold text-[#5B6770] tabular-nums">{trash.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickActions(false);
                    setShowAuditModal(true);
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#F7F9FC] flex items-center gap-2 text-[#1B1F24]"
                >
                  <History size={14} className="text-[#5B6770]" />
                  Historial de cambios
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickActions(false);
                    window.print();
                  }}
                  className="w-full text-left px-3.5 py-2 hover:bg-[#F7F9FC] flex items-center gap-2 text-[#1B1F24]"
                >
                  <Printer size={14} className="text-[#5B6770]" />
                  Imprimir lista
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* KPI Clickable Panel */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
        {[
          { label: 'Total catálogo', val: kpis.total, filter: 'Todos', color: 'text-[#0A2540]', sub: `${kpis.totalUnidades} uds disp.` },
          { label: 'Activos', val: kpis.activos, filter: 'Activos', color: 'text-[#1E5EFF]', sub: 'En catálogo' },
          { label: 'Inactivos', val: kpis.inactivos, filter: 'Inactivos', color: 'text-[#5B6770]', sub: 'Pausados' },
          { label: 'Por acabarse', val: kpis.porAcabarse, filter: 'Por acabarse', color: 'text-[#F04438]', sub: 'Reponer pronto' },
          { label: 'Bajo stock', val: kpis.bajoStock, filter: 'Bajo stock', color: 'text-[#F79009]', sub: 'Vigilar nivel' },
          { label: 'Saludables', val: kpis.saludables, filter: 'Saludables', color: 'text-[#12B76A]', sub: 'Stock óptimo' },
          { label: 'Agotados', val: kpis.agotados, filter: 'Agotados', color: 'text-slate-700', sub: '0 unidades' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => {
              setStatusFilter(card.filter);
              setPage(1);
            }}
            className={`text-left p-3 rounded-xl border bg-white transition-all ${
              statusFilter === card.filter
                ? 'border-[#1E5EFF] ring-1 ring-[#1E5EFF]'
                : 'border-slate-200 hover:border-[#1E5EFF]/50'
            }`}
          >
            <p className="text-[11px] font-medium text-[#5B6770] truncate">{card.label}</p>
            <p className={`text-xl font-extrabold tabular-nums mt-0.5 ${card.color}`}>
              {card.val}
            </p>
            <p className="text-[10px] text-[#5B6770] mt-0.5 truncate">{card.sub}</p>
          </button>
        ))}

        <div className="p-3 rounded-xl border border-[#DCE6FA] bg-[#EAF1FF]/50 col-span-2 sm:col-span-4 xl:col-span-1">
          <p className="text-[11px] font-medium text-[#0A2540]">Valor inventario</p>
          <p className="text-base font-extrabold text-[#1E5EFF] tabular-nums mt-1 truncate">
            {formatCOP(kpis.valorInventario)}
          </p>
          {/* Mini SVG trend sparkline */}
          <svg viewBox="0 0 80 18" className="w-full h-4 mt-1" aria-hidden="true">
            <polyline
              fill="none"
              stroke="#1E5EFF"
              strokeWidth="2"
              points="2,14 16,11 30,13 44,7 60,9 78,3"
            />
          </svg>
        </div>
      </div>

      {/* Search, Filters & Density Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B6770]" />
            <input
              ref={effectiveSearchRef}
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nombre, SKU, código de barras o categoría…"
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-slate-200 bg-[#F7F9FC] focus:bg-white focus:border-[#1E5EFF]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar por categoría"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
            >
              <option value="Todas">Todas las categorías</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              aria-label="Ordenar productos"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
            >
              <option value="urgencia">Orden: Urgencia</option>
              <option value="nombre">Orden: Nombre</option>
              <option value="precio">Orden: Precio</option>
              <option value="stock">Orden: Stock</option>
              <option value="categoria">Orden: Categoría</option>
              <option value="fecha">Orden: Actualización</option>
            </select>

            <button
              type="button"
              onClick={() => setShowFiltersPanel((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold ${
                showFiltersPanel
                  ? 'bg-[#EAF1FF] border-[#1E5EFF] text-[#1E5EFF]'
                  : 'bg-white border-slate-200 text-[#0A2540]'
              }`}
            >
              <SlidersHorizontal size={14} />
              Filtros
            </button>

            {/* Density toggle */}
            <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-[#F7F9FC]">
              <button
                type="button"
                onClick={() => setViewMode('comoda')}
                title="Vista cómoda"
                className={`p-1.5 rounded-lg ${viewMode === 'comoda' ? 'bg-white text-[#1E5EFF] shadow-xs' : 'text-[#5B6770]'}`}
              >
                <List size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('compacta')}
                title="Vista compacta"
                className={`p-1.5 rounded-lg ${viewMode === 'compacta' ? 'bg-white text-[#1E5EFF] shadow-xs' : 'text-[#5B6770]'}`}
              >
                <ArrowUpDown size={15} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('galeria')}
                title="Vista galería"
                className={`p-1.5 rounded-lg ${viewMode === 'galeria' ? 'bg-white text-[#1E5EFF] shadow-xs' : 'text-[#5B6770]'}`}
              >
                <LayoutGrid size={15} />
              </button>
            </div>

            {/* Configurable columns */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowColMenu((prev) => !prev)}
                title="Columnas visibles"
                className="p-2 rounded-xl border border-slate-200 bg-white text-[#5B6770] hover:text-[#0A2540]"
              >
                <Columns3 size={15} />
              </button>
              {showColMenu && (
                <div className="absolute right-0 mt-1.5 w-48 bg-white rounded-xl border border-slate-200 shadow-lg p-2.5 z-20 space-y-1.5 text-xs">
                  <p className="font-bold text-[#0A2540] pb-1 border-b border-slate-100">
                    Columnas visibles
                  </p>
                  {Object.entries({
                    sku: 'SKU',
                    barcode: 'Código de barras',
                    category: 'Categoría',
                    price: 'Precio COP',
                    iva: 'IVA',
                    stock: 'Stock disponible',
                    minStock: 'Stock mínimo',
                    status: 'Estado semáforo',
                  }).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={visibleCols[key as keyof typeof visibleCols]}
                        onChange={(e) =>
                          setVisibleCols((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-[#1E5EFF]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Extended Filters */}
        {showFiltersPanel && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            <input
              type="number"
              placeholder="Precio mínimo COP"
              value={priceMin}
              onChange={(e) => setPriceMin(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200"
            />
            <input
              type="number"
              placeholder="Precio máximo COP"
              value={priceMax}
              onChange={(e) => setPriceMax(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200"
            />
            <select
              aria-label="Filtrar por IVA"
              value={ivaFilter}
              onChange={(e) => setIvaFilter(e.target.value as typeof ivaFilter)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="Todos">Todos los impuestos</option>
              <option value="19">Con IVA 19%</option>
              <option value="0">Exento (0%)</option>
            </select>
            <select
              aria-label="Filtrar por unidad"
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="Todas">Todas las unidades</option>
              {uniqueUnits.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveCurrentFilter}
                className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-[#EAF1FF] text-[#1E5EFF] font-semibold"
              >
                <Bookmark size={13} />
                Guardar filtro
              </button>
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-3 py-2 rounded-xl border border-slate-200 text-[#5B6770] font-semibold"
              >
                Limpiar
              </button>
            </div>
          </div>
        )}

        {/* Saved filters & active chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#5B6770] font-medium">Filtros guardados:</span>
            {savedFilters.map((sf) => (
              <button
                key={sf.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(sf.category);
                  setStatusFilter(sf.status);
                  setPriceMin(sf.priceMin);
                  setPriceMax(sf.priceMax);
                  setPage(1);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#F7F9FC] border border-slate-200 hover:border-[#1E5EFF] text-[#0A2540] font-medium"
              >
                {sf.name}
              </button>
            ))}
            {(search || categoryFilter !== 'Todas' || statusFilter !== 'Todos' || priceMin || priceMax) && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-2.5 py-1 rounded-lg bg-[#FEF3F2] text-[#B42318] font-semibold"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCompareModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0A2540] text-white font-semibold"
              >
                <GitCompare size={13} />
                Comparar ({compareIds.length}/3)
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setIsLoadingSim(true);
                setTimeout(() => setIsLoadingSim(false), 450);
              }}
              className="text-[#5B6770] hover:text-[#1E5EFF] text-xs font-medium"
            >
              Actualizar vista
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-[#0A2540] text-white rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold tabular-nums">
            {selectedIds.length} productos seleccionados
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => {
                setProducts((prev) =>
                  prev.map((p) => (selectedIds.includes(p.id) ? { ...p, active: true } : p))
                );
                onToast('success', 'Productos activados');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40 font-semibold"
            >
              Activar
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => {
                setProducts((prev) =>
                  prev.map((p) => (selectedIds.includes(p.id) ? { ...p, active: false } : p))
                );
                onToast('info', 'Productos desactivados');
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40 font-semibold"
            >
              Desactivar
            </button>
            <button
              type="button"
              disabled={!canAdjust}
              onClick={() => setBulkStockModal(true)}
              className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 disabled:opacity-40 font-semibold"
            >
              Ajustar stock masivo
            </button>
            <button
              type="button"
              onClick={() =>
                exportProductsCsv(
                  products.filter((p) => selectedIds.includes(p.id)),
                  'seleccion_candyfe'
                )
              }
              className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 font-semibold"
            >
              Exportar seleccionados
            </button>
            <button
              type="button"
              disabled={!canDelete}
              onClick={() => setBulkDeleteOpen(true)}
              className="px-2.5 py-1.5 rounded-lg bg-[#F04438] hover:bg-[#D92D20] disabled:opacity-40 font-semibold"
            >
              Eliminar seleccionados
            </button>
          </div>
        </div>
      )}

      {/* Main Content: Skeleton / Empty / Gallery / Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        {isLoadingSim ? (
          <SkeletonRows rows={6} />
        ) : filteredProducts.length === 0 ? (
          <div className="p-10 text-center">
            <Package size={32} className="mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-bold text-[#0A2540]">
              No hay productos que coincidan con tu búsqueda
            </p>
            <p className="text-xs text-[#5B6770] mt-1">
              Limpia los filtros activos o agrega un nuevo producto al catálogo.
            </p>
            <button
              type="button"
              onClick={clearAllFilters}
              className="mt-4 px-4 py-2 rounded-xl bg-[#EAF1FF] text-[#1E5EFF] text-xs font-semibold"
            >
              Limpiar filtros
            </button>
          </div>
        ) : viewMode === 'galeria' ? (
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {paginatedProducts.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 hover:border-[#1E5EFF] p-3.5 flex flex-col justify-between bg-white transition-all"
              >
                <div>
                  <div className="relative">
                    <ProductThumb product={p} size="xl" />
                    <button
                      type="button"
                      onClick={() => setQuickViewProduct(p)}
                      className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-white/90 text-[#0A2540] text-[11px] font-semibold shadow-xs hover:bg-white"
                    >
                      Vista rápida
                    </button>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#1B1F24] leading-snug">
                        {p.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          setProducts((prev) =>
                            prev.map((x) => (x.id === p.id ? { ...x, favorite: !x.favorite } : x))
                          )
                        }
                        aria-label={`Marcar favorito ${p.name}`}
                        className={p.favorite ? 'text-[#F79009]' : 'text-slate-300 hover:text-[#F79009]'}
                      >
                        <Star size={15} fill={p.favorite ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <p className="text-xs text-[#5B6770] mt-0.5">
                      {p.category} · {p.sku}
                    </p>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-extrabold text-[#0A2540] tabular-nums">
                      {formatCOP(p.price)}
                    </span>
                    <StockStatusBadge stock={p.stock} minStock={p.minStock} compact />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#5B6770] tabular-nums">
                    <span>Quedan {p.stock} uds</span>
                    <span>Mín: {p.minStock}</span>
                  </div>
                  <StockProgressBar stock={p.stock} minStock={p.minStock} />
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onAddToInvoice(p)}
                      className="flex-1 py-1.5 rounded-lg bg-[#1E5EFF] text-white text-xs font-semibold hover:bg-[#164BE0]"
                    >
                      A factura
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDetailProduct(p);
                        setDetailTab('info');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-[#0A2540]"
                    >
                      Detalle
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9FC] border-b border-slate-200 text-[11px] font-bold text-[#5B6770] uppercase tracking-wider">
                  <th className="py-3 px-3 w-10">
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos"
                      checked={
                        paginatedProducts.length > 0 &&
                        selectedIds.length === paginatedProducts.length
                      }
                      onChange={toggleSelectAll}
                      className="accent-[#1E5EFF]"
                    />
                  </th>
                  <th className="py-3 px-3">Producto</th>
                  {visibleCols.sku && <th className="py-3 px-3">SKU</th>}
                  {visibleCols.barcode && <th className="py-3 px-3">Código barras</th>}
                  {visibleCols.category && <th className="py-3 px-3">Categoría</th>}
                  {visibleCols.price && <th className="py-3 px-3 text-right">Precio COP</th>}
                  {visibleCols.iva && <th className="py-3 px-3 text-center">IVA</th>}
                  {visibleCols.stock && <th className="py-3 px-3 text-right">Stock / Restante</th>}
                  {visibleCols.minStock && <th className="py-3 px-3 text-right">Mínimo</th>}
                  {visibleCols.status && <th className="py-3 px-3">Estado</th>}
                  <th className="py-3 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedProducts.map((p) => {
                  const rowPad = viewMode === 'compacta' ? 'py-2' : 'py-3';
                  const isCompared = compareIds.includes(p.id);
                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-[#EAF1FF]/30 transition-colors ${
                        !p.active ? 'opacity-60 bg-slate-50/60' : ''
                      }`}
                    >
                      <td className={`${rowPad} px-3`}>
                        <input
                          type="checkbox"
                          aria-label={`Seleccionar ${p.name}`}
                          checked={selectedIds.includes(p.id)}
                          onChange={() => toggleSelectOne(p.id)}
                          className="accent-[#1E5EFF]"
                        />
                      </td>
                      <td className={`${rowPad} px-3`}>
                        <div className="flex items-center gap-2.5 min-w-[220px]">
                          <ProductThumb product={p} size={viewMode === 'compacta' ? 'xs' : 'sm'} />
                          <div className="min-w-0 flex-1">
                            {inlineEditId === p.id && canEdit ? (
                              <div className="space-y-1">
                                <input
                                  type="text"
                                  autoFocus
                                  aria-label={`Editar nombre de ${p.name}`}
                                  value={inlineEditName}
                                  onChange={(e) => setInlineEditName(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      if (!inlineEditError) commitInlineEdit(p);
                                    } else if (e.key === 'Escape') {
                                      e.preventDefault();
                                      cancelInlineEdit();
                                    }
                                  }}
                                  className={`w-full px-2 py-1 text-xs font-semibold rounded-lg border bg-white text-[#1B1F24] focus:outline-none focus-visible:ring-2 ${
                                    inlineEditError
                                      ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                                      : 'border-[#1E5EFF] focus-visible:ring-[#1E5EFF]/25'
                                  }`}
                                />
                                <div className="flex items-center justify-between gap-2 text-[10px]">
                                  <span
                                    aria-live="polite"
                                    className={
                                      inlineEditError ? 'text-[#F04438] font-medium' : 'text-[#5B6770]'
                                    }
                                  >
                                    {inlineEditError || 'Enter para guardar · Esc para cancelar'}
                                  </span>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      disabled={Boolean(inlineEditError) || inlineEditName.trim() === p.name.trim()}
                                      onClick={() => commitInlineEdit(p)}
                                      className="px-1.5 py-0.5 rounded bg-[#1E5EFF] disabled:bg-slate-300 text-white font-semibold"
                                    >
                                      Guardar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={cancelInlineEdit}
                                      className="px-1.5 py-0.5 rounded border border-slate-200 text-[#5B6770]"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 group">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDetailProduct(p);
                                    setDetailTab('info');
                                  }}
                                  onDoubleClick={(e) => {
                                    if (!canEdit) return;
                                    e.stopPropagation();
                                    startInlineEdit(p);
                                  }}
                                  title={
                                    canEdit
                                      ? 'Clic para ver detalle · Doble clic para editar nombre'
                                      : 'Solo lectura'
                                  }
                                  className="font-semibold text-[#1B1F24] hover:text-[#1E5EFF] text-left leading-tight"
                                >
                                  {formatDisplayName(p.name, 'Sin nombre')}
                                </button>
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => startInlineEdit(p)}
                                    title="Haz clic para editar"
                                    aria-label={`Edición rápida del nombre de ${p.name}`}
                                    className="p-0.5 rounded text-[#5B6770] hover:text-[#1E5EFF] hover:bg-[#EAF1FF] opacity-70 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity shrink-0"
                                  >
                                    <Edit3 size={12} />
                                  </button>
                                )}
                              </div>
                            )}
                            <div className="flex items-center gap-1.5 text-[11px] text-[#5B6770] mt-0.5 whitespace-nowrap">
                              <span>{p.unit}</span>
                              {p.tags.length > 0 && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#1E5EFF] font-medium">{p.tags[0]}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      {visibleCols.sku && (
                        <td className={`${rowPad} px-3 font-mono text-[11px] text-[#5B6770] whitespace-nowrap`}>
                          {p.sku}
                        </td>
                      )}
                      {visibleCols.barcode && (
                        <td className={`${rowPad} px-3 font-mono text-[11px] text-[#5B6770] whitespace-nowrap`}>
                          {p.barcode}
                        </td>
                      )}
                      {visibleCols.category && (
                        <td className={`${rowPad} px-3 text-[#5B6770] whitespace-nowrap`}>
                          {p.category}
                        </td>
                      )}
                      {visibleCols.price && (
                        <td className={`${rowPad} px-3 text-right font-bold text-[#0A2540] tabular-nums whitespace-nowrap`}>
                          {formatCOP(p.price)}
                        </td>
                      )}
                      {visibleCols.iva && (
                        <td className={`${rowPad} px-3 text-center tabular-nums whitespace-nowrap`}>
                          {p.ivaRate === 0.19 ? '19%' : '0%'}
                        </td>
                      )}
                      {visibleCols.stock && (
                        <td className={`${rowPad} px-3 text-right min-w-[110px]`}>
                          <div className="font-bold text-[#0A2540] tabular-nums mb-1">
                            {p.stock} uds
                          </div>
                          <StockProgressBar stock={p.stock} minStock={p.minStock} />
                        </td>
                      )}
                      {visibleCols.minStock && (
                        <td className={`${rowPad} px-3 text-right text-[#5B6770] tabular-nums`}>
                          {p.minStock}
                        </td>
                      )}
                      {visibleCols.status && (
                        <td className={`${rowPad} px-3`}>
                          <StockStatusBadge stock={p.stock} minStock={p.minStock} compact />
                        </td>
                      )}
                      <td className={`${rowPad} px-3 text-right whitespace-nowrap`}>
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setQuickViewProduct(p)}
                            title="Vista rápida"
                            aria-label={`Vista rápida de ${p.name}`}
                            className="p-1.5 rounded-lg hover:bg-[#EAF1FF] text-[#5B6770] hover:text-[#1E5EFF]"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditDrawer(p)}
                            disabled={!canEdit}
                            title={!canEdit ? 'No tienes permisos para esta acción' : 'Editar producto'}
                            aria-label={`Editar ${p.name}`}
                            className="p-1.5 rounded-lg hover:bg-[#EAF1FF] disabled:opacity-35 disabled:cursor-not-allowed text-[#5B6770] hover:text-[#1E5EFF]"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateProduct(p)}
                            disabled={!canCreate}
                            title={!canCreate ? 'No tienes permisos para esta acción' : 'Duplicar'}
                            aria-label={`Duplicar ${p.name}`}
                            className="p-1.5 rounded-lg hover:bg-[#EAF1FF] disabled:opacity-35 text-[#5B6770] hover:text-[#1E5EFF]"
                          >
                            <Copy size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!canAdjust) return onToast('error', 'No tienes permisos para esta acción');
                              setAdjustStockTarget(p);
                              setAdjustDelta('10');
                            }}
                            disabled={!canAdjust}
                            title={!canAdjust ? 'No tienes permisos para esta acción' : 'Ajustar stock'}
                            aria-label={`Ajustar stock de ${p.name}`}
                            className="p-1.5 rounded-lg hover:bg-[#EAF1FF] disabled:opacity-35 text-[#5B6770] hover:text-[#12B76A]"
                          >
                            <Package size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCompare(p.id)}
                            title="Comparar"
                            aria-label={`Comparar ${p.name}`}
                            className={`p-1.5 rounded-lg ${
                              isCompared ? 'bg-[#0A2540] text-white' : 'hover:bg-slate-100 text-[#5B6770]'
                            }`}
                          >
                            <GitCompare size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!canDelete) return onToast('error', 'No tienes permisos para esta acción');
                              setDeleteTarget(p);
                            }}
                            disabled={!canDelete}
                            title={!canDelete ? 'No tienes permisos para esta acción' : 'Eliminar'}
                            aria-label={`Eliminar ${p.name}`}
                            className="p-1.5 rounded-lg hover:bg-[#FEF3F2] disabled:opacity-35 text-[#5B6770] hover:text-[#F04438]"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5B6770]">
          <span className="tabular-nums">
            Mostrando {paginatedProducts.length} de {filteredProducts.length} productos
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
              aria-label="Página anterior"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="px-2.5 font-semibold text-[#0A2540] tabular-nums">
              Página {page} de {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 hover:bg-slate-50"
              aria-label="Página siguiente"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* QUICK VIEW POPOVER / MOBILE BOTTOM SHEET */}
      {quickViewProduct && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/40 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-2xl w-full sm:max-w-md p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <ProductThumb product={quickViewProduct} size="lg" />
                <div>
                  <h3 className="text-base font-bold text-[#0A2540]">
                    {quickViewProduct.name}
                  </h3>
                  <p className="text-xs text-[#5B6770]">
                    {quickViewProduct.category} · <span className="font-mono">{quickViewProduct.sku}</span>
                  </p>
                  <div className="mt-1.5">
                    <StockStatusBadge stock={quickViewProduct.stock} minStock={quickViewProduct.minStock} />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickViewProduct(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-[#5B6770]"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs bg-[#F7F9FC] p-3 rounded-xl border border-slate-200 tabular-nums">
              <div>
                <p className="text-[#5B6770]">Precio COP</p>
                <p className="font-bold text-[#0A2540]">{formatCOP(quickViewProduct.price)}</p>
              </div>
              <div>
                <p className="text-[#5B6770]">Impuesto</p>
                <p className="font-bold text-[#0A2540]">{quickViewProduct.ivaRate === 0.19 ? 'IVA 19%' : 'Exento 0%'}</p>
              </div>
              <div>
                <p className="text-[#5B6770]">Restante</p>
                <p className="font-bold text-[#1E5EFF]">{quickViewProduct.stock} uds</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = quickViewProduct;
                  setQuickViewProduct(null);
                  setDetailProduct(target);
                  setDetailTab('info');
                }}
                className="flex-1 py-2 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-[#0A2540]"
              >
                Ver detalle completo
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const target = quickViewProduct;
                    setQuickViewProduct(null);
                    openEditDrawer(target);
                  }}
                  className="py-2 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-[#0A2540]"
                >
                  Editar
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onAddToInvoice(quickViewProduct);
                  setQuickViewProduct(null);
                }}
                className="flex-1 py-2 px-3 rounded-xl bg-[#1E5EFF] text-white text-xs font-semibold"
              >
                Agregar a factura
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DETAIL MODAL / DRAWER WITH 5 TABS */}
      {detailProduct && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/45 flex justify-end"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-2xl h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-xs font-mono text-[#5B6770]">{detailProduct.sku} · {detailProduct.barcode}</p>
                <h2 className="text-lg font-bold text-[#0A2540] truncate">{detailProduct.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-[#5B6770]"
              >
                <X size={18} />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-5 border-b border-slate-200 flex items-center gap-4 overflow-x-auto text-xs font-semibold shrink-0">
              {[
                { id: 'info', label: 'Información' },
                { id: 'inventario', label: 'Inventario y Precios' },
                { id: 'facturas', label: 'Facturas' },
                { id: 'historial', label: 'Historial' },
                { id: 'relacionados', label: 'Relacionados' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDetailTab(t.id as typeof detailTab)}
                  className={`py-3 border-b-2 whitespace-nowrap ${
                    detailTab === t.id
                      ? 'border-[#1E5EFF] text-[#1E5EFF]'
                      : 'border-transparent text-[#5B6770]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {detailTab === 'info' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="relative group">
                        <ProductThumb product={detailProduct} size="xl" />
                        <button
                          type="button"
                          onClick={() => setDetailZoomImg(detailProduct.image)}
                          className="absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-[#0A2540]/80 text-white text-[11px] inline-flex items-center gap-1"
                        >
                          <Maximize2 size={12} />
                          Pantalla completa
                        </button>
                      </div>
                      <div className="flex gap-2">
                        {(detailProduct.gallery.length ? detailProduct.gallery : [IMG_CUADERNOS, IMG_ESCRITURA]).map((img, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => setDetailZoomImg(img)}
                            className="w-14 h-12 rounded-lg overflow-hidden border border-slate-200 hover:border-[#1E5EFF]"
                          >
                            <img src={img} alt="Miniatura" className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <StockStatusBadge stock={detailProduct.stock} minStock={detailProduct.minStock} />
                        <span className="font-semibold text-[#5B6770]">{detailProduct.active ? 'Activo' : 'Inactivo'}</span>
                      </div>
                      <p className="text-2xl font-extrabold text-[#1E5EFF] tabular-nums">
                        {formatCOP(detailProduct.price)}
                      </p>
                      <p className="text-[#5B6770]">
                        Costo: <strong className="text-[#1B1F24]">{formatCOP(detailProduct.cost)}</strong> · Mayorista:{' '}
                        <strong>{formatCOP(detailProduct.wholesalePrice)}</strong> · Colegios:{' '}
                        <strong>{formatCOP(detailProduct.schoolPrice)}</strong>
                      </p>
                      <p className="text-[#1B1F24] leading-relaxed">{detailProduct.description}</p>
                      <div className="pt-2">
                        <BarcodeVisual code={detailProduct.barcode} />
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#F7F9FC] rounded-xl p-4 border border-slate-200">
                    <h4 className="font-bold text-[#0A2540] mb-2">Ficha técnica y proveedor</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <p><span className="text-[#5B6770]">Proveedor:</span> <strong>{detailProduct.supplier}</strong></p>
                      <p><span className="text-[#5B6770]">Unidad:</span> <strong>{detailProduct.unit}</strong></p>
                      {Object.entries(detailProduct.specs).map(([k, v]) => (
                        <p key={k}><span className="text-[#5B6770]">{k}:</span> <strong>{v}</strong></p>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {detailTab === 'inventario' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3 tabular-nums">
                    <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-slate-200">
                      <p className="text-[#5B6770]">Stock disponible</p>
                      <p className="text-xl font-extrabold text-[#0A2540] mt-1">{detailProduct.stock} uds</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-slate-200">
                      <p className="text-[#5B6770]">Stock mínimo</p>
                      <p className="text-xl font-extrabold text-[#0A2540] mt-1">{detailProduct.minStock} uds</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-[#EAF1FF] border border-[#C7D9FF]">
                      <p className="text-[#0A2540]">Reposición sugerida</p>
                      <p className="text-xl font-extrabold text-[#1E5EFF] mt-1">
                        +{calculateSuggestedRestock(detailProduct)} uds
                      </p>
                    </div>
                  </div>

                  {/* Price history SVG chart */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white">
                    <h4 className="font-bold text-[#0A2540] mb-3">Historial de precios (COP)</h4>
                    <div className="space-y-2">
                      {detailProduct.priceHistory.map((ph, idx) => (
                        <div key={idx} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                          <div>
                            <p className="font-semibold text-[#1B1F24]">{ph.date} · {formatCOP(ph.price)}</p>
                            <p className="text-[#5B6770]">{ph.reason}</p>
                          </div>
                          <span className="text-[#5B6770]">{ph.user}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'facturas' && (
                <div className="space-y-2">
                  {invoices
                    .filter((inv) => inv.items.some((i) => i.productId === detailProduct.id))
                    .map((inv) => (
                      <div key={inv.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                        <div>
                          <p className="font-bold text-[#0A2540]">{inv.number} · {inv.customer.name}</p>
                          <p className="text-[#5B6770]">{formatDateTimeCO(inv.date)} · {inv.dianStatus}</p>
                        </div>
                        <span className="font-bold text-[#1E5EFF] tabular-nums">{formatCOP(inv.total)}</span>
                      </div>
                    ))}
                  {!productHasInvoices(detailProduct.id) && (
                    <p className="text-center py-8 text-[#5B6770]">Sin facturas asociadas aún.</p>
                  )}
                </div>
              )}

              {detailTab === 'historial' && (
                <div className="space-y-2">
                  {auditLog
                    .filter((a) => a.entity === detailProduct.sku || a.detail.includes(detailProduct.name))
                    .map((a) => (
                      <div key={a.id} className="p-3 rounded-xl bg-[#F7F9FC] border border-slate-200">
                        <p className="font-semibold text-[#0A2540]">{a.action} · {formatDateTimeCO(a.timestamp)}</p>
                        <p className="text-[#5B6770]">{a.detail} — por {a.user}</p>
                      </div>
                    ))}
                </div>
              )}

              {detailTab === 'relacionados' && (
                <div className="space-y-2">
                  <p className="font-bold text-[#0A2540]">Suelen comprarse juntos</p>
                  {(detailProduct.boughtTogetherIds || [])
                    .map((id) => products.find((p) => p.id === id))
                    .filter((x): x is Product => Boolean(x))
                    .map((rel) => (
                      <div key={rel.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <ProductThumb product={rel} size="sm" />
                          <div>
                            <p className="font-semibold text-[#1B1F24]">{rel.name}</p>
                            <p className="text-[#5B6770]">{formatCOP(rel.price)} · {rel.stock} uds</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onAddToInvoice(rel)}
                          className="px-3 py-1.5 rounded-lg bg-[#EAF1FF] text-[#1E5EFF] font-semibold"
                        >
                          Agregar
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-[#F7F9FC]">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setLabelPrintProduct({ product: detailProduct, width: '58mm' })}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#0A2540] inline-flex items-center gap-1"
                >
                  <Printer size={13} />
                  Etiqueta QR
                </button>
                <button
                  type="button"
                  onClick={() => onToast('success', `Ficha de ${detailProduct.name} lista para compartir por WhatsApp`)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#0A2540] inline-flex items-center gap-1"
                >
                  <Share2 size={13} />
                  Compartir
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const t = detailProduct;
                      setDetailProduct(null);
                      openEditDrawer(t);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#0A2540]"
                  >
                    Editar
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(detailProduct)}
                    className="px-3 py-1.5 rounded-xl bg-[#FEF3F2] text-[#F04438] text-xs font-semibold"
                  >
                    Eliminar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onAddToInvoice(detailProduct)}
                  className="px-3.5 py-1.5 rounded-xl bg-[#1E5EFF] text-white text-xs font-semibold"
                >
                  Agregar a factura
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Zoom */}
      {detailZoomImg && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-6"
          onClick={() => setDetailZoomImg(null)}
        >
          <img
            src={detailZoomImg}
            alt="Vista ampliada"
            className="max-w-full max-h-[85vh] rounded-xl shadow-2xl"
          />
        </div>
      )}

      {/* Barcode / QR Label Printer Modal (58/80 mm) */}
      {labelPrintProduct && (
        <div className="fixed inset-0 z-[60] bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-sm w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Imprimir etiqueta ({labelPrintProduct.width})</h3>
              <div className="flex gap-1">
                {(['58mm', '80mm'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setLabelPrintProduct({ ...labelPrintProduct, width: w })}
                    className={`px-2 py-0.5 rounded text-xs font-semibold ${
                      labelPrintProduct.width === w ? 'bg-[#1E5EFF] text-white' : 'bg-slate-100'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
            <div className="p-4 border border-dashed border-slate-300 rounded-xl flex flex-col items-center text-center gap-2">
              <p className="text-xs font-bold text-[#0A2540]">{labelPrintProduct.product.name}</p>
              <p className="text-lg font-extrabold text-[#1E5EFF] tabular-nums">
                {formatCOP(labelPrintProduct.product.price)}
              </p>
              <div className="flex items-center gap-3">
                <BarcodeVisual code={labelPrintProduct.product.barcode} />
                <QrCodeVisual value={labelPrintProduct.product.sku} size={58} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLabelPrintProduct(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770]"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-[#1E5EFF] text-white text-xs font-semibold"
              >
                Imprimir etiqueta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT PRODUCT DRAWER WITH LIVE PREVIEW */}
      {formDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/45 flex justify-end"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white w-full max-w-3xl h-full flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-base font-bold text-[#0A2540]">
                {editingProduct ? `Editar producto · ${editingProduct.sku}` : 'Agregar nuevo producto'}
              </h2>
              <button
                type="button"
                onClick={() => setFormDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#5B6770]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProductForm} className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-4 text-xs">
                <div>
                  <label
                    htmlFor="product-name-input"
                    className="block font-semibold text-[#1B1F24] mb-1"
                  >
                    Nombre del producto *
                  </label>
                  <input
                    id="product-name-input"
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                    placeholder="Ej. Cuaderno cosido 100 hojas"
                    aria-invalid={Boolean(productNameError)}
                    aria-describedby="product-name-error"
                    className={`w-full px-3 py-2 rounded-xl border bg-white text-[#1B1F24] focus:outline-none focus-visible:ring-2 ${
                      productNameError
                        ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                        : 'border-slate-200 focus:border-[#1E5EFF] focus-visible:ring-[#1E5EFF]/25'
                    }`}
                  />
                  <p
                    id="product-name-error"
                    aria-live="polite"
                    className={`text-[11px] mt-1 min-h-[16px] ${
                      productNameError ? 'text-[#F04438] font-medium' : 'text-[#5B6770]'
                    }`}
                  >
                    {productNameError || 'Mínimo 3 caracteres y sin duplicados exactos.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">SKU *</label>
                    <input
                      type="text"
                      required
                      value={formState.sku}
                      onChange={(e) => setFormState((s) => ({ ...s, sku: e.target.value.toUpperCase() }))}
                      className={`w-full px-3 py-2 rounded-xl border font-mono ${
                        duplicateSkuExists ? 'border-[#F04438]' : 'border-slate-200'
                      }`}
                    />
                    {duplicateSkuExists && (
                      <div className="mt-1 text-[11px] text-[#F04438] flex items-center justify-between gap-2">
                        <span>SKU duplicado.</span>
                        <button
                          type="button"
                          onClick={() => setFormState((s) => ({ ...s, sku: suggestedSku }))}
                          className="text-[#1E5EFF] font-semibold underline"
                        >
                          Usar {suggestedSku}
                        </button>
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Código de barras</label>
                    <input
                      type="text"
                      value={formState.barcode}
                      onChange={(e) => setFormState((s) => ({ ...s, barcode: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Categoría</label>
                    <select
                      value={formState.category}
                      onChange={(e) => setFormState((s) => ({ ...s, category: e.target.value as Category }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Subcategoría</label>
                    <input
                      type="text"
                      value={formState.subcategory}
                      onChange={(e) => setFormState((s) => ({ ...s, subcategory: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Precio público COP *</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={formState.price}
                      onChange={(e) => setFormState((s) => ({ ...s, price: Number(e.target.value) }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Costo COP</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.cost}
                      onChange={(e) => setFormState((s) => ({ ...s, cost: Number(e.target.value) }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">IVA</label>
                    <select
                      value={formState.ivaRate}
                      onChange={(e) => setFormState((s) => ({ ...s, ivaRate: Number(e.target.value) as 0 | 0.19 }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      <option value={0.19}>19% IVA</option>
                      <option value={0}>0% Exento</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Stock disponible</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.stock}
                      onChange={(e) => setFormState((s) => ({ ...s, stock: Number(e.target.value) }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Stock mínimo</label>
                    <input
                      type="number"
                      min={0}
                      value={formState.minStock}
                      onChange={(e) => setFormState((s) => ({ ...s, minStock: Number(e.target.value) }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Unidad</label>
                    <input
                      type="text"
                      value={formState.unit}
                      onChange={(e) => setFormState((s) => ({ ...s, unit: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Proveedor</label>
                    <input
                      type="text"
                      value={formState.supplier}
                      onChange={(e) => setFormState((s) => ({ ...s, supplier: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#1B1F24] mb-1">Estado</label>
                    <select
                      value={formState.active ? 'true' : 'false'}
                      onChange={(e) => setFormState((s) => ({ ...s, active: e.target.value === 'true' }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      <option value="true">Activo</option>
                      <option value="false">Inactivo</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-[#1B1F24] mb-1">Descripción</label>
                  <textarea
                    rows={2}
                    value={formState.description}
                    onChange={(e) => setFormState((s) => ({ ...s, description: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#1B1F24] mb-1">Notas internas</label>
                  <input
                    type="text"
                    value={formState.notes}
                    onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                    placeholder="Solo visible para personal interno"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              {/* Live Preview Column */}
              <div className="space-y-3">
                <p className="text-xs font-bold text-[#0A2540]">Vista previa en vivo</p>
                <div className="rounded-xl border border-slate-200 p-4 bg-[#F7F9FC] space-y-3">
                  <ProductThumb
                    product={{
                      name: formatDisplayName(formState.name, 'Sin nombre'),
                      image: formState.image,
                      iconKey: formState.iconKey,
                      category: formState.category,
                    }}
                    size="xl"
                  />
                  <div>
                    <p
                      data-testid="product-drawer-live-name"
                      className="text-sm font-bold text-[#1B1F24]"
                    >
                      {formatDisplayName(formState.name, 'Sin nombre')}
                    </p>
                    <p className="text-[11px] text-[#5B6770] font-mono">
                      {formState.sku || 'CF-SKU'} · {formState.category}
                    </p>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-extrabold text-[#1E5EFF] tabular-nums">
                      {formatCOP(formState.price || 0)}
                    </span>
                    <StockStatusBadge stock={formState.stock} minStock={formState.minStock} compact />
                  </div>
                  <StockProgressBar stock={formState.stock} minStock={formState.minStock} />
                </div>

                <div className="pt-4 flex flex-col gap-2">
                  <button
                    type="submit"
                    disabled={!canSaveForm}
                    className="w-full py-2.5 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors"
                  >
                    Guardar producto
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormDrawerOpen(false)}
                    className="w-full py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770]"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE SINGLE PRODUCT MODAL WITH 3s COUNTDOWN */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[60] bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0A2540]">
              ¿Estás seguro de eliminar este producto?
            </h3>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F7F9FC] border border-slate-200">
              <ProductThumb product={deleteTarget} size="md" />
              <div>
                <p className="text-xs font-bold text-[#1B1F24]">{deleteTarget.name}</p>
                <p className="text-[11px] font-mono text-[#5B6770]">{deleteTarget.sku}</p>
              </div>
            </div>

            {productHasInvoices(deleteTarget.id) ? (
              <div className="p-3 rounded-xl bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708] text-xs space-y-2">
                <p className="font-bold">Este producto tiene facturas asociadas</p>
                <p>Por normativa DIAN no se puede eliminar definitivamente. Puedes desactivarlo para ocultarlo de nuevas ventas.</p>
                <button
                  type="button"
                  onClick={() => {
                    setProducts((prev) =>
                      prev.map((p) => (p.id === deleteTarget.id ? { ...p, active: false } : p))
                    );
                    onAddAudit('Desactivar producto', deleteTarget.sku, 'Desactivado por tener facturas asociadas');
                    onToast('info', `${deleteTarget.name} desactivado`);
                    setDeleteTarget(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#F79009] text-white font-semibold"
                >
                  Desactivar producto
                </button>
              </div>
            ) : (
              <p className="text-xs text-[#B42318] font-medium">
                Esta acción enviará el producto a la papelera (puedes deshacer o restaurar después).
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleteCountdown > 0 || productHasInvoices(deleteTarget.id)}
                onClick={confirmDeleteSingle}
                className="px-4 py-2 rounded-xl bg-[#F04438] disabled:bg-slate-300 text-white text-xs font-semibold tabular-nums"
              >
                {deleteCountdown > 0
                  ? `Eliminar definitivamente (${deleteCountdown}…)`
                  : 'Eliminar definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BULK DELETE MODAL WITH 3s COUNTDOWN */}
      {bulkDeleteOpen && (
        <div className="fixed inset-0 z-[60] bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-[#0A2540]">
              Eliminar seleccionados ({selectedIds.length})
            </h3>
            <div className="max-h-40 overflow-y-auto space-y-1 text-xs bg-[#F7F9FC] p-3 rounded-xl border border-slate-200">
              {products
                .filter((p) => selectedIds.includes(p.id))
                .map((p) => (
                  <p key={p.id} className="flex justify-between">
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="font-mono text-[#5B6770]">{p.sku}</span>
                  </p>
                ))}
            </div>
            <p className="text-xs text-[#B42318]">
              Esta acción no se puede deshacer sin acudir a la papelera. Los productos con facturas asociadas se omitirán.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleteCountdown > 0}
                onClick={confirmDeleteBulk}
                className="px-4 py-2 rounded-xl bg-[#F04438] disabled:bg-slate-300 text-white text-xs font-semibold tabular-nums"
              >
                {deleteCountdown > 0
                  ? `Eliminar definitivamente (${deleteCountdown}…)`
                  : 'Eliminar definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADJUST STOCK MODAL */}
      {adjustStockTarget && (
        <div className="fixed inset-0 z-[60] bg-[#0A2540]/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAdjustStockSubmit} className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#0A2540]">
              Ajustar stock · {adjustStockTarget.name}
            </h3>
            <p className="text-[#5B6770]">Stock actual: <strong>{adjustStockTarget.stock}</strong> unidades</p>
            <div>
              <label className="block font-semibold mb-1">Variación (+ entrada / - salida)</label>
              <input
                type="number"
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Motivo</label>
              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustStockTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 font-semibold text-[#5B6770]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1E5EFF] text-white font-semibold"
              >
                Aplicar ajuste
              </button>
            </div>
          </form>
        </div>
      )}

      {/* BULK STOCK MODAL */}
      {bulkStockModal && (
        <div className="fixed inset-0 z-[60] bg-[#0A2540]/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-5 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#0A2540]">
              Sumar stock a {selectedIds.length} productos
            </h3>
            <input
              type="number"
              value={bulkStockValue}
              onChange={(e) => setBulkStockValue(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 tabular-nums"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBulkStockModal(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 font-semibold text-[#5B6770]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const delta = Number(bulkStockValue) || 0;
                  setProducts((prev) =>
                    prev.map((p) =>
                      selectedIds.includes(p.id)
                        ? { ...p, stock: Math.max(0, p.stock + delta), updatedAt: new Date().toISOString() }
                        : p
                    )
                  );
                  setBulkStockModal(false);
                  onToast('success', `Stock ajustado en ${selectedIds.length} productos`);
                }}
                className="px-4 py-2 rounded-xl bg-[#1E5EFF] text-white font-semibold"
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TRASH MODAL */}
      {showTrashModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Papelera de productos ({trash.length})</h3>
              <button type="button" onClick={() => setShowTrashModal(false)} className="p-1 rounded hover:bg-slate-100">
                <X size={16} />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2">
              {trash.length === 0 ? (
                <p className="text-center py-8 text-[#5B6770]">La papelera está vacía.</p>
              ) : (
                trash.map((item) => (
                  <div key={item.product.id} className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#1B1F24]">{item.product.name}</p>
                      <p className="text-[#5B6770]">
                        Eliminado el {formatDateTimeCO(item.deletedAt)} por {item.deletedBy}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setProducts((prev) => [item.product, ...prev]);
                          setTrash((prev) => prev.filter((t) => t.product.id !== item.product.id));
                          onToast('success', `${item.product.name} restaurado`);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EAF1FF] text-[#1E5EFF] font-semibold inline-flex items-center gap-1"
                      >
                        <RotateCcw size={12} />
                        Restaurar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTrash((prev) => prev.filter((t) => t.product.id !== item.product.id));
                          onToast('info', 'Eliminado permanentemente de la papelera');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#FEF3F2] text-[#F04438] font-semibold"
                      >
                        Purgar
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* AUDIT / HISTORY MODAL */}
      {showAuditModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-2xl w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Historial y Auditoría del Sistema</h3>
              <button type="button" onClick={() => setShowAuditModal(false)} className="p-1 rounded hover:bg-slate-100">
                <X size={16} />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {auditLog.map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#0A2540]">
                      {entry.action} · <span className="font-mono text-[#1E5EFF]">{entry.entity}</span>
                    </p>
                    <p className="text-[#5B6770]">{entry.detail}</p>
                  </div>
                  <div className="text-right shrink-0 text-[11px] text-[#5B6770] tabular-nums">
                    <p className="font-semibold text-[#1B1F24]">{entry.user}</p>
                    <p>{formatDateTimeCO(entry.timestamp)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PRODUCT COMPARATOR MODAL (UP TO 3) */}
      {showCompareModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-3xl w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0A2540]">Comparador de productos ({compareIds.length}/3)</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCompareIds([]);
                    setShowCompareModal(false);
                  }}
                  className="text-[#F04438] font-semibold"
                >
                  Limpiar
                </button>
                <button type="button" onClick={() => setShowCompareModal(false)} className="p-1 rounded hover:bg-slate-100">
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {products
                .filter((p) => compareIds.includes(p.id))
                .map((p) => (
                  <div key={p.id} className="p-3.5 rounded-xl border border-slate-200 bg-[#F7F9FC] space-y-2">
                    <ProductThumb product={p} size="md" />
                    <p className="font-bold text-[#0A2540]">{p.name}</p>
                    <p className="font-mono text-[#5B6770]">{p.sku}</p>
                    <p className="text-base font-extrabold text-[#1E5EFF] tabular-nums">{formatCOP(p.price)}</p>
                    <p>Costo: <strong>{formatCOP(p.cost)}</strong></p>
                    <p>Margen: <strong>{Math.round(((p.price - p.cost) / p.price) * 100)}%</strong></p>
                    <p>Stock: <strong>{p.stock} uds</strong> (mín {p.minStock})</p>
                    <p>Proveedor: {p.supplier}</p>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* IMPORT CSV / EXCEL MODAL */}
      {showImportModal && (
        <ImportProductsModal
          existingSkus={products.map((p) => p.sku)}
          onClose={() => setShowImportModal(false)}
          onImport={(imported) => {
            setProducts((prev) => [...imported, ...prev]);
            onAddAudit('Importar productos', `${imported.length} registros`, 'Carga masiva CSV/Excel');
            onToast('success', 'Productos cargados correctamente');
            setShowImportModal(false);
          }}
        />
      )}
    </div>
  );
}

function ImportProductsModal({
  existingSkus,
  onClose,
  onImport,
}: {
  existingSkus: string[];
  onClose: () => void;
  onImport: (newProducts: Product[]) => void;
}) {
  const [step, setStep] = useState<'upload' | 'preview' | 'importing'>('upload');
  const [progress, setProgress] = useState(0);
  const [rows, setRows] = useState<
    Array<{
      name: string;
      sku: string;
      category: Category;
      price: number;
      stock: number;
      minStock: number;
      error?: string;
      warning?: string;
    }>
  >([]);

  const loadSampleCsv = () => {
    setRows([
      {
        name: 'Carpeta legajadora plástica',
        sku: 'CF-IMP-NEW1',
        category: 'Oficina y Archivadores',
        price: 2600,
        stock: 24,
        minStock: 10,
      },
      {
        name: 'Esfero negro (duplicado prueba)',
        sku: existingSkus[0] || 'CF-CUA-100',
        category: 'Escritura',
        price: 1200,
        stock: 30,
        minStock: 10,
        error: 'SKU duplicado en el catálogo',
      },
      {
        name: 'Block cuadriculado oficio',
        sku: 'CF-PAP-NEW2',
        category: 'Papel y Resmas',
        price: 4900,
        stock: 15,
        minStock: 5,
        warning: 'Sin descripción (se usará texto por defecto)',
      },
    ]);
    setStep('preview');
  };

  const handleFileChange = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length <= 1) {
        loadSampleCsv();
        return;
      }
      const parsed = lines.slice(1).map((line, i) => {
        const cols = line.split(',');
        const name = (cols[0] || '').replace(/"/g, '').trim();
        const sku = (cols[1] || `CF-CSV-${i + 1}`).trim().toUpperCase();
        const price = Number(cols[4]) || 2000;
        const stock = Number(cols[6]) || 10;
        const minStock = Number(cols[7]) || 5;
        const dup = existingSkus.includes(sku);
        return {
          name: name || `Producto importado ${i + 1}`,
          sku,
          category: 'Otros' as Category,
          price,
          stock,
          minStock,
          error: dup ? 'SKU duplicado en el catálogo' : undefined,
        };
      });
      setRows(parsed);
      setStep('preview');
    };
    reader.readAsText(file);
  };

  const validRows = rows.filter((r) => !r.error);

  const runImport = () => {
    setStep('importing');
    setProgress(25);
    setTimeout(() => setProgress(65), 250);
    setTimeout(() => {
      setProgress(100);
      const created: Product[] = validRows.map((r, idx) => ({
        id: `p-imp-${Date.now()}-${idx}`,
        name: r.name,
        sku: r.sku,
        barcode: `77021119${String(Date.now()).slice(-5)}${idx}`,
        category: r.category,
        subcategory: 'Importado',
        price: r.price,
        wholesalePrice: Math.round(r.price * 0.88),
        schoolPrice: Math.round(r.price * 0.85),
        cost: Math.round(r.price * 0.6),
        ivaRate: 0.19,
        stock: r.stock,
        minStock: r.minStock,
        unit: 'Unidad',
        supplier: 'Importación CSV',
        image: IMG_PAPEL_OFICINA,
        iconKey: 'package',
        gallery: [IMG_PAPEL_OFICINA],
        description: 'Producto incorporado mediante carga masiva.',
        specs: { Origen: 'Importación CSV' },
        tags: ['Nuevo'],
        active: true,
        updatedAt: new Date().toISOString(),
        recentSales30d: 0,
        priceHistory: [{ date: formatDateCO(new Date()), price: r.price, reason: 'Carga masiva', user: 'Sistema' }],
      }));
      onImport(created);
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#0A2540]">Cargar productos (CSV / Excel)</h3>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-slate-100">
            <X size={16} />
          </button>
        </div>

        {step === 'upload' && (
          <div className="space-y-4">
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleFileChange(e.dataTransfer.files[0]);
              }}
              className="border-2 border-dashed border-[#1E5EFF]/40 bg-[#EAF1FF]/30 rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-[#EAF1FF]/60"
            >
              <Upload size={28} className="text-[#1E5EFF] mb-2" />
              <p className="font-bold text-[#0A2540]">Arrastra tu archivo CSV o Excel aquí</p>
              <p className="text-[#5B6770] mt-1">o haz clic para seleccionar desde tu equipo</p>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
                className="hidden"
              />
            </label>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={loadSampleCsv}
                className="text-[#1E5EFF] font-semibold underline"
              >
                Probar con archivo de ejemplo (validación en vivo)
              </button>
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-[#5B6770]">
                Cancelar
              </button>
            </div>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between bg-[#F7F9FC] p-3 rounded-xl border border-slate-200">
              <span>
                Válidas: <strong className="text-[#12B76A]">{validRows.length}</strong> · Con error:{' '}
                <strong className="text-[#F04438]">{rows.length - validRows.length}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  setRows((prev) =>
                    prev.map((r) =>
                      r.error
                        ? { ...r, sku: suggestAlternativeSku(existingSkus, r.sku), error: undefined }
                        : r
                    )
                  )
                }
                className="text-[#1E5EFF] font-semibold underline"
              >
                Corregir SKUs automáticamente
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {rows.map((r, i) => (
                <div
                  key={i}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    r.error
                      ? 'bg-[#FEF3F2] border-[#FECDCA]'
                      : r.warning
                        ? 'bg-[#FFFAEB] border-[#FEDF89]'
                        : 'bg-white border-slate-200'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-[#1B1F24]">{r.name}</p>
                    <p className="font-mono text-[#5B6770]">
                      {r.sku} · {formatCOP(r.price)} · Stock {r.stock}
                    </p>
                    {r.error && <p className="text-[#B42318] font-semibold">{r.error}</p>}
                    {r.warning && <p className="text-[#B54708]">{r.warning}</p>}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-[#5B6770]"
              >
                Atrás
              </button>
              <button
                type="button"
                disabled={validRows.length === 0}
                onClick={runImport}
                className="px-4 py-2 rounded-xl bg-[#1E5EFF] disabled:bg-slate-300 text-white font-semibold"
              >
                Importar {validRows.length} válidos
              </button>
            </div>
          </div>
        )}

        {step === 'importing' && (
          <div className="py-6 space-y-3 text-center">
            <p className="font-bold text-[#0A2540]">Importando catálogo...</p>
            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-[#1E5EFF] transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
