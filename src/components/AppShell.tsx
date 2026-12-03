import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Clock,
  Contrast,
  DollarSign,
  FileCheck2,
  HelpCircle,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  Store,
  User as UserIcon,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { NavSection, Product, User } from '../types';
import {
  canPerformAction,
  formatDisplayName,
  getStockStatus,
  getUserInitial,
} from '../utils/businessLogic';
import { formatCOP } from '../utils/formatters';

interface AppShellProps {
  currentUser: User;
  storeName: string;
  activeNav: NavSection;
  onSelectNav: (nav: NavSection) => void;
  products: Product[];
  invoiceItemsCount: number;
  offlineMode: boolean;
  onToggleOffline: () => void;
  offlineQueueCount: number;
  onSyncOfflineQueue: () => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
  showOnboarding: boolean;
  onToggleOnboarding: () => void;
  sessionExpiresAt: number;
  onLogout: () => void;
  onJumpToProduct: (productId: string) => void;
  children: React.ReactNode;
}

export function AppShell({
  currentUser,
  storeName,
  activeNav,
  onSelectNav,
  products,
  invoiceItemsCount,
  offlineMode,
  onToggleOffline,
  offlineQueueCount,
  onSyncOfflineQueue,
  highContrast,
  onToggleHighContrast,
  showOnboarding,
  onToggleOnboarding,
  sessionExpiresAt,
  onLogout,
  onJumpToProduct,
  children,
}: AppShellProps) {
  const displayStoreName = formatDisplayName(storeName, 'Sin nombre');
  const displayUserName = formatDisplayName(currentUser.name, 'Sin nombre');
  const userInitial = getUserInitial(currentUser.name);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showAlertsDropdown, setShowAlertsDropdown] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const activeProducts = products.filter((p) => p.active);
  const porAcabarseList = activeProducts.filter(
    (p) => getStockStatus(p.stock, p.minStock) === 'por_acabarse'
  );
  const agotadosList = activeProducts.filter(
    (p) => getStockStatus(p.stock, p.minStock) === 'agotado'
  );
  const criticalList = [...porAcabarseList, ...agotadosList];
  const disponiblesCount = activeProducts.filter((p) => p.stock > 0).length;

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    allowed: boolean;
    badgeText?: string;
    badgeAlert?: boolean;
  }> = [
    {
      id: 'nueva_factura',
      label: 'Nueva Factura',
      icon: Receipt,
      allowed: canPerformAction(currentUser.role, 'view_nueva_factura'),
      badgeText: invoiceItemsCount > 0 ? String(invoiceItemsCount) : undefined,
    },
    {
      id: 'productos',
      label:
        porAcabarseList.length > 0
          ? `Productos (${porAcabarseList.length} por acabarse)`
          : 'Productos',
      icon: Package,
      allowed: canPerformAction(currentUser.role, 'view_productos'),
      badgeAlert: porAcabarseList.length > 0,
    },
    {
      id: 'ventas_dia',
      label: 'Ventas del día',
      icon: DollarSign,
      allowed: canPerformAction(currentUser.role, 'view_ventas_dia'),
    },
    {
      id: 'facturas',
      label: 'Facturas emitidas',
      icon: FileCheck2,
      allowed: canPerformAction(currentUser.role, 'view_facturas'),
    },
    {
      id: 'reportes',
      label: 'Reportes',
      icon: BarChart3,
      allowed: canPerformAction(currentUser.role, 'view_reportes'),
    },
    {
      id: 'configuracion',
      label: 'Configuración',
      icon: Settings,
      allowed: canPerformAction(currentUser.role, 'view_configuracion'),
    },
    {
      id: 'mi_perfil',
      label: 'Mi perfil',
      icon: UserIcon,
      allowed: true,
    },
  ];

  const remainingHours = Math.max(
    1,
    Math.ceil((sessionExpiresAt - Date.now()) / (1000 * 60 * 60))
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0A2540] text-white">
      {/* Brand */}
      <div className="h-16 px-4 flex items-center gap-3 border-b border-white/10 shrink-0">
        <div className="w-9 h-9 rounded-xl bg-[#1E5EFF] flex items-center justify-center shrink-0">
          <Store size={19} className="text-white" />
        </div>
        <div className="min-w-0">
          <p
            data-testid="sidebar-store-name"
            className="text-sm font-bold tracking-tight text-white truncate"
          >
            {displayStoreName}
          </p>
          <p className="text-[11px] text-blue-200/80 truncate">
            POS y Facturación DIAN
          </p>
        </div>
      </div>

      {/* Nav links */}
      <nav aria-label="Menú principal" className="flex-1 overflow-y-auto p-3 space-y-1">
        {navItems
          .filter((item) => item.allowed)
          .map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#1E5EFF] text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon size={17} className="shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badgeText && (
                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-white text-[#1E5EFF] tabular-nums shrink-0">
                    {item.badgeText}
                  </span>
                )}
              </button>
            );
          })}
      </nav>

      {/* Bottom utilities */}
      <div className="p-3 border-t border-white/10 space-y-1.5 shrink-0 text-xs">
        <button
          type="button"
          onClick={onToggleOffline}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-colors ${
            offlineMode
              ? 'bg-[#F79009]/20 text-[#FEDF89]'
              : 'text-slate-300 hover:bg-white/10'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {offlineMode ? <WifiOff size={15} /> : <Wifi size={15} />}
            <span>{offlineMode ? 'Sin conexión (Simulado)' : 'Conexión DIAN activa'}</span>
          </span>
        </button>

        {offlineQueueCount > 0 && (
          <button
            type="button"
            onClick={onSyncOfflineQueue}
            className="w-full px-3 py-1.5 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white font-semibold text-center"
          >
            Sincronizar cola ({offlineQueueCount})
          </button>
        )}

        <div className="flex items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={onToggleHighContrast}
            title="Alternar modo alto contraste"
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl transition-colors ${
              highContrast
                ? 'bg-white text-[#0A2540] font-semibold'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <Contrast size={14} />
            <span className="whitespace-nowrap">Contraste</span>
          </button>
          <button
            type="button"
            onClick={onToggleOnboarding}
            title="Mostrar/ocultar guía de atajos"
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl transition-colors ${
              showOnboarding
                ? 'bg-[#1E5EFF] text-white'
                : 'bg-white/10 text-slate-200 hover:bg-white/15'
            }`}
          >
            <HelpCircle size={14} />
            <span className="whitespace-nowrap">Ayuda</span>
          </button>
        </div>

        <div className="flex items-center justify-between px-2 pt-1 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Clock size={12} />
            Sesión: {remainingHours}h restantes
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F9FC] text-[#1B1F24]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-screen sticky top-0 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0A2540]/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[264px] max-w-[85vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Cerrar menú lateral"
              className="absolute right-3 top-4 p-1.5 rounded-lg text-white/80 hover:bg-white/10 z-20"
            >
              <X size={18} />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar 64px */}
        <header className="h-16 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-3 sticky top-0 z-30 shrink-0 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-[#0A2540] hover:bg-slate-50"
            >
              <Menu size={18} />
            </button>
            <div className="lg:hidden flex items-center gap-1.5 font-bold text-[#1E5EFF] text-sm min-w-0 max-w-[160px]">
              <Store size={16} className="shrink-0" />
              <span data-testid="mobile-store-name" className="truncate">
                {displayStoreName}
              </span>
            </div>

            <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#EAF1FF]/70 border border-[#DCE6FA] text-xs font-bold text-[#0A2540] max-w-[200px]">
              <Store size={14} className="text-[#1E5EFF] shrink-0" />
              <span data-testid="topbar-store-name" className="truncate">
                {displayStoreName}
              </span>
            </div>

            {/* Always-visible indicators bar */}
            <div
              className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#F7F9FC] border border-slate-200 text-xs font-medium tabular-nums"
              aria-label="Resumen de inventario y factura"
            >
              <button
                type="button"
                onClick={() => onSelectNav('productos')}
                className="text-[#B42318] font-semibold hover:underline whitespace-nowrap"
              >
                {porAcabarseList.length} por acabarse
              </button>
              <span className="text-slate-300" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => onSelectNav('productos')}
                className="text-[#027A48] font-semibold hover:underline whitespace-nowrap"
              >
                {disponiblesCount} disponibles
              </button>
              <span className="text-slate-300" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => onSelectNav('nueva_factura')}
                className="text-[#1E5EFF] font-semibold hover:underline whitespace-nowrap"
              >
                {invoiceItemsCount} en factura
              </button>
            </div>

            {offlineMode && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708] text-xs font-semibold whitespace-nowrap">
                <WifiOff size={13} />
                Sin conexión
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Critical Stock Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAlertsDropdown((prev) => !prev)}
                aria-label={`Alertas de stock (${criticalList.length} críticos)`}
                className="relative p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#0A2540] transition-colors"
              >
                <Bell size={18} />
                {criticalList.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F04438] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {criticalList.length}
                  </span>
                )}
              </button>

              {showAlertsDropdown && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-[#F7F9FC]">
                    <span className="text-xs font-bold text-[#0A2540]">
                      Productos críticos ({criticalList.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAlertsDropdown(false)}
                      className="text-xs text-[#5B6770] hover:text-[#1B1F24]"
                    >
                      Cerrar
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {criticalList.length === 0 ? (
                      <p className="p-4 text-xs text-[#5B6770] text-center">
                        Todo el inventario está en niveles óptimos.
                      </p>
                    ) : (
                      criticalList.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setShowAlertsDropdown(false);
                            onJumpToProduct(p.id);
                          }}
                          className="w-full text-left px-4 py-2.5 hover:bg-[#EAF1FF]/50 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1B1F24] truncate">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-[#5B6770]">
                              {p.sku} · {formatCOP(p.price)}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded tabular-nums shrink-0 ${
                              p.stock === 0
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-[#FEF3F2] text-[#B42318]'
                            }`}
                          >
                            {p.stock === 0 ? 'Agotado' : `${p.stock} uds`}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile & Logout */}
            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <button
                type="button"
                onClick={() => onSelectNav('mi_perfil')}
                title="Ir a Mi perfil"
                className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 hover:bg-[#F7F9FC] focus-visible:outline-2 focus-visible:outline-[#1E5EFF] transition-colors text-left"
              >
                <div className="relative shrink-0">
                  <img
                    src={currentUser.avatar}
                    alt={displayUserName}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-slate-200"
                  />
                  <span
                    data-testid="topbar-avatar-initial"
                    className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#1E5EFF] text-white text-[10px] font-bold flex items-center justify-center border border-white shadow-xs"
                    aria-hidden="true"
                  >
                    {userInitial}
                  </span>
                </div>
                <div className="hidden sm:block leading-tight min-w-0 max-w-[160px]">
                  <p
                    data-testid="topbar-user-name"
                    className="text-xs font-semibold text-[#1B1F24] truncate"
                  >
                    {displayUserName}
                  </p>
                  <p className="text-[11px] text-[#1E5EFF] font-medium whitespace-nowrap">
                    {currentUser.role}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(true)}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
                className="p-2 rounded-xl border border-slate-200 hover:bg-[#FEF3F2] hover:border-[#FECDCA] hover:text-[#F04438] text-[#5B6770] transition-colors"
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        </header>

        {/* Critical Stock Banner (when not on POS fixed viewport or dismissible) */}
        {porAcabarseList.length > 0 && !bannerDismissed && activeNav !== 'nueva_factura' && (
          <div className="bg-[#FEF3F2] border-b border-[#FECDCA] px-4 py-2 flex items-center justify-between gap-3 text-xs text-[#B42318] no-print">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle size={15} className="shrink-0 text-[#F04438]" />
              <span className="font-medium truncate">
                Tienes <strong>{porAcabarseList.length}</strong> productos por acabarse. Revísalos antes de que se agoten.
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onSelectNav('productos')}
                className="font-bold underline hover:no-underline whitespace-nowrap"
              >
                Revisar inventario
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Ocultar aviso"
                className="p-0.5 hover:bg-black/5 rounded"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 min-w-0">
          {children}
        </main>
      </div>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-6">
            <h2 id="logout-title" className="text-base font-bold text-[#0A2540]">
              ¿Cerrar sesión?
            </h2>
            <p className="text-sm text-[#5B6770] mt-1.5">
              Saldrás de la sesión de <strong>{currentUser.name}</strong> ({currentUser.role}). Los borradores guardados permanecerán seguros.
            </p>
            <div className="flex justify-end gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770] hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLogoutConfirm(false);
                  onLogout();
                }}
                className="px-4 py-2 rounded-xl bg-[#F04438] text-white text-xs font-semibold hover:bg-[#D92D20]"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
