import { useState } from 'react';
import type { PublicUser } from '../types/lms';
import {
  AwardIcon,
  BookOpenIcon,
  CompassIcon,
  HelpCircleIcon,
  LogOutIcon,
  MenuIcon,
  SettingsIcon,
  XIcon
} from './Icons';

export type AppView = 'dashboard' | 'catalog' | 'course' | 'certificates' | 'admin' | 'guide';

interface NavbarProps {
  user: PublicUser;
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onLogout: () => void;
}

const ROLE_LABELS: Record<PublicUser['role'], string> = {
  student: 'Estudiante',
  instructor: 'Docente',
  admin: 'Administrador'
};

export function Navbar({ user, activeView, onNavigate, onLogout }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const canManage = user.role === 'instructor' || user.role === 'admin';

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: typeof BookOpenIcon;
    visible: boolean;
  }> = [
    { id: 'dashboard', label: 'Mi Aprendizaje', icon: BookOpenIcon, visible: true },
    { id: 'catalog', label: 'Catálogo', icon: CompassIcon, visible: canManage },
    { id: 'certificates', label: 'Certificados', icon: AwardIcon, visible: true },
    { id: 'admin', label: 'Gestión Docente', icon: SettingsIcon, visible: canManage },
    { id: 'guide', label: 'Guía', icon: HelpCircleIcon, visible: true }
  ];

  const handleNav = (view: AppView) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  return (
    <header className="no-print edugane-navbar sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center p-1 shadow-xs">
            <img src="/image.png" alt="EduGane" className="w-full h-full object-contain" />
          </div>
          <div>
            <span className="font-display font-bold text-lg text-slate-900 tracking-tight block leading-none">
              EduGane
            </span>
            <span className="text-[11px] text-slate-500 font-medium">Campus Virtual</span>
          </div>
        </button>

        <nav className="hidden md:flex items-center gap-1.5">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const isActive =
                activeView === item.id || (activeView === 'course' && item.id === 'dashboard');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`relative z-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'text-indigo-700'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="nav-active-pill absolute inset-0 -z-10 rounded-xl bg-indigo-50"
                    />
                  )}
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2.5 pr-2">
            <div
              className={`w-9 h-9 rounded-full bg-gradient-to-br ${user.avatarColor} text-white font-bold text-xs flex items-center justify-center shadow-sm`}
            >
              {user.name
                .split(' ')
                .slice(0, 2)
                .map((p) => p[0])
                .join('')
                .toUpperCase()}
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-slate-800">{user.name}</p>
              <p className="text-[11px] text-slate-500 font-medium">{ROLE_LABELS[user.role]}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            title="Cerrar sesión"
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
          >
            <LogOutIcon className="w-4 h-4" />
            <span>Salir</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
            aria-label="Abrir menú"
          >
            {mobileOpen ? <XIcon className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-100 bg-white px-4 py-3 space-y-1.5">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50"
          >
            <LogOutIcon className="w-4 h-4" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      )}
    </header>
  );
}
