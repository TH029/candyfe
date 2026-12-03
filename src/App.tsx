import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AuditEntry,
  AuthSession,
  Customer,
  DeliveryChannel,
  DianStatus,
  Invoice,
  InvoiceDeliveryLog,
  InvoiceItem,
  MessageTemplate,
  NavSection,
  Product,
  StoreConfig,
  ToastMessage,
  TrashItem,
  User,
} from './types';
import {
  INITIAL_AUDIT_LOG,
  INITIAL_CUSTOMERS,
  INITIAL_INVOICES,
  INITIAL_MESSAGE_TEMPLATES,
  INITIAL_PRODUCTS,
  INITIAL_STORE_CONFIG,
  INITIAL_USERS,
} from './data/seedData';
import { canPerformAction, computeNextDeliveryStatus } from './utils/businessLogic';
import { formatCOP, formatDateTimeCO } from './utils/formatters';
import { SendInvoicePayload } from './components/SendInvoiceModal';
import { LoginScreen } from './components/LoginScreen';
import { AppShell } from './components/AppShell';
import { NuevaFacturaView } from './components/NuevaFacturaView';
import { ProductosView } from './components/ProductosView';
import { VentasDiaView } from './components/VentasDiaView';
import { FacturasEmitidasView } from './components/FacturasEmitidasView';
import { ReportesView } from './components/ReportesView';
import { ConfiguracionView } from './components/ConfiguracionView';
import { MiPerfilView } from './components/MiPerfilView';
import { AccessDeniedScreen, ToastContainer } from './components/ui/SharedUI';

const SESSION_KEY = 'candyfe_auth_session';
const STORAGE_KEYS = {
  users: 'candyfe_users_v1',
  products: 'candyfe_products_v1',
  trash: 'candyfe_trash_v1',
  customers: 'candyfe_customers_v1',
  invoices: 'candyfe_invoices_v1',
  storeConfig: 'candyfe_store_config_v1',
  auditLog: 'candyfe_audit_log_v1',
  activeCustomer: 'candyfe_active_customer_v1',
  invoiceItems: 'candyfe_invoice_items_v1',
  messageTemplates: 'candyfe_message_templates_v1',
} as const;
const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

const VALID_NAV_SECTIONS: NavSection[] = [
  'nueva_factura',
  'productos',
  'ventas_dia',
  'facturas',
  'reportes',
  'configuracion',
  'mi_perfil',
];

