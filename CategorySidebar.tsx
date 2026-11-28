import React from 'react';
import { X, ChevronRight } from 'lucide-react';

interface SparepartCategory {
  icon: string;
  label: string;
  desc: string;
}

interface CategorySidebarProps {
  isOpen: boolean;
  onClose: () => void;
  categories: SparepartCategory[];
  onCategorySelect: (categoryLabel: string) => void;
}

export default function CategorySidebar({ isOpen, onClose, categories, onCategorySelect }: CategorySidebarProps) {
  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/30 backdrop-blur-sm z-40 transition-opacity duration-300"
        onClick={onClose}
      />
      
      {/* Sidebar */}
      <div
        ref={(el) => {
          if (el) {
            el.style.transform = 'translateX(0)';
            el.style.transition = 'transform 0.3s ease-out';
          }
        }}
        className="fixed left-0 top-0 h-full w-80 bg-white border-r border-slate-200 z-50 shadow-xl transform -translate-x-full flex flex-col"
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-[#EB1C24] to-[#D11A2A]">
          <div className="flex items-center gap-2">
            <span className="text-xl">📋</span>
            <h2 className="text-lg font-bold text-white">Kategori Suku Cadang</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-white/80 hover:text-white transition-colors cursor-pointer rounded-lg hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Categories List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {categories.map((cat, index) => (
            <button
              key={index}
              onClick={() => onCategorySelect(cat.label)}
              className="w-full text-left p-4 rounded-xl border border-slate-200 hover:border-[#EB1C24] hover:bg-red-50 transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-start gap-3">
                <span className="text-2xl shrink-0 group-hover:scale-110 transition-transform duration-200">
                  {cat.icon}
                </span>
                <div className="flex-1">
                  <h3 className="font-bold text-slate-800 group-hover:text-[#EB1C24] transition-colors mb-1">
                    {cat.label}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {cat.desc}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#EB1C24] transition-colors shrink-0 mt-0.5" />
              </div>
            </button>
          ))}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50">
          <p className="text-xs text-slate-500 text-center">
            Klik pada kategori untuk melihat semua produk
          </p>
        </div>
      </div>
    </>
  );
}