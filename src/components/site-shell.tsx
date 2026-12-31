"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AmbientProvider } from "@/components/ambient-light";
import { AppSidebar } from "@/components/app-sidebar";
import { LandingHeader } from "@/features/landing/components/landing-header";
import { SiteHeader } from "@/components/site-header";
import { SidebarProvider } from "@/components/ui/sidebar";

export function SiteShell({
  canManageCollections,
  defaultSidebarOpen,
  children,
}: {
  canManageCollections: boolean;
  defaultSidebarOpen: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();

  return (
    <AmbientProvider>
      {pathname === "/" ? (
        <>
          <LandingHeader />
          {children}
        </>
      ) : (
        <SidebarProvider defaultOpen={defaultSidebarOpen}>
          <AppSidebar canManageCollections={canManageCollections} />
          {/* `min-w-0`: scrolling rows must not widen the column past the screen. */}
          <div className="relative flex w-full min-w-0 flex-1 flex-col">
            <SiteHeader />
            {children}
          </div>
        </SidebarProvider>
      )}
    </AmbientProvider>
  );
}
