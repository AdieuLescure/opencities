/** A picture of the city all around one spot, as six sides of a cube. A room with large windows shows it outside, and draws it again when the light changes. */
import * as THREE from "three";

export function aroundOf(renderer: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, wide = 1536) {
  const kept = new THREE.WebGLCubeRenderTarget(wide, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cube = new THREE.CubeCamera(0.3, 60_000, kept);
  cube.position.copy(at); cube.coordinateSystem = renderer.coordinateSystem; cube.updateCoordinateSystem(); cube.updateMatrixWorld(true);
  return {
    picture: kept.texture as THREE.CubeTexture,
    /** Draws one of the six sides. */
    shoot(side: number) {
      // Small copies of the picture are made once, with the last side.
      const was = renderer.getRenderTarget(); kept.texture.generateMipmaps = side === 5;
      renderer.setRenderTarget(kept, side); renderer.render(scene, cube.children[side] as THREE.PerspectiveCamera); renderer.setRenderTarget(was); kept.texture.generateMipmaps = true;
    },
    dispose() { kept.dispose(); },
  };
}
