import { m } from "@/paraglide/messages.js";

/**
 * Clients, from the current Mexico site's media library and the 2022 repo,
 * one entry per company. Files in public/clientes: 96 px tall WebP, shown
 * at 40 px.
 */
const CLIENTS = [
  { name: "ArcelorMittal", file: "arcelormittal", width: 230 },
  { name: "CFE", file: "cfe", width: 263 },
  { name: "Continental", file: "continental", width: 528 },
  { name: "Emerson", file: "emerson", width: 170 },
  { name: "Fresnillo", file: "fresnillo", width: 300 },
  { name: "Grupo GONHER", file: "gonher", width: 196 },
  { name: "Kyocera AVX", file: "kyocera-avx", width: 216 },
  { name: "LEGO", file: "lego", width: 180 },
  { name: "Lenovo", file: "lenovo", width: 153 },
  { name: "LG", file: "lg", width: 158 },
  { name: "Linde", file: "linde", width: 338 },
  { name: "Siemens", file: "siemens", width: 515 },
  { name: "Tyson", file: "tyson", width: 167 },
];

const HEIGHT = 96;

export function ClientLogos() {
  return (
    <section aria-labelledby="clientes" className="mt-16">
      <h2 className="font-ui scroll-mt-24 text-2xl font-semibold" id="clientes">
        {m.clients_title()}
      </h2>
      <ul className="mt-6 flex flex-wrap items-center gap-4">
        {CLIENTS.map((client) => (
          <li className="bg-card rounded-lg border px-4 py-3" key={client.file}>
            <img
              alt={client.name}
              className="h-10 w-auto object-contain"
              decoding="async"
              height={HEIGHT}
              loading="lazy"
              src={`/clientes/${client.file}.webp`}
              width={client.width}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
