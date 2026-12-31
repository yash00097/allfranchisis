"use client";

import Image from "next/image";
import Link from "next/link";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-x-0! border-t-0! bg-background/90! px-4 glass-popup md:hidden">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger />
        <Separator orientation="vertical" className="h-6 self-center!" />
        <Link
          href="/collections"
          prefetch
          className="flex items-center gap-2 font-semibold"
        >
          <Image
            src="/logo.svg"
            alt=""
            aria-hidden="true"
            width={24}
            height={24}
          />
          <span className="inline-flex">
            <span className="text-primary">All</span>
            <span>Franchisis</span>
          </span>
        </Link>
      </div>
    </header>
  );
}
