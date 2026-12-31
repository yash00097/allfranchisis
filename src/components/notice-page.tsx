import type { ReactNode } from "react";

/** A page with one message and one way forward. */
export function NoticePage({
  kicker,
  icon,
  title,
  description,
  children,
}: {
  kicker?: string;
  icon?: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-16">
      <div className="glass-tile flex flex-col items-center gap-6 p-8 text-center">
        {icon}
        <div className="flex flex-col gap-2">
          {kicker ? (
            <p className="text-sm text-muted-foreground">{kicker}</p>
          ) : null}
          <h1 className="font-heading text-2xl font-medium">{title}</h1>
          <p className="text-muted-foreground">{description}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
