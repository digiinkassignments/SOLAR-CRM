import WorkspaceRouteBoundary from '../components/WorkspaceRouteBoundary';
import { uiColors } from '../theme/tokens';
import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import { Box, Toolbar } from "@mui/material";
import SalesSidebar from "./SalesSidebar";
import SalesNavbar from "./SalesNavbar";
import SubscriptionBanner from "../components/SubscriptionBanner";

const EXPANDED_SIDEBAR_WIDTH = 260;
const COLLAPSED_SIDEBAR_WIDTH = 76;
const NAVBAR_HEIGHT = 64;

const SalesLayout = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const handleDrawerToggle = () => {
    setMobileOpen((prev) => !prev);
  };

  const handleToggleCollapse = () => {
    setCollapsed((prev) => !prev);
  };

  const currentSidebarWidth = collapsed ? COLLAPSED_SIDEBAR_WIDTH : EXPANDED_SIDEBAR_WIDTH;

  return (
    <Box className="crm-shell" sx={{ display: "flex", backgroundColor: uiColors.background, minHeight: "100vh" }}>
      <SalesNavbar
        handleDrawerToggle={handleDrawerToggle}
        handleToggleCollapse={handleToggleCollapse}
        collapsed={collapsed}
        sidebarWidth={currentSidebarWidth}
        navbarHeight={NAVBAR_HEIGHT}
      />
      <SalesSidebar
        mobileOpen={mobileOpen}
        handleDrawerToggle={handleDrawerToggle}
        handleToggleCollapse={handleToggleCollapse}
        collapsed={collapsed}
        sidebarWidth={currentSidebarWidth}
      />
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          minWidth: 0,
          width: { md: `calc(100% - ${currentSidebarWidth}px)` },
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          backgroundColor: uiColors.background,
          transition: "width 0.25s cubic-bezier(0.4, 0, 0.2, 1), margin-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)",
        }}
      >
        <Toolbar className="crm-navbar-spacer" sx={{ minHeight: `${NAVBAR_HEIGHT}px !important` }} />
        <SubscriptionBanner />
        <Box
          sx={{
            flexGrow: 1,
          minWidth: 0,
            p: { xs: 2, sm: 3 },
            overflowY: "auto",
          }}
        >
          <WorkspaceRouteBoundary><Outlet /></WorkspaceRouteBoundary>
        </Box>
      </Box>
    </Box>
  );
};

export default SalesLayout;