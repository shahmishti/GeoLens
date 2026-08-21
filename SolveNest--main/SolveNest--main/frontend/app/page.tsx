"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Globe, Camera, ArrowRight, BarChart2, GitCompare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { areasService, HistoryItem } from '@/services/areas-service';
import { useTranslation } from '@/lib/i18n';

export default function HomePage() {
  const router = useRouter();
  const { t } = useTranslation();
  const [recentHistory, setRecentHistory] = useState<HistoryItem[]>([]);

  useEffect(() => {
    try {
      const items = areasService.getHistory().slice(0, 4);
      setRecentHistory(items);
    } catch {
      setRecentHistory([]);
    }
  }, []);

  return (
    <div className="max-w-4xl mx-auto space-y-10 py-6 md:py-10 px-4">
      {/* 1. Header Section */}
      <section className="text-center space-y-2.5 pt-2">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-neutral-900">
          {t('home.heading')}
        </h1>
        <p className="text-base md:text-lg text-brand-neutral-700 max-w-2xl mx-auto leading-relaxed">
          {t('home.subheading')}
        </p>
        <p className="text-xs md:text-sm text-brand-neutral-700 font-medium">
          {t('home.noTechRequired')}
        </p>
      </section>

      {/* 2. Primary Actions (Only Two Major Actions) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        {/* Option 1: Explore an area */}
        <div className="bg-white border border-brand-neutral-200 rounded-brand-lg p-6 md:p-8 flex flex-col justify-between shadow-brand-sm hover:shadow-brand-md transition-all">
          <div className="space-y-4">
            <div className="w-14 h-14 rounded-full bg-brand-green-50 text-brand-green-700 flex items-center justify-center">
              <Globe className="h-7 w-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-brand-neutral-900">
                {t('home.exploreAreaTitle')}
              </h2>
              <p className="text-sm text-brand-neutral-700 leading-relaxed">
                {t('home.exploreAreaDesc')}
              </p>
            </div>
          </div>

          <div className="pt-6">
            <Link href="/select-area" className="block w-full">
              <Button
                variant="primary"
                size="lg"
                className="w-full justify-center text-sm md:text-base font-semibold py-3"
              >
                {t('home.choosePlaceBtn')}
              </Button>
            </Link>
          </div>
        </div>

        {/* Option 2: Upload an image */}
        <div className="bg-white border border-brand-neutral-200 rounded-brand-lg p-6 md:p-8 flex flex-col justify-between shadow-brand-sm hover:shadow-brand-md transition-all">
          <div className="space-y-4">
            <div className="w-14 h-14 rounded-full bg-brand-blue-50 text-brand-blue-700 flex items-center justify-center">
              <Camera className="h-7 w-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-brand-neutral-900">
                {t('home.uploadImageTitle')}
              </h2>
              <p className="text-sm text-brand-neutral-700 leading-relaxed">
                {t('home.uploadImageDesc')}
              </p>
            </div>
          </div>

          <div className="pt-6">
            <Link href="/image-analysis" className="block w-full">
              <Button
                variant="secondary"
                size="lg"
                className="w-full justify-center text-sm md:text-base font-semibold py-3"
              >
                {t('home.uploadImageBtn')}
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 3. Recent Activity */}
      {recentHistory.length > 0 && (
        <section className="space-y-3 pt-6 border-t border-brand-neutral-200">
          <div className="flex items-center justify-between">
            <h3 className="text-base md:text-lg font-bold text-brand-neutral-900">
              {t('home.recentActivity')}
            </h3>
            <Link
              href="/history"
              className="text-xs md:text-sm font-semibold text-brand-green-700 hover:text-brand-green-800 flex items-center gap-1 transition-colors"
            >
              {t('home.viewAll')} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <Card className="border-brand-neutral-200 shadow-brand-sm bg-white overflow-hidden">
            <CardContent className="p-0">
              <ul className="divide-y divide-brand-neutral-100">
                {recentHistory.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (item.type === 'analysis') {
                          router.push(`/viewer?area=${item.areaId}`);
                        } else {
                          router.push(`/compare?area=${item.areaId}`);
                        }
                      }}
                      className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-brand-neutral-50 transition-colors group cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`p-2 rounded-brand-md ${
                            item.type === 'analysis'
                              ? 'bg-brand-green-50 text-brand-green-700'
                              : 'bg-brand-blue-50 text-brand-blue-700'
                          }`}
                        >
                          {item.type === 'analysis' ? (
                            <BarChart2 className="h-4 w-4" />
                          ) : (
                            <GitCompare className="h-4 w-4" />
                          )}
                        </div>
                        <div>
                          <span className="text-sm font-semibold text-brand-neutral-900 block">
                            {item.areaName}
                          </span>
                          <span className="text-xs text-brand-neutral-700">
                            {item.type === 'analysis' ? t('common.analysis') : t('common.comparison')}
                            {item.date ? ` · ${item.date}` : ''}
                            {item.beforeDate && item.afterDate
                              ? ` · ${item.beforeDate} → ${item.afterDate}`
                              : ''}
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-brand-neutral-700 group-hover:text-brand-neutral-900 transition-colors" />
                    </button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}
