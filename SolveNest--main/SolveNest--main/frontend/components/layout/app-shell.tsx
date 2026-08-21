"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, Home, Map, Columns, History, HelpCircle, Leaf } from 'lucide-react';
import { clsx } from 'clsx';
import { LanguageSelector } from './language-selector';
import { useTranslation } from '@/lib/i18n';

export interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { t } = useTranslation();

  // Simplified 5 primary navigation destinations for farmers & general users
  const navigationItems = [
    { key: 'nav.home', name: t('nav.home'), href: '/', icon: Home },
    { key: 'nav.myAreas', name: t('nav.myAreas'), href: '/my-areas', icon: Map },
    { key: 'nav.compare', name: t('nav.compare'), href: '/compare', icon: Columns },
    { key: 'nav.history', name: t('nav.history'), href: '/history', icon: History },
    { key: 'nav.help', name: t('nav.help'), href: '/help', icon: HelpCircle },
  ];

  const isActive = (href: string) => {
    if (href === '/') {
      return pathname === '/';
    }
    return pathname.startsWith(href);
  };

  const getPageTitle = () => {
    const activeItem = navigationItems.find(item => isActive(item.href));
    return activeItem ? activeItem.name : 'SolveNest';
  };

  return (
    <div className="flex h-screen overflow-hidden bg-brand-neutral-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 border-r border-brand-neutral-200 bg-white relative z-[999]">
        {/* App Title / Logo */}
        <div className="flex items-center gap-2.5 h-16 px-5 border-b border-brand-neutral-200 bg-white">
          <div className="p-1.5 bg-brand-green-50 text-brand-green-700 rounded-brand-md">
            <Leaf className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-brand-neutral-900 leading-none">SolveNest</h1>
            <span className="text-[10px] text-brand-neutral-700 uppercase font-semibold">Earth Observation</span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {navigationItems.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.key}
                href={item.href}
                className={clsx(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-brand-md text-sm font-medium transition-colors",
                  {
                    "bg-brand-green-50 text-brand-green-800 font-semibold": active,
                    "text-brand-neutral-900 hover:bg-brand-neutral-100": !active,
                  }
                )}
              >
                <Icon className={clsx("h-4 w-4", { "text-brand-green-700": active, "text-brand-neutral-700": !active })} />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </nav>

        {/* Language selector above footer */}
        <div className="px-4 py-3 border-t border-brand-neutral-200 bg-white">
          <LanguageSelector />
        </div>

        {/* Footer info */}
        <div className="p-3 border-t border-brand-neutral-200 bg-white text-center">
          <p className="text-[11px] text-brand-neutral-700">SIH25170 Foundation v1.0</p>
        </div>
      </aside>

      {/* Mobile Drawer (Overlay and Menu) */}
      {isMobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          {/* Overlay */}
          <div
            className="fixed inset-0 bg-brand-neutral-900/40"
            onClick={() => setIsMobileMenuOpen(false)}
          />
          {/* Drawer Menu */}
          <div className="relative flex flex-col w-72 max-w-xs bg-white border-r border-brand-neutral-200">
            {/* Header of Drawer */}
            <div className="flex items-center justify-between h-16 px-5 border-b border-brand-neutral-200">
              <div className="flex items-center gap-2.5">
                <div className="p-1.5 bg-brand-green-50 text-brand-green-700 rounded-brand-md">
                  <Leaf className="h-5 w-5" />
                </div>
                <span className="text-base font-bold text-brand-neutral-900">SolveNest</span>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-1 rounded-brand-md border border-brand-neutral-200 hover:bg-brand-neutral-100 text-brand-neutral-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {/* Drawer Links */}
            <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
              {navigationItems.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={clsx(
                      "flex items-center gap-3 px-3.5 py-2.5 rounded-brand-md text-sm font-medium transition-colors",
                      {
                        "bg-brand-green-50 text-brand-green-800 font-semibold": active,
                        "text-brand-neutral-900 hover:bg-brand-neutral-100": !active,
                      }
                    )}
                  >
                    <Icon className={clsx("h-4 w-4", { "text-brand-green-700": active, "text-brand-neutral-700": !active })} />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </nav>
            {/* Language Selector in Mobile Drawer */}
            <div className="px-4 py-3 border-t border-brand-neutral-200 bg-white">
              <LanguageSelector />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {/* Top Bar on Mobile */}
        <header className="md:hidden flex items-center justify-between h-14 px-4 border-b border-brand-neutral-200 bg-white">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(true)}
            className="p-1.5 rounded-brand-md border border-brand-neutral-200 hover:bg-brand-neutral-100 text-brand-neutral-700"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold text-brand-neutral-900">{getPageTitle()}</span>
          <div className="w-8" />
        </header>

        {/* Dynamic Page Content */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
