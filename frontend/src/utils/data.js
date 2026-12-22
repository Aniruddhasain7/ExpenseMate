import {
  LuLayoutDashboard,
  LuArrowLeftRight,
  LuLogOut,
  LuRepeat,
  LuSlidersHorizontal,
  LuTarget,
  LuSparkles,
} from "react-icons/lu";

export const SIDE_MENU_DATA = [
  {
    id: "01",
    label: "Dashboard",
    icon: LuLayoutDashboard,
    path: "/dashboard",
  },
  {
    id: "02",
    label: "Transactions",
    icon: LuArrowLeftRight,
    path: "/transactions",
  },
  {
    id: "03",
    label: "Budgets",
    icon: LuSlidersHorizontal,
    path: "/budgets",
  },
  {
    id: "04",
    label: "Goals",
    icon: LuTarget,
    path: "/goals",
  },
  {
    id: "05",
    label: "AI Copilot",
    icon: LuSparkles,
    path: "/copilot",
  },
  {
    id: "06",
    label: "Recurring",
    icon: LuRepeat,
    path: "/recurring",
  },
  {
    id: "07",
    label: "Logout",
    icon: LuLogOut,
    path: "logout",
  },
];