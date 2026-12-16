import * as T from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { SAH, MeshBVH, MeshBVHUniformStruct, FloatVertexAttributeTexture, shaderStructs, shaderIntersectFunction } from "three-mesh-bvh";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Experimental still renderer. Copy visible geometry only, without modifying
// the interactive scene, its synthetic daylight field or saved project.
export function preview(source: T.Scene, view: T.PerspectiveCamera, sun: T.DirectionalLight, start: number) {
  const panel = document.createElement("dialog");
  panel.className = "lightStudy";
  panel.innerHTML = '<header><strong>Lichtstudie</strong><output>Szene wird vorbereitet …</output><button>Schließen</button></header>';
  document.body.append(panel);
  panel.querySelector("button")!.onclick = () => panel.close();
  panel.showModal();
  const status = panel.querySelector("output")!;
  const renderer = new T.WebGLRenderer({ preserveDrawingBuffer: true });
  const canvas = renderer.domElement;
  panel.append(canvas);
  const width = Math.min(960, Math.round(960 * view.aspect)), height = Math.round(width / view.aspect);
  renderer.setSize(width, height, false);
  if (!renderer.extensions.has("EXT_color_buffer_float")) {
    status.value = "Dieses Gerät unterstützt die Lichtstudie nicht.";
    panel.onclose = () => { renderer.dispose(); panel.remove(); };
    return;
  }
  const parts: T.BufferGeometry[] = [];
  let floor: T.Texture | undefined;
  source.updateMatrixWorld(true);
  source.traverseVisible(obj => {
    if (!(obj instanceof T.Mesh)) return;
    const mat = obj.material;
    if (mat.transparent && !mat.map) return;
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    const color = g.attributes.color;
    const count = g.attributes.position.count;
    const data = new Float32Array(count * 4);
    const isFloor = mat.map && Math.abs(obj.position.y - .6) < .01;
    if (isFloor && !floor) floor = mat.map;
    for (let i = 0; i < count; i++) {
      data[4*i] = color ? color.getX(i) : mat.color.r;
      data[4*i+1] = color ? color.getY(i) : mat.color.g;
      data[4*i+2] = color ? color.getZ(i) : mat.color.b;
      data[4*i+3] = isFloor && mat.map === floor ? 1 : 0;
    }
    for (const key of Object.keys(g.attributes)) if (key !== "position") g.deleteAttribute(key);
    g.setAttribute("albedo", new T.BufferAttribute(data, 4));
    parts.push(g);
  });
  const geometry = mergeGeometries(parts);
  const bvh = new MeshBVHUniformStruct();
  bvh.updateFrom(new MeshBVH(geometry, { strategy: SAH, maxLeafSize: 5 }));
  const colors = new FloatVertexAttributeTexture();
  colors.updateFrom(geometry.getAttribute("albedo") as T.BufferAttribute);
  const vertexShader = "void main(){ gl_Position = vec4(position.xy,0.,1.); }";
  const size = new T.Vector2(width, height);
  const buffers = [0,1].map(() => new T.WebGLRenderTarget(width, height, {
    type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter,
  }));
  const uniforms = {
    tree: { value: bvh }, colors: { value: colors }, wood: { value: floor },
    rayMatrix: { value: view.matrixWorld.clone().multiply(view.projectionMatrixInverse) },
    eye: { value: view.position.clone() }, size: { value: size },
    toSun: { value: sun.position.clone().sub(sun.target.position).normalize() },
    power: { value: sun.color.clone().multiplyScalar(sun.intensity * 1.15) },
    sky: { value: T.MathUtils.smoothstep(sun.position.y - sun.target.position.y, -450, 1400) },
    previous: { value: buffers[0].texture }, sampleNo: { value: 0 },
  };
  const path = new T.ShaderMaterial({ vertexShader, uniforms, fragmentShader: `
    precision highp usampler2D;
    ${shaderStructs}
    ${shaderIntersectFunction}
    uniform BVH tree;
    uniform mat4 rayMatrix;
    uniform vec3 eye, toSun, power;
    uniform float sky;
    uniform vec2 size;
    uniform sampler2D previous, colors, wood;
    uniform int sampleNo;

    uint state;
    float rand01() {
      state = state * 747796405u + 2891336453u;
      uint word = ((state >> ((state >> 28u) + 4u)) ^ state) * 277803737u;
      return float((word >> 22u) ^ word) / 4294967296.;
    }
    vec3 sphere() {
      float z = rand01()*2.-1., a = rand01()*6.2831853;
      return vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z);
    }
    void main() {
      state = uint(gl_FragCoord.x) + uint(gl_FragCoord.y)*uint(size.x) + uint(sampleNo)*1037819u;
      vec2 uv = gl_FragCoord.xy / size;
      vec4 farPt = rayMatrix * vec4(2.*uv-1. + (vec2(rand01(),rand01())-.5)*2./size, 1., 1.);
      vec3 pos = eye, dir = normalize(farPt.xyz/farPt.w-eye);
      vec3 rgb = vec3(0.), weight = vec3(1.);
      uvec4 ids; vec3 normal, bary; float side, dist;
      float guide = -1.;
      // Cosine-weighted diffuse paths. The solar disk gets a separate
      // visibility ray at each hit so the narrow beam converges quickly.
      for(int bounce=0; bounce<5; ++bounce) {
        if (!bvhIntersectFirstHit(tree, pos, dir, ids, normal, bary, side, dist)) {
          rgb += weight * sky * mix(vec3(1.25,1.42,1.6),vec3(.45,.72,1.12),max(0.,dir.y));
          break;
        }
        pos += dir*dist + normal*.025;
        vec4 paint = texelFetch1D(colors, ids.x);
        weight *= paint.a > .5 ? textureLod(wood,vec2(pos.x,-pos.z)/288.,1.).rgb : paint.rgb;
        if (bounce == 0) guide = dot(normal,vec3(.21,.57,.83)) + 2. * dot(weight,vec3(.3,.55,.15));
        vec3 light = normalize(toSun + sphere()*.00465);
        float cosine = dot(normal,light);
        vec3 scatter = normalize(normal + sphere());
        if (cosine > 0. && !bvhIntersectFirstHit(tree,pos,light,ids,normal,bary,side,dist))
          rgb += weight*power*cosine;
        dir = scatter;
      }
      vec3 old = texelFetch(previous,ivec2(gl_FragCoord.xy),0).rgb;
      gl_FragColor = vec4(mix(old,rgb,1./float(sampleNo+1)),guide);
    }` });
  const display = new T.ShaderMaterial({ vertexShader, uniforms: { image: { value: buffers[0].texture } },
    fragmentShader: `
      uniform sampler2D image;
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy);
        // Filter within surfaces, preserving material edges and sun patches.
        vec4 center = texelFetch(image,p,0);
        vec3 sum = vec3(0.); float total = 0.;
        for(int i=-3; i<=3; i++) for(int j=-3; j<=3; j++) {
          vec4 q = texelFetch(image,clamp(p+ivec2(i,j),ivec2(0),textureSize(image,0)-1),0);
          vec4 delta = q-center;
          float w = exp(-float(i*i+j*j)*.105-80.*delta.a*delta.a-dot(delta.rgb,delta.rgb)/(.09+.45*dot(center.rgb,center.rgb)));
          sum += w*q.rgb; total += w;
        }
        vec3 c = pow(sum/total * vec3(1.,.98,1.08),vec3(1.13));
        gl_FragColor = vec4(c/(c+.45),1.);
        #include <colorspace_fragment>
      }` });
  const quad = new FullScreenQuad(path);
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const checkpoints: Record<number, number> = {};
  let frame = 0;
  panel.onclose = () => {
    cancelAnimationFrame(frame);
    for (const item of [bvh, colors, geometry, ...buffers, path, display, quad, renderer]) item.dispose();
    panel.remove();
  };
  function step() {
    const n = uniforms.sampleNo.value + 1;
    const out = buffers[n%2];
    renderer.setRenderTarget(out);
    quad.material = path;
    quad.render(renderer);
    uniforms.previous.value = out.texture;
    uniforms.sampleNo.value = n;
    if (n === 1 || n % 4 === 0) {
      renderer.setRenderTarget(null);
      display.uniforms.image.value = out.texture;
      quad.material = display;
      quad.render(renderer);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      const elapsed = (performance.now() - start) / 1000;
      checkpoints[n] = +elapsed.toFixed(3);
      status.dataset.times = JSON.stringify(checkpoints);
      status.value = width + " × " + height + "  ·  " + n + " / 128 Samples  ·  " + elapsed.toFixed(1) + " s";
    }
    if (n < 128) frame = requestAnimationFrame(step);
  }
  step();
}
