import React, { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calculator,
  ClipboardList,
  Lock,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  Settings,
  ShoppingCart,
  Store,
  Truck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  ConfiguracionNegocio,
  PosNavSection,
  ProductoInterno,
  UsuarioInterno,
} from '../../types/pos';
import { formatCOP } from '../../utils/formatters';
import { formatTicketNumber, isStockLow } from '../../utils/posLogic';
import { PWAInstallButton } from './PWAInstallButton';

interface PosShellProps {
  config: ConfiguracionNegocio;
  activeNav: PosNavSection;
  onSelectNav: (nav: PosNavSection) => void;
  onLogout: () => void;
  currentUser: UsuarioInterno;
  productos: ProductoInterno[];
  cartCount: number;
  lowStockCount: number;
  pendingPedidosCount: number;
  protectedSections: PosNavSection[];
  menuUnlocked: boolean;
  onLockMenu: () => void;
  onQuickAvatarChange: () => void;
  children: React.ReactNode;
}

export const NAV_ITEMS: Array<{
  id: PosNavSection;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}> = [
  { id: 'caja', label: 'Caja y Ventas', icon: ShoppingCart },
  { id: 'cotizaciones', label: 'Cotizaciones / Encargos', icon: ClipboardList },
  { id: 'pedidos', label: 'Pedidos', icon: Truck },
  { id: 'comprobantes', label: 'Historial / Auditoría', icon: ReceiptText },
  { id: 'inventario', label: 'Inventario', icon: Package },
  { id: 'cierre', label: 'Cierre de caja', icon: Calculator },
  { id: 'clientes', label: 'Clientes y Proveedores', icon: Users },
  { id: 'operadores', label: 'Operadores', icon: UserCog },
  { id: 'configuracion', label: 'Configuración', icon: Settings },
];

