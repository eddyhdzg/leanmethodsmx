import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LeadForm } from "./lead-form";

// The prerendered HTML is what ships, so the server render is what counts.

// The value of the one <option> marked selected, whatever the attribute order.
const SUBMIT_DISABLED =
  /<button[^>]* type="submit"[^>]* disabled=""|<button[^>]* disabled=""[^>]* type="submit"/u;
const SELECTED = /<option(?=[^>]* selected="")[^>]* value="(?<value>[^"]*)"/u;

describe("LeadForm", () => {
  it("preselects the program of the page it is on", () => {
    const html = renderToString(<LeadForm program="black-belt" />);
    expect(SELECTED.exec(html)?.groups?.value).toBe("black-belt");
  });

  it("asks for a program when the page has none", () => {
    const html = renderToString(<LeadForm />);
    expect(SELECTED.exec(html)?.groups?.value).toBe("");
  });

  it("labels every field and links the privacy notice", () => {
    const html = renderToString(<LeadForm />);
    for (const label of [
      "Nombre",
      "Correo electrónico",
      "Teléfono",
      "Empresa",
      "Puesto",
      "Ciudad",
      "Programa de interés",
      "Mensaje",
    ]) {
      expect(html).toMatch(
        new RegExp(`<label[^>]* for="[^"]+"[^>]*>${label}`, "u")
      );
    }
    expect(html).toContain('href="/aviso-de-privacidad"');
    expect(html).toContain('name="website"');
  });

  it("keeps the send button off until React runs", () => {
    // A native post before hydration would show the endpoint's JSON.
    expect(renderToString(<LeadForm />)).toMatch(SUBMIT_DISABLED);
  });
});
