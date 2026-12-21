import React from "react";
import { LuX } from "react-icons/lu";

export const Modal = ({ children, isOpen, onClose, title }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[88dvh] sm:max-h-[90vh] overflow-y-auto bg-white dark:bg-[#101010] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-b-0 sm:border-b border-slate-200/80 dark:border-[#242424] transition-all pb-[env(safe-area-inset-bottom)] sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-white dark:bg-[#101010] sticky top-0 z-10">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-[#333333]" />
        </div>
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-[#222222] sticky top-4 sm:top-0 z-10 bg-white dark:bg-[#101010]">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white pr-2 truncate">
            {title}
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:text-gray-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1c1c1c] transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <LuX size={18} />
          </button>
        </div>

        <div className="p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
};
