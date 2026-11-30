import arcelormittal from "@/assets/clientes/arcelormittal.png?picture";
import cfe from "@/assets/clientes/cfe.png?picture";
import continental from "@/assets/clientes/continental.png?picture";
import emerson from "@/assets/clientes/emerson.png?picture";
import fresnillo from "@/assets/clientes/fresnillo.png?picture";
import gonher from "@/assets/clientes/gonher.png?picture";
import kyoceraAvx from "@/assets/clientes/kyocera-avx.png?picture";
import lego from "@/assets/clientes/lego.png?picture";
import lenovo from "@/assets/clientes/lenovo.png?picture";
import lg from "@/assets/clientes/lg.png?picture";
import linde from "@/assets/clientes/linde.png?picture";
import siemens from "@/assets/clientes/siemens.png?picture";
import tyson from "@/assets/clientes/tyson.png?picture";
import { LogoStrip } from "@/components/layout/logo-strip";
import { Band } from "@/components/sections/band";
import { m } from "@/paraglide/messages.js";

/**
 * Clients, from the current Mexico site's media library and the 2022 repo,
 * one entry per company: 96 px tall sources, AVIF and WebP at build.
 */
const CLIENTS = [
  { name: "ArcelorMittal", source: arcelormittal },
  { name: "CFE", source: cfe },
  { name: "Continental", source: continental },
  { name: "Emerson", source: emerson },
  { name: "Fresnillo", source: fresnillo },
  { name: "Grupo GONHER", source: gonher },
  { name: "Kyocera AVX", source: kyoceraAvx },
  { name: "LEGO", source: lego },
  { name: "Lenovo", source: lenovo },
  { name: "LG", source: lg },
  { name: "Linde", source: linde },
  { name: "Siemens", source: siemens },
  { name: "Tyson", source: tyson },
];

/** The clients as a band of their own, under a light caps title. */
export function ClientLogoBand() {
  return (
    <Band className="py-16 md:py-24" title={m.clients_title()}>
      <LogoStrip label={m.clients_title()} logos={CLIENTS} />
    </Band>
  );
}
