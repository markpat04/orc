import { expect, it } from "vitest";
import { hasHardwareRenderer } from "./vision-device";

it("selects WASM CPU instead of emulated GPU inference and preserves actual hardware acceleration", () => {
  for (const value of [
    undefined,
    "",
    "ANGLE (Google, SwiftShader Device)",
    "llvmpipe",
    "Microsoft Basic Render Driver",
  ])
    expect(hasHardwareRenderer(value)).toBe(false);
  for (const value of [
    "ANGLE (NVIDIA GeForce RTX)",
    "Apple M2",
    "ANGLE Intel Iris Xe",
  ])
    expect(hasHardwareRenderer(value)).toBe(true);
});
