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
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer();
  } catch {
    status.value = "WebGL 2 nicht verfügbar. Bitte Schnelllicht verwenden.";
    panel.onclose = () => panel.remove();
    return;
  }
  const canvas = renderer.domElement;
  panel.append(canvas);
  const limit = matchMedia("(pointer: coarse)").matches ? 640 : 960;
  const width = Math.min(limit, Math.round(limit * view.aspect)), height = Math.round(width / view.aspect);
  renderer.setSize(width, height, false);
  if (!renderer.extensions.has("EXT_color_buffer_float") && !renderer.extensions.has("EXT_color_buffer_half_float")) {
    status.value = "Dieses Gerät unterstützt die Lichtstudie nicht.";
    panel.onclose = () => { renderer.dispose(); panel.remove(); };
    return;
  }
  const parts: T.BufferGeometry[] = [];
  const lamps: T.Vector3[] = [];
  let opaque = 0, glazing = 0;
  let floor: T.Texture | undefined;
  source.updateMatrixWorld(true);
  source.traverseVisible(obj => {
    if (!(obj instanceof T.Mesh)) return;
    const mat = obj.material;
    if (obj.userData.windowIndex !== undefined) {
      if (!mat.transparent) opaque++;
      else if (!mat.map) glazing++;
    }
    if (mat.transparent && !mat.map && !obj.userData.frosted) return;
    const emitting = mat.emissive?.r > 0;
    if (emitting) lamps.push(obj.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,-6,0)));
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
      data[4*i+3] = obj.userData.frosted ? -3 : emitting ? -2 : obj.userData.zip ? -1 : isFloor && mat.map === floor ? 1 : 0;
    }
    for (const key of Object.keys(g.attributes)) if (key !== "position") g.deleteAttribute(key);
    g.setAttribute("albedo", new T.BufferAttribute(data, 4));
    parts.push(g);
  });
  if (!lamps.length && opaque && opaque >= glazing) {
    const hint = document.createElement("small");
    hint.textContent = "Kein Deckenlicht aktiv. Bei geschlossenen Rollläden kann es vollständig dunkel sein.";
    panel.append(hint);
  }
  const geometry = mergeGeometries(parts);
  const bvh = new MeshBVHUniformStruct();
  bvh.updateFrom(new MeshBVH(geometry, { strategy: SAH, maxLeafSize: 5 }));
  const colors = new FloatVertexAttributeTexture();
  colors.updateFrom(geometry.getAttribute("albedo") as T.BufferAttribute);
  const vertexShader = "void main(){ gl_Position = vec4(position.xy,0.,1.); }";
  const size = new T.Vector2(width, height);
  const targets = (count: number) => [0,1].map(() => new T.WebGLRenderTarget(width, height, {
    count,
    type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter,
  }));
  // Keep the solar beam, diffuse irradiance and surface colour separate.
  const buffers = targets(3), filtered = targets(1);
  const lampData = new Float32Array(Math.max(1, lamps.length)*4);
  const lampMap = new T.DataTexture(lampData,
    Math.max(1, lamps.length), 1, T.RGBAFormat, T.FloatType);
  lamps.forEach((v, i) => v.toArray(lampData, i*4));
  lampMap.needsUpdate = true;
  const uniforms = {
    lampMap: {value: lampMap}, lampCount: {value: lamps.length},
    directPrev: { value: buffers[0].textures[1] }, paintPrev: { value: buffers[0].textures[2] },
    tree: { value: bvh }, colors: { value: colors }, wood: { value: floor },
    rayMatrix: { value: view.matrixWorld.clone().multiply(view.projectionMatrixInverse) },
    eye: { value: view.position.clone() }, size: { value: size },
    toSun: { value: sun.position.clone().sub(sun.target.position).normalize() },
    power: { value: sun.color.clone().multiplyScalar(sun.intensity * 1.15) },
    sky: { value: T.MathUtils.smoothstep(sun.position.y - sun.target.position.y, -450, 1400) },
    previous: { value: buffers[0].texture }, sampleNo: { value: 0 },
  };
  const path = new T.ShaderMaterial({ vertexShader, uniforms, glslVersion: T.GLSL3, fragmentShader: `
    layout(location=0) out vec4 indirect;
    layout(location=1) out vec4 beam;
    layout(location=2) out vec4 surface;
    uniform sampler2D directPrev, paintPrev;
    precision highp usampler2D;
    ${shaderStructs}
    ${shaderIntersectFunction}
    uniform BVH tree;
    uniform mat4 rayMatrix;
    uniform vec3 eye, toSun, power;
    uniform float sky;
    uniform vec2 size;
    uniform sampler2D previous, colors, wood;
    uniform int sampleNo, lampCount;
    uniform sampler2D lampMap;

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
    // A screen transmits a fraction of daylight in both shadow and camera rays.
    float visibility(vec3 p, vec3 d, float limit) {
      uvec4 ids; vec3 n, b; float side, t;
      if (!bvhIntersectFirstHit(tree,p,d,ids,n,b,side,t) || t >= limit) return 1.;
      if (texelFetch1D(colors,ids.x).a != -1.) return 0.;
      float stepDist = t+.05;
      if (bvhIntersectFirstHit(tree,p+d*stepDist,d,ids,n,b,side,t) && t+stepDist < limit) return 0.;
      return .32;
    }
    void main() {
      state = uint(gl_FragCoord.x) + uint(gl_FragCoord.y)*uint(size.x) + uint(sampleNo)*1037819u;
      vec2 uv = gl_FragCoord.xy / size;
      vec4 farPt = rayMatrix * vec4(2.*uv-1. + (vec2(rand01(),rand01())-.5)*2./size, 1., 1.);
      vec3 pos = eye, dir = normalize(farPt.xyz/farPt.w-eye);
      vec3 rgb = vec3(0.), weight = vec3(1.);
      uvec4 ids; vec3 normal, bary; float side, dist;
      float guide = -2., depth = 0., outside = 1.;
      vec3 albedo = vec3(1.), direct = vec3(0.);
      // Cosine-weighted diffuse paths. The solar disk gets a separate
      // visibility ray at each hit so the narrow beam converges quickly.
      for(int bounce=0; bounce<5; ++bounce) {
        if (!bvhIntersectFirstHit(tree, pos, dir, ids, normal, bary, side, dist)) {
          vec3 daylight = mix(vec3(1.05,1.24,1.55),vec3(.4,.68,1.12),max(0.,dir.y));
          if (bounce == 0) direct = sky * vec3(1.7,3.2,5.1);
          else rgb += weight * sky * daylight;
          break;
        }
        vec4 paint = texelFetch1D(colors, ids.x);
        if (paint.a == -3.) {
          // Diffuse transmission through a thin privacy pane.
          pos += dir*(dist+.05);
          dir = normalize(sphere()-normal);
          weight *= .8;
          continue;
        }
        if (paint.a == -1.) {
          pos += dir*(dist+.05);
          weight *= .32;
          continue;
        }
        pos += dir*dist + normal*.025;
        if (paint.a == -2.) {
          if (bounce == 0) direct = vec3(3.,2.55,1.9);
          break;
        }
        vec3 tint = paint.a > .5 ? textureLod(wood,vec2(pos.x,-pos.z)/288.,1.).rgb : paint.rgb;
        if (bounce == 0) {
          albedo = tint;
          guide = dot(normal,vec3(.21,.57,.83));
          depth = dist;
          outside = float(pos.x < 0. || pos.z < 0. || pos.x > 1608. || pos.z > 832.);
        } else weight *= tint;
        vec3 light = normalize(toSun + sphere()*.00465);
        float cosine = dot(normal,light);
        vec3 scatter = normalize(normal + sphere());
        if (cosine > 0.) {
          float trans = visibility(pos,light,1.e6);
          if (bounce == 0) direct = albedo*power*cosine*trans;
          else rgb += weight*power*cosine*trans;
        }
        // Importance sample one ceiling source at this hit. Only the chosen
        // source needs a shadow ray, even when the plan has many lights.
        if (lampCount > 0 && bounce < 3) {
          float sum = 0.;
          vec3 chosen = vec3(0.);
          for (int i=0; i<lampCount; ++i) {
            vec3 delta = texelFetch(lampMap,ivec2(i,0),0).xyz-pos;
            float d2 = max(dot(delta,delta),1.);
            float flux = max(0.,dot(normal,delta))*max(0.,delta.y)/(d2*(d2+1600.));
            sum += flux;
            if (rand01()*sum < flux) chosen = delta;
          }
          if (sum > 0.) {
            chosen += sphere()*4.;
            rgb += weight*vec3(1.,.79,.52)*12000.*sum*visibility(pos,normalize(chosen),length(chosen));
          }
        }
        dir = scatter;
      }
      ivec2 p = ivec2(gl_FragCoord.xy);
      float a = 1./float(sampleNo+1);
      indirect = vec4(mix(texelFetch(previous,p,0).rgb,rgb,a),guide);
      beam = vec4(mix(texelFetch(directPrev,p,0).rgb,direct,a),depth);
      surface = mix(texelFetch(paintPrev,p,0),vec4(albedo,outside),a);
    }` });
  const image = { value: buffers[0].texture };
  const beam = { value: buffers[0].textures[1] };
  const surface = { value: buffers[0].textures[2] };
  const stride = { value: 1 };
  // À trous wavelet filter. Reject samples across depth and normal edges.
  const denoise = new T.ShaderMaterial({ vertexShader, uniforms: { image, beam, stride },
    fragmentShader: `
      uniform sampler2D image, beam;
      uniform int stride;
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy);
        vec4 center = texelFetch(image,p,0);
        float depth = texelFetch(beam,p,0).a;
        vec3 sum = vec3(0.); float total = 0.;
        for(int i=-2; i<=2; i++) for(int j=-2; j<=2; j++) {
          ivec2 u = clamp(p+stride*ivec2(i,j),ivec2(0),textureSize(image,0)-1);
          vec4 q = texelFetch(image,u,0);
          vec4 delta = q-center;
          float dz = (texelFetch(beam,u,0).a-depth)/(1.+depth*.009*float(stride));
          float edge = dot(delta.rgb,delta.rgb)/(.02+.14*dot(center.rgb,center.rgb));
          float w = exp(-float(i*i+j*j)*.45-180.*delta.a*delta.a-.35*dz*dz-edge*float(stride)*.3);
          sum += w*q.rgb; total += w;
        }
        gl_FragColor = vec4(sum/total,center.a);
      }` });
  const display = new T.ShaderMaterial({ vertexShader, uniforms: { image, beam, surface },
    fragmentShader: `
      uniform sampler2D image, beam, surface;
      void main(){
        ivec2 p = ivec2(gl_FragCoord.xy);
        vec4 paint = texelFetch(surface,p,0);
        vec3 ambient = texelFetch(image,p,0).rgb;
        vec3 direct = texelFetch(beam,p,0).rgb;
        // Adapt the bright exterior separately without flattening sun patches.
        vec3 balanced = ambient * mix(vec3(.95,.97,1.30),vec3(1.),paint.a);
        balanced = mix(balanced,vec3(dot(balanced,vec3(.25,.55,.2))),.56);
        vec3 c = (balanced*paint.rgb + direct) * mix(2.7,.76,paint.a);
        c = pow(max(c,vec3(0.)),vec3(1.09));
        gl_FragColor = vec4(c/(c+1.),1.);
        #include <colorspace_fragment>
      }` });
  const quad = new FullScreenQuad(path);
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const checkpoints: Record<number, number> = {};
  let frame = 0;
  panel.onclose = () => {
    cancelAnimationFrame(frame);
    for (const item of [lampMap, bvh, colors, geometry, ...buffers, ...filtered, path, denoise, display, quad, renderer]) item.dispose();
    panel.remove();
  };
  function step() {
    const n = uniforms.sampleNo.value + 1;
    const out = buffers[n%2];
    renderer.setRenderTarget(out);
    quad.material = path;
    quad.render(renderer);
    uniforms.previous.value = out.texture;
    uniforms.directPrev.value = out.textures[1];
    uniforms.paintPrev.value = out.textures[2];
    uniforms.sampleNo.value = n;
    if (n === 1 || n % 4 === 0) {
      image.value = out.texture;
      beam.value = out.textures[1];
      surface.value = out.textures[2];
      quad.material = denoise;
      for (let i = 0; i < 4; i++) {
        stride.value = 1 << i;
        renderer.setRenderTarget(filtered[i%2]);
        quad.render(renderer);
        image.value = filtered[i%2].texture;
      }
      renderer.setRenderTarget(null);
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
  canvas.addEventListener("webglcontextlost", () => {
    cancelAnimationFrame(frame);
    status.value = "Grafikspeicher nicht verfügbar. Bitte Schnelllicht verwenden.";
  });
  step();
}
