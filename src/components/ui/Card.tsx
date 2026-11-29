import type { ReactElement, ReactNode } from "react";
import { UI_CARD } from "./styles.ts";

/** Props for single-elevation Card container. */
export interface CardProps {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
  ariaLabelledBy?: string;
}

/** Single-elevation structural container with subtle hairline border. */
export function Card({
  children,
  className = "",
  as = "div",
  ariaLabelledBy,
}: CardProps): ReactElement {
  const Tag = as;
  return (
    <Tag className={`${UI_CARD} ${className}`.trim()} aria-labelledby={ariaLabelledBy}>
      {children}
    </Tag>
  );
}
