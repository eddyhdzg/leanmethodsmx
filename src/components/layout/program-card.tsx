import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import type { Modality, Program } from "@/content/schema";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

const MODALITY: Record<Modality, () => string> = {
  online: m.modality_online,
  "in-person": m.modality_in_person,
  hybrid: m.modality_hybrid,
};

/** A program: name, hours, modalities and summary; `action` is its link. */
export function ProgramCard({
  action,
  className,
  program,
}: Readonly<{ action?: ReactNode; className?: string; program: Program }>) {
  return (
    <Card className={cn("h-full", className)}>
      <CardHeader className="gap-3">
        <h3 className="font-display text-primary text-2xl italic">
          {program.name}
        </h3>
        <ul className="flex flex-wrap gap-2">
          <li>
            <Badge variant="secondary">
              {m.program_hours({ hours: program.hours })}
            </Badge>
          </li>
          {program.modalities.map((modality) => (
            <li key={modality}>
              <Badge variant="outline">{MODALITY[modality]()}</Badge>
            </li>
          ))}
        </ul>
      </CardHeader>
      <CardContent className="text-muted-foreground">
        {program.summary}
      </CardContent>
      {action ? <CardFooter>{action}</CardFooter> : null}
    </Card>
  );
}
