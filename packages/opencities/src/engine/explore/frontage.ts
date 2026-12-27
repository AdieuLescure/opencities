type Wall = { x: number; z: number; dx: number; dz: number };
export type WallSign = { x: number; z: number; wide: number };

/** Leave the full bay clear for a mapped sign, including one that straddles the seam. */
export function signedBay(wall: Wall, from: number, to: number, signs: readonly WallSign[]) {
  for (const sign of signs) {
    const x = sign.x - wall.x, z = sign.z - wall.z;
    if (Math.abs(x * wall.dz - z * wall.dx) > 0.5) continue;
    const along = x * wall.dx + z * wall.dz, half = sign.wide / 2 + 0.25;
    if (along + half >= from && along - half <= to) return true;
  }
  return false;
}
