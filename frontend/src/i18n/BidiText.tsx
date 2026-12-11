import type { ComponentPropsWithoutRef, ReactNode } from "react";

type BidiTextProps = ComponentPropsWithoutRef<"bdi"> & { children: ReactNode };
type TechnicalTextProps = ComponentPropsWithoutRef<"bdi"> & { children: string };

export function BidiText({ children, className = "", ...props }: BidiTextProps) {
  return <bdi {...props} className={`bidi-text ${className}`.trim()} dir="auto">{children}</bdi>;
}

export function TechnicalText({ children, className = "", ...props }: TechnicalTextProps) {
  return <bdi {...props} className={`technical-text ${className}`.trim()} dir="ltr">{children}</bdi>;
}