function parseNavFromLocation(): NavSection | null {
  if (typeof window === 'undefined') return null;
  const hashClean = window.location.hash.replace(/^#\/?/, '').trim().toLowerCase();
  if (VALID_NAV_SECTIONS.includes(hashClean as NavSection)) {
    return hashClean as NavSection;
  }
  const params = new URLSearchParams(window.location.search);
  const vistaParam = params.get('vista')?.trim().toLowerCase() || '';
  if (VALID_NAV_SECTIONS.includes(vistaParam as NavSection)) {
    return vistaParam as NavSection;
  }
  const pathClean = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (VALID_NAV_SECTIONS.includes(pathClean as NavSection)) {
    return pathClean as NavSection;
  }
  return null;
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function hydrateInvoices(stored: Invoice[]): Invoice[] {
  const seedById = new Map(INITIAL_INVOICES.map((inv) => [inv.id, inv]));
  return stored.map((inv) => {
    const seed = seedById.get(inv.id);
    if (!inv.deliveryStatus && seed?.deliveryStatus) {
      return {
        ...inv,
        deliveryStatus: seed.deliveryStatus,
        deliveryHistory: seed.deliveryHistory || [],
      };
    }
    return {
      ...inv,
      deliveryStatus: inv.deliveryStatus || 'Pendiente',
      deliveryHistory: inv.deliveryHistory || [],
    };
  });
}

export default function App() {
  const [users, setUsers] = useState<User[]>(() =>
    loadFromStorage<User[]>(STORAGE_KEYS.users, INITIAL_USERS)
  );
  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed: AuthSession = JSON.parse(raw);
      if (Date.now() > parsed.expiresAt) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [activeNav, setActiveNav] = useState<NavSection>(
    () => parseNavFromLocation() || 'nueva_factura'
  );
  const [products, setProducts] = useState<Product[]>(() =>
    loadFromStorage<Product[]>(STORAGE_KEYS.products, INITIAL_PRODUCTS)
  );
  const [trash, setTrash] = useState<TrashItem[]>(() =>
    loadFromStorage<TrashItem[]>(STORAGE_KEYS.trash, [])
  );
  const [customers, setCustomers] = useState<Customer[]>(() =>
    loadFromStorage<Customer[]>(STORAGE_KEYS.customers, INITIAL_CUSTOMERS)
  );
  const [invoices, setInvoices] = useState<Invoice[]>(() =>
    hydrateInvoices(loadFromStorage<Invoice[]>(STORAGE_KEYS.invoices, INITIAL_INVOICES))
  );
  const [storeConfig, setStoreConfig] = useState<StoreConfig>(() =>
    loadFromStorage<StoreConfig>(STORAGE_KEYS.storeConfig, INITIAL_STORE_CONFIG)
  );
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(() =>
    loadFromStorage<AuditEntry[]>(STORAGE_KEYS.auditLog, INITIAL_AUDIT_LOG)
  );
  const [messageTemplates, setMessageTemplates] = useState<MessageTemplate[]>(() =>
    loadFromStorage<MessageTemplate[]>(STORAGE_KEYS.messageTemplates, INITIAL_MESSAGE_TEMPLATES)
  );

  // Active POS draft state
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>(() =>
    loadFromStorage<InvoiceItem[]>(STORAGE_KEYS.invoiceItems, [])
  );
  const [activeCustomer, setActiveCustomer] = useState<Customer>(() =>
    loadFromStorage<Customer>(STORAGE_KEYS.activeCustomer, INITIAL_CUSTOMERS[0])
  );

  // Persist changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users));
    } catch {
      // ignore storage quota errors
    }
  }, [users]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(products));
    } catch {
      // ignore storage quota errors
    }
  }, [products]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.trash, JSON.stringify(trash));
    } catch {
      // ignore storage quota errors
    }
  }, [trash]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customers, JSON.stringify(customers));
    } catch {
      // ignore storage quota errors
    }
  }, [customers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.invoices, JSON.stringify(invoices));
    } catch {
      // ignore storage quota errors
    }
  }, [invoices]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.storeConfig, JSON.stringify(storeConfig));
      const storeLabel = storeConfig.businessName.trim() || 'Sin nombre';
      document.title = `${storeLabel} — Control de Ventas y Facturación DIAN`;
    } catch {
      // ignore storage quota errors
    }
  }, [storeConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.auditLog, JSON.stringify(auditLog));
    } catch {
      // ignore storage quota errors
    }
  }, [auditLog]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.invoiceItems, JSON.stringify(invoiceItems));
    } catch {
      // ignore storage quota errors
    }
  }, [invoiceItems]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.activeCustomer, JSON.stringify(activeCustomer));
    } catch {
      // ignore storage quota errors
    }
  }, [activeCustomer]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.messageTemplates, JSON.stringify(messageTemplates));
    } catch {
      // ignore storage quota errors
    }
  }, [messageTemplates]);

  useEffect(() => {
    const syncFromUrl = () => {
      const parsed = parseNavFromLocation();
      if (parsed) setActiveNav(parsed);
    };
    window.addEventListener('hashchange', syncFromUrl);
    return () => window.removeEventListener('hashchange', syncFromUrl);
  }, []);

  // UI & Accessibility preferences
  const [offlineMode, setOfflineMode] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Cross-module navigation helpers
  const [focusedProductId, setFocusedProductId] = useState<string | null>(null);
  const [openCreateProductSignal, setOpenCreateProductSignal] = useState(false);

  const posSearchRef = useRef<HTMLInputElement | null>(null);
  const productsSearchRef = useRef<HTMLInputElement | null>(null);

  const currentUser = users.find((u) => u.id === session?.userId) || null;

  // Toggle high contrast class on root element
  useEffect(() => {
    const root = document.documentElement;
    if (highContrast) root.classList.add('high-contrast');
    else root.classList.remove('high-contrast');
  }, [highContrast]);

  // Auto check 8h session expiration periodically
  useEffect(() => {
    if (!session) return;
    const interval = setInterval(() => {
      if (Date.now() > session.expiresAt) {
        localStorage.removeItem(SESSION_KEY);
        setSession(null);
      }
    }, 30000);
    return () => clearInterval(interval);
  }, [session]);

  const addToast = useCallback(
    (
      type: ToastMessage['type'],
      message: string,
      onUndo?: () => void,
      undoLabel?: string
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, type, message, onUndo, undoLabel }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addAudit = useCallback(
    (action: string, entity: string, detail: string, actor?: User) => {
      const u = actor || currentUser;
      setAuditLog((prev) => [
        {
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: new Date().toISOString(),
          user: u?.name || 'Sistema',
          role: u?.role || 'Administrador',
          action,
          entity,
          detail,
        },
        ...prev,
      ]);
    },
    [currentUser]
  );

  // Global keyboard shortcuts (F2 new product, F3 search, Ctrl+E edit)
  useEffect(() => {
    if (!currentUser) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        if (canPerformAction(currentUser.role, 'create_product')) {
          setActiveNav('productos');
          setOpenCreateProductSignal(true);
        } else {
          addToast('error', 'No tienes permisos para esta acción');
        }
      } else if (e.key === 'F3') {
        e.preventDefault();
        if (activeNav === 'nueva_factura') posSearchRef.current?.focus();
        else if (activeNav === 'productos') productsSearchRef.current?.focus();
        else {
          setActiveNav('productos');
          setTimeout(() => productsSearchRef.current?.focus(), 60);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        if (activeNav !== 'productos') setActiveNav('productos');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentUser, activeNav, addToast]);

  const handleLoginSuccess = (user: User, rememberMe: boolean) => {
    const newSession: AuthSession = {
      userId: user.id,
      loginAt: Date.now(),
      expiresAt: Date.now() + EIGHT_HOURS_MS,
      rememberMe,
    };
    if (rememberMe) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
    setSession(newSession);
    const requestedRoute = parseNavFromLocation();
    setActiveNav(requestedRoute || 'nueva_factura');
    addAudit('Inicio de sesión', 'Sistema', `Ingreso exitoso como ${user.role}`, user);
    addToast('success', `Bienvenido, ${user.name}`);
  };

  const handleLogout = () => {
    if (currentUser) {
      addAudit('Cierre de sesión', 'Sistema', 'Sesión cerrada manualmente');
    }
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
  };

  const handleSyncProductInInvoice = useCallback((updated: Product) => {
    setInvoiceItems((prev) =>
      prev.map((item) =>
        item.productId === updated.id
          ? {
              ...item,
              name: updated.name,
              sku: updated.sku,
              ivaRate: updated.ivaRate,
              availableStock: updated.stock,
            }
          : item
      )
    );
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.dianStatus === 'Borrador'
          ? {
              ...inv,
              items: inv.items.map((item) =>
                item.productId === updated.id ? { ...item, name: updated.name } : item
              ),
            }
          : inv
      )
    );
  }, []);

  const handleSaveCustomerToDirectory = useCallback(
    (customerToSave: Customer, saveToDirectory = true) => {
      const cleanName = customerToSave.name.trim();
      const cleanDoc = customerToSave.documentNumber.trim();
      const normalizedCustomer: Customer = {
        ...customerToSave,
        name: cleanName,
        documentNumber: cleanDoc,
        email: customerToSave.email.trim(),
        phone: customerToSave.phone.trim(),
        address: customerToSave.address.trim(),
        city: customerToSave.city?.trim() || 'Bogotá',
        department: customerToSave.department?.trim() || 'Bogotá D.C.',
        taxRegime: customerToSave.taxRegime || 'No responsable de IVA',
        economicActivity: customerToSave.economicActivity?.trim() || '',
        notes: customerToSave.notes?.trim() || '',
      };

      if (saveToDirectory) {
        setCustomers((prev) => {
          const existingIndex = prev.findIndex((c) =>
            cleanDoc
              ? c.documentNumber.trim().toLowerCase() === cleanDoc.toLowerCase()
              : c.name.trim().toLowerCase() === cleanName.toLowerCase()
          );
          if (existingIndex >= 0) {
            return prev.map((c, idx) => (idx === existingIndex ? normalizedCustomer : c));
          }
          return [normalizedCustomer, ...prev];
        });
      }
      setActiveCustomer(normalizedCustomer);
      addAudit(
        'Guardar cliente',
        cleanDoc || cleanName,
        `Cliente "${cleanName}" actualizado en factura${saveToDirectory ? ' y guardado para futuras facturas' : ''}`
      );
      addToast('success', 'Cliente guardado correctamente');
    },
    [addAudit, addToast]
  );

  const nextInvoiceNumber = `${storeConfig.dianPrefix}-${String(1045 + invoices.length).padStart(6, '0')}`;

  const handleEmitInvoice = (newInvoice: Invoice) => {
    // Decrement product stock
    setProducts((prev) =>
      prev.map((p) => {
        const line = newInvoice.items.find((it) => it.productId === p.id);
        if (!line) return p;
        return {
          ...p,
          stock: Math.max(0, p.stock - line.quantity),
          recentSales30d: p.recentSales30d + line.quantity,
          updatedAt: new Date().toISOString(),
        };
      })
    );
    setInvoices((prev) => [newInvoice, ...prev]);
    setInvoiceItems([]);
    addAudit(
      newInvoice.offlineQueued ? 'Factura en cola offline' : 'Emitir factura',
      newInvoice.number,
      `Total ${formatCOP(newInvoice.total)} · ${newInvoice.customer.name || 'Cliente no registrado'}`
    );
    addToast(
      newInvoice.offlineQueued ? 'warning' : 'success',
      newInvoice.offlineQueued
        ? `Sin conexión: ${newInvoice.number} guardada en cola de envío DIAN`
        : `Factura aprobada. CUFE: ${newInvoice.cufe}`
    );
  };

  const handleSaveDraft = (draft: Invoice) => {
    setInvoices((prev) => [draft, ...prev]);
    setInvoiceItems([]);
    addAudit('Guardar borrador', draft.number, `Borrador guardado por ${formatCOP(draft.total)}`);
    addToast('success', `Borrador ${draft.number} guardado correctamente`);
  };

  const handleSendInvoice = useCallback(
    (invoice: Invoice, payload: SendInvoicePayload) => {
      if (!currentUser || !canPerformAction(currentUser.role, 'enviar_factura')) {
        addToast('error', 'Solo el cajero o administrador pueden enviar facturas');
        return;
      }

      const nowIso = new Date().toISOString();
      const channelsSent: Array<'correo' | 'whatsapp'> =
        payload.channel === 'ambos'
          ? ['correo', 'whatsapp']
          : [payload.channel as 'correo' | 'whatsapp'];

      const newLogs: InvoiceDeliveryLog[] = channelsSent.map((ch, idx) => ({
        id: `del-${Date.now()}-${idx}`,
        timestamp: nowIso,
        channel: ch,
        recipient: ch === 'correo' ? payload.email : payload.phone,
        message: payload.message,
        sentBy: currentUser.name,
        sentByRole: currentUser.role,
        attachedPdf: payload.attachedPdf,
        attachedXml: payload.attachedXml,
        whatsappUrl: ch === 'whatsapp' ? payload.whatsappUrl : undefined,
      }));

      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === invoice.id
            ? {
                ...inv,
                deliveryStatus: computeNextDeliveryStatus(inv.deliveryStatus, payload.channel),
                deliveryHistory: [...(inv.deliveryHistory || []), ...newLogs],
              }
            : inv
        )
      );

      const cleanDoc = invoice.customer.documentNumber.trim().toLowerCase();
      const cleanName = invoice.customer.name.trim().toLowerCase();
      const matchesCustomer = (c: Customer) =>
        cleanDoc
          ? c.documentNumber.trim().toLowerCase() === cleanDoc
          : c.name.trim().toLowerCase() === cleanName;

      setCustomers((prev) =>
        prev.map((c) =>
          matchesCustomer(c) ? { ...c, lastCustomMessage: payload.message } : c
        )
      );
      setActiveCustomer((prev) =>
        matchesCustomer(prev) ? { ...prev, lastCustomMessage: payload.message } : prev
      );

      const channelSummary = newLogs
        .map((l) => `${l.channel === 'correo' ? 'correo' : 'WhatsApp'} (${l.recipient})`)
        .join(' y ');

      addAudit(
        'Enviar factura',
        invoice.number,
        `Enviada por ${channelSummary} el ${formatDateTimeCO(nowIso)} por ${currentUser.name}`
      );

      const toastMsg: Record<DeliveryChannel, string> = {
        correo: 'Factura enviada por correo correctamente',
        whatsapp: 'Factura enviada por WhatsApp correctamente',
        ambos: 'Factura enviada por correo y WhatsApp correctamente',
      };
      addToast('success', toastMsg[payload.channel]);
    },
    [currentUser, addAudit, addToast]
  );

  const handleSyncOfflineQueue = () => {
    if (offlineMode) {
      addToast('warning', 'Desactiva el modo sin conexión para sincronizar con la DIAN.');
      return;
    }
    const queued = invoices.filter((i) => i.dianStatus === 'Pendiente (Sin conexión)');
    if (queued.length === 0) return;
    setInvoices((prev) =>
      prev.map((i) =>
        i.dianStatus === 'Pendiente (Sin conexión)'
          ? { ...i, dianStatus: 'Aceptada', offlineQueued: false }
          : i
      )
    );
    addAudit('Sincronizar cola DIAN', `${queued.length} facturas`, 'Facturas enviadas y aceptadas');
    addToast('success', `${queued.length} factura(s) sincronizadas con la DIAN`);
  };

  const handleAddSingleProductToPos = (p: Product) => {
    if (p.stock <= 0) {
      addToast('warning', `${p.name} está agotado. Agrégalo desde Nueva Factura para confirmar stock 0.`);
      setActiveNav('nueva_factura');
      return;
    }
    setInvoiceItems((prev) => {
      const existing = prev.find((i) => i.productId === p.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === p.id ? { ...i, quantity: Math.min(p.stock, i.quantity + 1) } : i
        );
      }
      const nextOrder = prev.reduce((max, i) => Math.max(max, i.addedOrder), 0) + 1;
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          sku: p.sku,
          image: p.image,
          iconKey: p.iconKey,
          unitPrice: p.price,
          ivaRate: p.ivaRate,
          quantity: 1,
          availableStock: p.stock,
          discountType: 'percent',
          discountValue: 0,
          addedOrder: nextOrder,
        },
      ];
    });
    addToast('success', `${p.name} agregado a la factura`);
  };

  const offlineQueueCount = invoices.filter(
    (i) => i.dianStatus === 'Pendiente (Sin conexión)'
  ).length;

  // Enforce Mandatory Role Login
  if (!currentUser || !session) {
    return (
      <>
        <LoginScreen
          users={users}
          storeName={storeConfig.businessName}
          onLoginSuccess={handleLoginSuccess}
          onFailedAttemptAudit={(email, reason) =>
            addAudit('Intento fallido login', email || 'Desconocido', reason)
          }
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // RBAC Route Guard
  const isNavAllowed = (): boolean => {
    if (activeNav === 'nueva_factura') return canPerformAction(currentUser.role, 'view_nueva_factura');
    if (activeNav === 'productos') return canPerformAction(currentUser.role, 'view_productos');
    if (activeNav === 'ventas_dia') return canPerformAction(currentUser.role, 'view_ventas_dia');
    if (activeNav === 'facturas') return canPerformAction(currentUser.role, 'view_facturas');
    if (activeNav === 'reportes') return canPerformAction(currentUser.role, 'view_reportes');
    if (activeNav === 'configuracion') return canPerformAction(currentUser.role, 'view_configuracion');
    return true;
  };

  return (
    <>
      <AppShell
        currentUser={currentUser}
        storeName={storeConfig.businessName}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        products={products}
        invoiceItemsCount={invoiceItems.length}
        offlineMode={offlineMode}
        onToggleOffline={() => {
          setOfflineMode((prev) => {
            const next = !prev;
            addToast(
              next ? 'warning' : 'success',
              next
                ? 'Modo sin conexión activado. Las facturas se guardarán en cola.'
                : 'Conexión DIAN restablecida'
            );
            return next;
          });
        }}
        offlineQueueCount={offlineQueueCount}
        onSyncOfflineQueue={handleSyncOfflineQueue}
        highContrast={highContrast}
        onToggleHighContrast={() => setHighContrast((prev) => !prev)}
        showOnboarding={showOnboarding}
        onToggleOnboarding={() => setShowOnboarding((prev) => !prev)}
        sessionExpiresAt={session.expiresAt}
        onLogout={handleLogout}
        onJumpToProduct={(pid) => {
          setFocusedProductId(pid);
          setActiveNav('productos');
        }}
      >
        {!isNavAllowed() ? (
          <AccessDeniedScreen
            role={currentUser.role}
            onGoBack={() => setActiveNav('nueva_factura')}
          />
        ) : activeNav === 'nueva_factura' ? (
          <NuevaFacturaView
            currentUser={currentUser}
            products={products}
            customers={customers}
            storeConfig={storeConfig}
            invoiceItems={invoiceItems}
            setInvoiceItems={setInvoiceItems}
            customer={activeCustomer}
            setCustomer={setActiveCustomer}
            onSaveCustomer={handleSaveCustomerToDirectory}
            offlineMode={offlineMode}
            showOnboarding={showOnboarding}
            onDismissOnboarding={() => setShowOnboarding(false)}
            onEmitInvoice={handleEmitInvoice}
            onSaveDraft={handleSaveDraft}
            messageTemplates={messageTemplates}
            onSaveTemplates={setMessageTemplates}
            onSendInvoice={handleSendInvoice}
            onToast={addToast}
            onNavigateToProducts={() => setActiveNav('productos')}
            nextInvoiceNumber={nextInvoiceNumber}
            searchInputRef={posSearchRef}
          />
        ) : activeNav === 'productos' ? (
          <ProductosView
            currentUser={currentUser}
            products={products}
            setProducts={setProducts}
            trash={trash}
            setTrash={setTrash}
            invoices={invoices}
            auditLog={auditLog}
            onAddAudit={addAudit}
            onSyncProductInInvoice={handleSyncProductInInvoice}
            onAddToInvoice={handleAddSingleProductToPos}
            onToast={addToast}
            focusedProductId={focusedProductId}
            onClearFocusedProduct={() => setFocusedProductId(null)}
            externalOpenCreate={openCreateProductSignal}
            onClearExternalOpenCreate={() => setOpenCreateProductSignal(false)}
            searchInputRef={productsSearchRef}
          />
        ) : activeNav === 'ventas_dia' ? (
          <VentasDiaView
            currentUser={currentUser}
            invoices={invoices}
            onCloseRegisterAudit={(total, count) =>
              addAudit('Cierre de caja', 'Caja Principal', `Cierre por ${formatCOP(total)} en ${count} facturas`)
            }
            onToast={addToast}
          />
        ) : activeNav === 'facturas' ? (
          <FacturasEmitidasView
            currentUser={currentUser}
            invoices={invoices}
            customers={customers}
            storeConfig={storeConfig}
            messageTemplates={messageTemplates}
            onSaveTemplates={setMessageTemplates}
            onSendInvoice={handleSendInvoice}
            onUpdateInvoiceStatus={(id, status: DianStatus) =>
              setInvoices((prev) =>
                prev.map((inv) => (inv.id === id ? { ...inv, dianStatus: status } : inv))
              )
            }
            onLoadDraftToPos={(draft) => {
              setInvoiceItems(draft.items);
              setActiveCustomer(draft.customer);
              setActiveNav('nueva_factura');
              addToast('info', `Borrador ${draft.number} cargado en Nueva Factura`);
            }}
            onToast={addToast}
          />
        ) : activeNav === 'reportes' ? (
          <ReportesView products={products} invoices={invoices} onToast={addToast} />
        ) : activeNav === 'configuracion' ? (
          <ConfiguracionView
            storeConfig={storeConfig}
            setStoreConfig={setStoreConfig}
            users={users}
            setUsers={setUsers}
            onAddAudit={addAudit}
            onToast={addToast}
          />
        ) : (
          <MiPerfilView
            currentUser={currentUser}
            onUpdateName={(newName) => {
              const cleanName = newName.trim();
              setUsers((prev) =>
                prev.map((u) => (u.id === currentUser.id ? { ...u, name: cleanName } : u))
              );
              addAudit(
                'Actualizar nombre',
                currentUser.email,
                `Nombre actualizado de "${currentUser.name}" a "${cleanName}"`
              );
            }}
            onChangePassword={(newPass) => {
              setUsers((prev) =>
                prev.map((u) => (u.id === currentUser.id ? { ...u, password: newPass } : u))
              );
              addAudit('Cambio de contraseña', currentUser.email, 'Contraseña actualizada desde Mi perfil');
            }}
            onToast={addToast}
          />
        )}
      </AppShell>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
