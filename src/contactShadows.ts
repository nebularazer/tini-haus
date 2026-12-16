import * as T from "three";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

// The main scene stays at native antialiased resolution. Only the ambient
// occlusion buffer is downsampled, and its result is reused for sun changes.
export function contactShadows(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  walk: boolean,
) {
  if (!renderer.extensions.has("EXT_color_buffer_float") &&
      !renderer.extensions.has("EXT_color_buffer_half_float")) return;

  const pass = new GTAOPass(scene, camera, 1, 1);
  pass.output = GTAOPass.OUTPUT.Off;
  pass.normalMaterial.side = T.DoubleSide;
  // World units are centimetres.
  pass.updateGtaoMaterial({
    radius: walk ? 52 : 70,
    thickness: walk ? 45 : 70,
    distanceExponent: 1.6,
    distanceFallOff: 0.8,
    scale: 1.35,
    samples: 12,
    screenSpaceRadius: false,
  });
  pass.updatePdMaterial({ radius: 4, samples: 16, depthPhi: 12 });
  const blend = new FullScreenQuad(pass.blendMaterial);
  pass.blendMaterial.uniforms.tDiffuse.value = pass.gtaoMap;
  pass.blendMaterial.uniforms.intensity.value = 0.55;

  // Glass transmits light. Keep the frames in the depth pass but exclude
  // transparent panes so they don't occlude the rooms seen through them.
  const panes: T.Mesh[] = [];
  scene.traverse(object => {
    if (object instanceof T.Mesh && object.material.transparent) panes.push(object);
  });
  const view = new T.Matrix4();
  const budget = matchMedia("(pointer: coarse)").matches ? 380000 : 850000;
  let invalid = true;
  return {
    invalidate() { invalid = true; },
    resize(w: number, h: number) {
      const factor = Math.min(1, Math.sqrt(budget / (w * h)));
      pass.setSize(Math.max(1, Math.round(w * factor)), Math.max(1, Math.round(h * factor)));
      invalid = true;
    },
    draw() {
      if (invalid || !view.equals(camera.matrixWorld)) {
        const visible = panes.filter(m => m.visible);
        for (const pane of visible) pane.visible = false;
        try {
          // Off produces the denoised texture without copying a color buffer.
          pass.render(renderer, pass.pdRenderTarget, pass.gtaoRenderTarget, 0, false);
        } finally {
          for (const pane of visible) pane.visible = true;
          renderer.setRenderTarget(null);
        }
        view.copy(camera.matrixWorld);
        invalid = false;
      }
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      blend.render(renderer);
      renderer.autoClear = clear;
    },
    dispose() {
      blend.dispose();
      pass.gtaoMaterial.dispose();
      pass.blendMaterial.dispose();
      pass.dispose();
    },
  };
}
