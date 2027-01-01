import * as THREE from "three";

// Local sand-mesh height of the water line. Matches sculpt SCULPT_MIN plus a shallow puddle.
export const WATER_Y = -0.07 + 0.016;

const SAND_W = 2.4;
const SAND_D = 1.8;
const SAND_COLS = 145;
const SAND_ROWS = 109;

export function createSandWater(sand) {
  const heights = new Float32Array(SAND_COLS * SAND_ROWS);
  const heightMap = new THREE.DataTexture(heights, SAND_COLS, SAND_ROWS, THREE.RedFormat, THREE.FloatType);
  heightMap.magFilter = THREE.NearestFilter;
  heightMap.minFilter = THREE.NearestFilter;
  heightMap.wrapS = THREE.ClampToEdgeWrapping;
  heightMap.wrapT = THREE.ClampToEdgeWrapping;
  heightMap.flipY = false;
  heightMap.colorSpace = THREE.NoColorSpace;
  heightMap.needsUpdate = true;

  const geometry = new THREE.PlaneGeometry(SAND_W, SAND_D, 1, 1);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.MeshStandardMaterial({
    color: "#4eb4cc",
    roughness: 0.12,
    metalness: 0.08,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  material.onBeforeCompile = function (shader) {
    shader.uniforms.uSandHeight = { value: heightMap };
    shader.uniforms.uWaterY = { value: WATER_Y };
    shader.uniforms.uSandSize = { value: new THREE.Vector2(SAND_W, SAND_D) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vWaterXZ;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWaterXZ = transformed.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `
        #include <common>
        varying vec2 vWaterXZ;
        uniform sampler2D uSandHeight;
        uniform float uWaterY;
        uniform vec2 uSandSize;
      `)
      .replace("#include <alphamap_fragment>", `
        #include <alphamap_fragment>
        vec2 sandUV = vec2(
          (vWaterXZ.x + uSandSize.x * 0.5) / uSandSize.x,
          (vWaterXZ.y + uSandSize.y * 0.5) / uSandSize.y
        );
        vec2 texSize = vec2(145.0, 109.0);
        vec2 grid = clamp(sandUV, 0.0, 1.0) * vec2(144.0, 108.0);
        vec2 i0 = min(floor(grid), texSize - 2.0);
        vec2 f = grid - i0;
        vec2 uv00 = (i0 + 0.5) / texSize;
        vec2 uv10 = (i0 + vec2(1.5, 0.5)) / texSize;
        vec2 uv01 = (i0 + vec2(0.5, 1.5)) / texSize;
        vec2 uv11 = (i0 + 1.5) / texSize;
        float h00 = texture2D(uSandHeight, uv00).r;
        float h10 = texture2D(uSandHeight, uv10).r;
        float h01 = texture2D(uSandHeight, uv01).r;
        float h11 = texture2D(uSandHeight, uv11).r;
        float sandH = mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
        float depth = uWaterY - sandH;
        float shore = smoothstep(0.0, 0.014, depth);
        diffuseColor.a *= shore;
        if (shore < 0.01) discard;
      `);
  };
  material.customProgramCacheKey = function () { return "sand-water-shore-v2"; };

  const water = new THREE.Mesh(geometry, material);
  water.position.y = sand.position.y + WATER_Y;
  water.renderOrder = 2;
  water.receiveShadow = true;
  water.raycast = function () {};

  function update() {
    const sandPos = sand.geometry.attributes.position;
    for (let i = 0; i < heights.length; i++) heights[i] = sandPos.getY(i);
    heightMap.needsUpdate = true;
  }

  update();
  sand.userData.refreshWater = update;

  return {
    mesh: water,
    update: update,
    dispose: function () {
      geometry.dispose();
      material.dispose();
      heightMap.dispose();
    }
  };
}
