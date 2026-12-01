import construccion from "@/assets/icons/construccion-estrategica.png?format=webp&lossless&picture";
import gestion from "@/assets/icons/gestion-diaria.png?format=webp&lossless&picture";
import implementacion from "@/assets/icons/implementacion-y-transformacion.png?format=webp&lossless&picture";
import pensamiento from "@/assets/icons/pensamiento-estrategico.png?format=webp&lossless&picture";
import planificacion from "@/assets/icons/planificacion-estrategica.png?format=webp&lossless&picture";
import { m } from "@/paraglide/messages.js";

/**
 * The business transformation model's five methods, in the MX page's order
 * (leanmethods.com.mx/planeacion-estrategica-2/): each one's MX icon, its
 * name in the MX method row, and the id of its section on
 * /consultoria/planeacion-estrategica, its `##` heading's (a test holds the
 * two together).
 */
export const METHODS = [
  {
    icon: { disc: true, source: pensamiento },
    id: "pensamiento-estrategico",
    label: m.method_strategic_thinking,
  },
  {
    icon: { disc: true, source: construccion },
    id: "construccion-de-estrategia",
    label: m.method_building_strategy,
  },
  {
    icon: { disc: false, source: planificacion },
    id: "planificacion-estrategica",
    label: m.method_planning,
  },
  {
    icon: { disc: true, source: implementacion },
    id: "implementacion-y-transformacion",
    label: m.method_implementation,
  },
  {
    icon: { disc: true, source: gestion },
    id: "gestion-diaria",
    label: m.method_daily_management,
  },
];
