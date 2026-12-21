import React, { useContext } from "react";
import { UserContext } from "../../context/UserContext";
import Navbar from "./Navbar";
import SideMenu from "./SideMenu";
import MobileBottomNav from "./MobileBottomNav";

const DashboardLayout = ({ children, activeMenu }) => {
  const { user } = useContext(UserContext);

  return (
    <div className="min-h-screen bg-[#fcfbfc] dark:bg-[#000000] text-slate-900 dark:text-white transition-colors">
      <Navbar activeMenu={activeMenu} />

      {user && (
        <div className="flex">
          <div className="hidden lg:block shrink-0">
            <SideMenu activeMenu={activeMenu} />
          </div>

          <main className="grow px-3.5 sm:px-6 lg:px-8 pt-4 sm:py-6 pb-24 lg:pb-6 max-w-7xl mx-auto w-full min-w-0 overflow-x-hidden">
            {children}
          </main>

          <MobileBottomNav activeMenu={activeMenu} />
        </div>
      )}
    </div>
  );
};

export default DashboardLayout;
