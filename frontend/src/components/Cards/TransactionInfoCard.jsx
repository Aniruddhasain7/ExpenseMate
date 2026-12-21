import React from "react";
import {
  LuTrendingUp,
  LuTrendingDown,
  LuTrash2,
} from "react-icons/lu";
import { useCurrency } from "../../context/CurrencyContext";
import { getDefaultCategoryIcon } from "../../utils/helper";

const TransactionInfoCard = ({
  title,
  icon,
  date,
  amount,
  type,
  hideDeleteBtn,
  onDelete,
}) => {
  const { formatAmount } = useCurrency();
  const displayIcon = icon || getDefaultCategoryIcon(title, type);

  const getAmountStyles = () =>
    type === "income"
      ? "bg-emerald-50 text-emerald-600 border border-emerald-200/60 dark:bg-[#0c1f13] dark:text-green-400 dark:border-[#1b3d26]"
      : "bg-rose-50 text-rose-600 border border-rose-200/60 dark:bg-[#200c0f] dark:text-rose-400 dark:border-[#3d1b20]";

  return (
    <div className="group relative flex items-center gap-2.5 sm:gap-3.5 mt-1.5 p-2.5 sm:p-3 rounded-xl hover:bg-slate-100/70 dark:hover:bg-[#141414] transition-colors">
      <div className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center text-base sm:text-lg text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-[#181818] rounded-xl shrink-0 border border-slate-200/50 dark:border-[#282828] overflow-hidden">
        {displayIcon ? (
          typeof displayIcon === "string" ? (
            displayIcon.startsWith("http") || displayIcon.includes("cdn.jsdelivr.net") || displayIcon.endsWith(".png") ? (
              <img
                src={displayIcon.startsWith("http") ? displayIcon : `https://${displayIcon.replace(/^\/\//, "")}`}
                alt="icon"
                className="w-5 h-5 sm:w-6 sm:h-6 object-contain"
              />
            ) : (
              <span>{displayIcon}</span>
            )
          ) : (
            React.createElement(displayIcon)
          )
        ) : (
          <span>{type === "income" ? "💰" : "💳"}</span>
        )}
      </div>

      <div className="flex-1 flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0 pr-1">
          <p className="text-xs sm:text-sm text-slate-800 dark:text-white font-medium truncate">
            {title}
          </p>
          <p className="text-[11px] sm:text-xs text-slate-400 dark:text-gray-400 mt-0.5 truncate">
            {date}
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!hideDeleteBtn && (
            <button
              className="text-slate-400 hover:text-rose-500 dark:text-gray-500 dark:hover:text-rose-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer p-1.5"
              onClick={onDelete}
              title="Delete transaction"
              aria-label="Delete"
            >
              <LuTrash2 size={15} />
            </button>
          )}

          <div
            className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold whitespace-nowrap ${getAmountStyles()}`}
          >
            <span>
              {type === "income" ? "+" : "-"} {formatAmount(amount)}
            </span>
            {type === "income" ? (
              <LuTrendingUp size={13} className="hidden sm:inline shrink-0" />
            ) : (
              <LuTrendingDown size={13} className="hidden sm:inline shrink-0" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TransactionInfoCard;
