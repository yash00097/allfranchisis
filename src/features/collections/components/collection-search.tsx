"use client";

import { Search } from "lucide-react";
import type { CSSProperties } from "react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";

export function CollectionSearch({
  value,
  onChange,
  placeholder = "Search collections",
  className = "max-w-md",
  style,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      style={style}
      className={cn("relative glass:h-12 glass:glass-control", className)}
    >
      <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground glass:left-4 glass:z-10" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="pl-9 glass:h-full glass:border-0 glass:bg-transparent glass:py-0 glass:pr-4 glass:pl-12 glass:text-base dark:glass:bg-transparent"
        aria-label="Search collections"
      />
    </div>
  );
}