export function PosShell({
  config,
  activeNav,
  onSelectNav,
  onLogout,
  currentUser,
  productos,
  cartCount,
  lowStockCount,
  pendingPedidosCount,
  protectedSections,
  menuUnlocked,
  onLockMenu,
  onQuickAvatarChange,
  children,
}: PosShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showAlertsDropdown, setShowAlertsDropdown] = useState(false);

  const activeProducts = productos.filter((p) => p.activo && !p.esServicio);
  const criticalList = activeProducts.filter((p) =>
    isStockLow(p.stockActual, p.stockMinimo, p.esServicio)
  );
  const disponiblesCount = activeProducts.filter((p) => p.stockActual > 0).length;
  const userInitial = (currentUser.nombre.trim()[0] || 'C').toUpperCase();

  const renderSidebar = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex flex-col h-full bg-[#0A2540] text-white">
      {/* Brand header */}
      <div
        className={`h-14 px-3 flex items-center border-b border-white/10 shrink-0 ${
          isCollapsed ? 'justify-center' : 'justify-between gap-2'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1E5EFF] flex items-center justify-center shrink-0 shadow-sm">
            <Store size={17} className="text-white" />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold leading-tight tracking-tight text-white line-clamp-1">
                {config.nombreComercial}
              </p>
              <p className="text-[10px] text-blue-200/85 truncate">
                Control interno · Cód. 49
              </p>
            </div>
          )}
        </div>
        {!isMobile && !isCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(true)}
            aria-label="Colapsar menú lateral"
            title="Colapsar menú"
            className="p-1.5 rounded-lg text-blue-200/80 hover:text-white hover:bg-white/10 shrink-0"
          >
            <PanelLeftClose size={15} />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {!isMobile && isCollapsed && (
        <div className="px-2 pt-2 flex justify-center shrink-0">
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expandir menú lateral"
            title="Expandir menú"
            className="p-1.5 rounded-lg text-blue-200/80 hover:text-white hover:bg-white/10"
          >
            <PanelLeftOpen size={15} />
          </button>
        </div>
      )}

      {/* Navigation links */}
      <nav aria-label="Menú principal" className="flex-1 overflow-y-auto p-2 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          const isLocked = protectedSections.includes(item.id) && !menuUnlocked;
          const showBadge =
            (item.id === 'caja' && cartCount > 0) ||
            (item.id === 'inventario' && lowStockCount > 0) ||
            (item.id === 'pedidos' && pendingPedidosCount > 0);
          const badgeVal =
            item.id === 'caja'
              ? cartCount
              : item.id === 'pedidos'
                ? pendingPedidosCount
                : lowStockCount;

          return (
            <button
              key={item.id}
              type="button"
              title={isCollapsed ? `${item.label}${isLocked ? ' (protegido)' : ''}` : undefined}
              onClick={() => {
                onSelectNav(item.id);
                setMobileMenuOpen(false);
              }}
              className={`relative w-full flex items-center ${
                isCollapsed ? 'justify-center px-2 py-2.5' : 'justify-between gap-1.5 px-2.5 py-2'
              } rounded-xl text-left text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1E5EFF] text-white shadow-sm font-semibold'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon size={16} className="shrink-0" />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!isCollapsed && (
                <span className="inline-flex items-center gap-1 shrink-0">
                  {showBadge && (
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full tabular-nums shrink-0 ${
                        item.id === 'inventario'
                          ? 'bg-[#FEF3F2] text-[#B42318]'
                          : item.id === 'pedidos'
                            ? 'bg-[#FFFAEB] text-[#B54708]'
                            : 'bg-white text-[#1E5EFF]'
                      }`}
                    >
                      {badgeVal}
                    </span>
                  )}
                  {isLocked && (
                    <Lock
                      size={12}
                      aria-label="Sección protegida con PIN"
                      className={active ? 'text-white/90' : 'text-blue-200/80'}
                    />
                  )}
                </span>
              )}
              {isCollapsed && showBadge && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#F04438]" />
              )}
              {isCollapsed && !showBadge && isLocked && (
                <Lock size={9} className="absolute bottom-1 right-1 text-blue-200/80" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom store identity & tax status */}
      <div className="p-2.5 border-t border-white/10 space-y-1.5 shrink-0 text-xs">
        {!isCollapsed && (
          <>
            <div className="px-2.5 py-1.5 rounded-lg bg-white/10 text-blue-100 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#12B76A] shrink-0" />
              <span className="text-[10px] font-semibold truncate">
                POS interno · Cód. 49 activo
              </span>
            </div>
            <div className="px-1 text-[10px] text-slate-300 space-y-0.5 leading-tight">
              <p className="font-semibold text-white truncate">{config.propietaria}</p>
              <p className="font-mono tabular-nums">NIT: {config.nit}</p>
              <p className="text-blue-200/80">No responsable de IVA</p>
            </div>
          </>
        )}
        {menuUnlocked && (
          <button
            type="button"
            title="Bloquear menú administrativo"
            onClick={() => {
              onLockMenu();
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-center gap-1.5 ${
              isCollapsed ? 'p-2' : 'px-2.5 py-1.5'
            } rounded-lg bg-[#1E5EFF]/25 hover:bg-[#1E5EFF]/40 text-blue-100 text-xs font-bold transition-colors`}
          >
            <Lock size={13} />
            {!isCollapsed && <span>Bloquear menú</span>}
          </button>
        )}
        <button
          type="button"
          title="Cerrar sesión"
          onClick={() => {
            setMobileMenuOpen(false);
            onLogout();
          }}
          className={`w-full flex items-center justify-center gap-1.5 ${
            isCollapsed ? 'p-2' : 'px-2.5 py-1.5'
          } rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors`}
        >
          <LogOut size={14} />
          {!isCollapsed && <span>Cerrar sesión</span>}
        </button>
      </div>
    </div>
  );

  const activeLabel = NAV_ITEMS.find((n) => n.id === activeNav)?.label || 'Caja y Ventas';

  return (
    <div className="w-full min-h-screen flex bg-[#F7F9FC] text-[#1B1F24] overflow-x-hidden">
      {/* Desktop Collapsible Slim Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-screen sticky top-0 no-print transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[64px]' : 'w-[216px]'
        }`}
      >
        {renderSidebar(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#0A2540]/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-[240px] max-w-[85vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Cerrar menú"
              className="absolute right-2.5 top-3 p-1.5 rounded-lg text-white/80 hover:bg-white/10 z-20"
            >
              <X size={17} />
            </button>
            {renderSidebar(false, true)}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 w-full">
        {/* Top Bar 56px */}
        <header className="h-14 bg-white border-b border-slate-200 px-3 sm:px-4 flex items-center justify-between gap-2 sticky top-0 z-30 shrink-0 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú"
              className="lg:hidden p-2 rounded-xl border border-slate-200 text-[#0A2540] hover:bg-slate-50"
            >
              <Menu size={18} />
            </button>

            <h1 className="text-base sm:text-lg font-bold text-[#0A2540] whitespace-nowrap truncate">
              {activeLabel}
            </h1>

            <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#EAF1FF]/70 border border-[#DCE6FA] text-xs font-semibold text-[#0A2540] tabular-nums whitespace-nowrap">
              <span>Siguiente:</span>
              <span className="text-[#1E5EFF] font-bold">
                {formatTicketNumber(config.consecutivoTicket)}
              </span>
            </div>

            {/* Always-visible quick indicators bar */}
            <div
              className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#F7F9FC] border border-slate-200 text-xs font-medium tabular-nums"
              aria-label="Resumen de inventario y venta"
            >
              <button
                type="button"
                onClick={() => onSelectNav('inventario')}
                className="text-[#B42318] font-semibold hover:underline whitespace-nowrap"
              >
                {criticalList.length} por acabarse
              </button>
              <span className="text-slate-300" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => onSelectNav('inventario')}
                className="text-[#027A48] font-semibold hover:underline whitespace-nowrap"
              >
                {disponiblesCount} disponibles
              </button>
              <span className="text-slate-300" aria-hidden="true">|</span>
              <button
                type="button"
                onClick={() => onSelectNav('caja')}
                className="text-[#1E5EFF] font-semibold hover:underline whitespace-nowrap"
              >
                {cartCount} en venta
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <PWAInstallButton />
            {/* Critical Stock Bell Dropdown */}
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
                      Artículos por acabarse ({criticalList.length})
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
                            onSelectNav('inventario');
                          }}
                          className="w-full text-left px-4 py-2.5 hover:bg-[#EAF1FF]/50 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1B1F24] truncate">
                              {p.nombre}
                            </p>
                            <p className="text-[11px] text-[#5B6770]">
                              {p.sku} · {formatCOP(p.precioVentaFinal)}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FEF3F2] text-[#B42318] text-[11px] font-bold shrink-0 tabular-nums">
                            <AlertTriangle size={12} />
                            {p.stockActual}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Operador activo en sesión */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
              <button
                type="button"
                onClick={onQuickAvatarChange}
                title="Cambiar foto de perfil"
                aria-label="Cambiar foto de perfil del usuario activo"
                className="w-8 h-8 rounded-full bg-[#EAF1FF] border border-[#DCE6FA] hover:ring-2 hover:ring-[#1E5EFF] text-[#1E5EFF] font-extrabold text-xs flex items-center justify-center shrink-0 overflow-hidden transition-shadow"
              >
                {currentUser.avatar ? (
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.nombre}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  userInitial
                )}
              </button>
              <div className="hidden sm:flex flex-col min-w-0 leading-tight">
                <span className="text-xs font-bold text-[#0A2540] truncate max-w-[160px]">
                  {currentUser.nombre}
                </span>
                <span className="text-[10px] font-semibold text-[#5B6770]">
                  {currentUser.rol}
                </span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Cerrar sesión / Cambiar operador"
                aria-label="Cerrar sesión"
                className="ml-1 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F7F9FC] hover:bg-[#FEF3F2] hover:border-[#FDA29B] hover:text-[#B42318] text-xs font-bold text-[#0A2540] transition-colors whitespace-nowrap"
              >
                <LogOut size={14} />
                <span className="hidden md:inline">Cerrar sesión</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  );
}
