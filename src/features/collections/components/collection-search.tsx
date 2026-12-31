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
    <div style={style} className={cn("relative", className)}>
      <Search className="absolute top-1/2 left-4 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-12 pl-12 md:text-base"
        aria-label="Search collections"
      />
    </div>
  );
}
