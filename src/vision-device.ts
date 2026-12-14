/** A software WebGL driver is not a hardware accelerator for neural inference. */
export function hasHardwareRenderer(renderer?: string): boolean {
  return (
    !!renderer &&
    !/swiftshader|llvmpipe|software|microsoft basic|warp/i.test(renderer)
  );
}
