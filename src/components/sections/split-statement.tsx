import type { ReactNode } from "react";
import { Container } from "@/components/layout/container";

/**
 * Two columns, as both about pages open ("NUESTRAS RAÍCES"): the h2 in
 * light caps over a blue statement on the left, an icon above them if
 * given, the body in gray on the right. Stacked on a phone.
 */
export function SplitStatement({
  children,
  icon,
  id,
  statement,
  title,
}: Readonly<{
  children: ReactNode;
  /** Decorative, above the title: a method's icon on Planeación. */
  icon?: ReactNode;
  /** The section's anchor: its Markdown heading's id. */
  id?: string;
  /** 24 px and up: the statement's blue is AA only as large text. */
  statement?: ReactNode;
  title: ReactNode;
}>) {
  return (
    <section className="py-16 md:py-24" id={id}>
      <Container className="grid gap-x-16 gap-y-8 md:grid-cols-[2fr_3fr]">
        <div className="flex flex-col gap-6">
          {icon}
          {/* No hyphens in a column: "PROBLEMA" fits whole. */}
          <h2 className="font-title-caps text-primary text-balance hyphens-manual">
            {title}
          </h2>
          {statement ? (
            <p className="font-statement text-statement">{statement}</p>
          ) : null}
        </div>
        <div className="text-muted-foreground">{children}</div>
      </Container>
    </section>
  );
}
