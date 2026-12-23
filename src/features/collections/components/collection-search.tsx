"use client";

import { Search } from "lucide-react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";

export function CollectionSearch({
  value,
  onChange,
  placeholder = "Search collections",
  className = "max-w-md",
  inputClassName,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={cn("pl-9", inputClassName)}
        aria-label="Search collections"
      />
    </div>
  );
}
