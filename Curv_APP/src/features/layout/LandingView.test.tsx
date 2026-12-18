import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import LandingView from "./LandingView";

function renderLanding(canContinueWorkspace = false) {
  return renderToStaticMarkup(
    <LandingView canContinueWorkspace={canContinueWorkspace} openAuth={vi.fn()}
      openDemo={vi.fn()} continueWorkspace={vi.fn()} />,
  );
}

it("presents all nine tools before the demos and closes with the studio", () => {
  const html = renderLanding();
  const sections = ["problemas", "solucion", "demos", "nosotros"];
  const positions = sections.map(id => html.indexOf(`id="curv-${id}"`));
  expect(positions.every((pos, i) => pos > (positions[i - 1] ?? 0))).toBe(true);
  expect(html.slice(positions[1], positions[2]).match(/data-tool=/g)).toHaveLength(9);
  expect(html.slice(0, positions[2])).not.toContain("Explorar demo");
  expect(html.slice(positions[2], positions[3]).match(/Explorar demo/g)).toHaveLength(3);
  expect(html.slice(positions[3])).toContain('href="https://www.curvaarquitectos.com/"');
});

it("offers sign-in or direct access to the current studio", () => {
  expect(renderLanding()).toContain("Iniciar sesión");
  expect(renderLanding(true)).toContain("Continuar con mi estudio");
});
