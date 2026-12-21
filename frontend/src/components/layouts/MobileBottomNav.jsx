import React from "react";
import { useNavigate } from "react-router-dom";
import {
  LuLayoutDashboard,
  LuArrowLeftRight,
  LuSlidersHorizontal,
  LuTarget,
  LuSparkles,
} from "react-icons/lu";

const BOTTOM_NAV_ITEMS = [
  { label: "Dashboard", shortLabel: "Home", icon: LuLayoutDashboard, path: "/dashboard" },
  { label: "Transactions", shortLabel: "Txns", icon: LuArrowLeftRight, path: "/transactions" },
  { label: "Budgets", shortLabel: "Budgets", icon: LuSlidersHorizontal, path: "/budgets" },
  { label: "Goals", shortLabel: "Goals", icon: LuTarget, path: "/goals" },
  { label: "AI Copilot", shortLabel: "Copilot", icon: LuSparkles, path: "/copilot" },
];

const MobileBottomNav = ({ activeMenu }) => {
  const navigate = useNavigate();

  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#080808]/95 backdrop-blur-lg border-t border-gray-200/80 dark:border-[#222222] pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1.5 px-1.5 transition-colors"
    >
      <div className="grid grid-cols-5 items-center max-w-md mx-auto">
        {BOTTOM_NAV_ITEMS.map((item) => {
          const isActive = activeMenu === item.label;
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition-colors cursor-pointer min-w-0 ${
                isActive
                  ? "text-green-600 dark:text-green-400"
                  : "text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-200"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              <div
                className={`flex items-center justify-center w-9 h-7 rounded-xl transition-colors ${
                  isActive ? "bg-green-50 dark:bg-[#0c1f13]" : "bg-transparent"
                }`}
              >
                <Icon className="text-[19px]" />
              </div>
              <span
                className={`text-[10px] leading-tight truncate max-w-full ${
                  isActive ? "font-bold" : "font-medium"
                }`}
              >
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export default MobileBottomNav;
