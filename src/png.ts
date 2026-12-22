import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

export function renderPng(svg: string): Buffer {
  const font = (file: string) => fileURLToPath(new URL(`../assets/fonts/${file}`, import.meta.url));
  return new Resvg(svg, {
    font: {
      fontFiles: [font("SpaceGrotesk_500Medium.ttf"), font("SpaceGrotesk_700Bold.ttf")],
      loadSystemFonts: false,
      defaultFontFamily: "Space Grotesk",
    },
  }).render().asPng();
}
