import * as THREE from 'three';

/**
 * Shared global lighting uniforms tuned for soft, flattering anime beauty rendering.
 */
export const AnimeLightingState = {
  lightDir: new THREE.Vector3(0.28, 0.68, 0.72).normalize(),
  keyColor: new THREE.Color('#fffaf7'),
  ambientTint: new THREE.Color('#866fa8'),
  ambientStrength: 0.30,
  rimBoost: 0.78,
  exposure: 0.97
};

const trackedMaterials = new Set();

export function syncAnimeLightingUniforms() {
  for (const mat of trackedMaterials) {
    if (!mat.uniforms) continue;
    mat.uniforms.uLightDir.value.copy(AnimeLightingState.lightDir);
    mat.uniforms.uKeyColor.value.copy(AnimeLightingState.keyColor);
    mat.uniforms.uAmbientTint.value.copy(AnimeLightingState.ambientTint);
    mat.uniforms.uAmbientStrength.value = AnimeLightingState.ambientStrength;
    mat.uniforms.uRimBoost.value = AnimeLightingState.rimBoost;
    mat.uniforms.uExposure.value = AnimeLightingState.exposure;
  }
}

const ANIME_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const ANIME_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uShadowColor;
  uniform vec3 uRimColor;
  uniform float uRimStrength;
  uniform float uRimPower;
  uniform vec3 uSpecColor;
  uniform float uSpecStrength;
  uniform float uSpecShininess;
  uniform float uHairAniso;
  uniform float uSheerSilk;
  uniform float uSkinSSS;
  uniform vec3 uSkinUnderColor;
  uniform float uFaceShadowSoft;
  uniform float uDomination;
  uniform vec3 uDominationColor;
  uniform vec3 uStatusTint;
  uniform float uStatusMix;
  uniform vec3 uEmissiveColor;
  uniform float uEmissiveStrength;
  uniform float uOpacity;
  uniform float uUseMap;
  uniform sampler2D uMap;
  uniform float uUseDomMap;
  uniform sampler2D uDomMap;
  uniform float uUseExtraMap;
  uniform sampler2D uExtraMap;
  uniform float uExtraMix;
  uniform float uUseBlinkMap;
  uniform sampler2D uBlinkMap;
  uniform float uBlink;
  uniform float uAlphaTest;

  uniform vec3 uLightDir;
  uniform vec3 uKeyColor;
  uniform vec3 uAmbientTint;
  uniform float uAmbientStrength;
  uniform float uRimBoost;
  uniform float uExposure;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vec3 N = normalize(vNormalWorld);
    if (!gl_FrontFacing) {
      N = -N;
    }
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 L = normalize(uLightDir);

    vec4 texSample = vec4(1.0);
    if (uUseMap > 0.5) {
      texSample = texture2D(uMap, vUv);
      if (uUseDomMap > 0.5 && uDomination > 0.01) {
        vec4 domSample = texture2D(uDomMap, vUv);
        texSample = mix(texSample, domSample, clamp(uDomination, 0.0, 1.0));
      }
      if (uUseExtraMap > 0.5 && uExtraMix > 0.01) {
        vec4 extraSample = texture2D(uExtraMap, vUv);
        texSample = mix(texSample, extraSample, clamp(uExtraMix, 0.0, 1.0));
      }
      if (uUseBlinkMap > 0.5 && uBlink > 0.01) {
        vec4 blinkSample = texture2D(uBlinkMap, vUv);
        texSample = mix(texSample, blinkSample, clamp(uBlink, 0.0, 1.0));
      }
      if (texSample.a < uAlphaTest) discard;
    }

    vec3 baseCol = uColor * texSample.rgb;

    if (uStatusMix > 0.005) {
      baseCol = mix(baseCol, baseCol * uStatusTint, clamp(uStatusMix, 0.0, 1.0));
    }

    // Ultra-refined sheer silk stocking shader (luminous pearl-white & smoky-black silk!)
    float NdotV = clamp(dot(N, V), 0.0, 1.0);
    if (uSheerSilk > 0.01) {
      float grazing = pow(1.0 - NdotV, 1.32);
      float silkDensity = mix(0.50, 1.0, grazing);
      vec3 skinUnder = mix(uSkinUnderColor, uSkinUnderColor * uStatusTint, clamp(uStatusMix, 0.0, 1.0));
      vec3 blendedSilk = mix(skinUnder, baseCol, mix(1.0, silkDensity, uSheerSilk));
      // Soft vertical satin highlight along stretched thigh & calf center
      float satinSheen = pow(NdotV, 4.5) * 0.11 * uSheerSilk;
      baseCol = blendedSilk + vec3(satinSheen);
    }

    // Soft Genshin/HSR 2-tone cel ramp + warm peach subsurface terminator on anime skin!
    float NdotL = dot(N, L);
    float halfLambert = NdotL * 0.5 + 0.5;
    float rampEdge = mix(0.48, 0.31, uFaceShadowSoft);
    float rampWidth = mix(0.09, 0.24, uFaceShadowSoft);
    float cel = smoothstep(rampEdge - rampWidth, rampEdge + rampWidth, halfLambert);

    vec3 shadowCol = baseCol * uShadowColor;
    vec3 litCol = baseCol * uKeyColor;
    vec3 diffuse = mix(shadowCol, litCol, cel);

    // Warm peach-rose Subsurface Scattering band right along the skin light/shadow edge!
    if (uSkinSSS > 0.01) {
      float sssBand = exp(-pow((halfLambert - rampEdge) * 6.5, 2.0));
      diffuse += vec3(1.0, 0.56, 0.50) * sssBand * 0.15 * uSkinSSS * (1.0 - uStatusMix * 0.7);
    }

    float upFill = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
    diffuse += baseCol * mix(uAmbientTint * 0.24, uKeyColor * 0.14, upFill) * uAmbientStrength;

    // Specular / Dual-Band Silky Anime Hair "Angel Ring"
    vec3 H = normalize(L + V);
    float spec = 0.0;
    if (uSpecStrength > 0.001) {
      if (uHairAniso > 0.5) {
        vec3 hairTangent = normalize(cross(N, vec3(0.0, 1.0, 0.001)));
        vec3 hairBitangent = normalize(cross(N, hairTangent));
        float TdotH = dot(hairBitangent, H);
        float sinTH = sqrt(max(0.0, 1.0 - TdotH * TdotH));
        float primaryRing = smoothstep(0.45, 0.78, pow(sinTH, uSpecShininess));
        float softRing = pow(sinTH, uSpecShininess * 0.28) * 0.35;
        float bandMask = smoothstep(0.12, 0.52, halfLambert);
        spec = (primaryRing + softRing) * uSpecStrength * bandMask;
      } else {
        float NdotH = max(dot(N, H), 0.0);
        spec = pow(NdotH, uSpecShininess) * uSpecStrength * (0.32 + 0.68 * cel);
      }
    }

    // Delicate anime Fresnel rim light + Control State Rim Aura
    float fresnel = pow(1.0 - NdotV, uRimPower);
    float rimMask = smoothstep(0.30, 0.92, fresnel);
    vec3 rimCol = uRimColor * uRimStrength * uRimBoost * rimMask * (0.35 + 0.65 * halfLambert);

    float domFresnel = pow(1.0 - NdotV, 3.0);
    vec3 domRim = uDominationColor * domFresnel * uDomination * 0.38;

    vec3 emissive = uEmissiveColor * uEmissiveStrength;

    vec3 finalColor = (diffuse + uSpecColor * spec + rimCol + domRim + emissive) * uExposure;
    finalColor = finalColor / (1.0 + max(vec3(0.0), finalColor - vec3(0.90)) * 0.42);

    gl_FragColor = vec4(finalColor, uOpacity * texSample.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createAnimeMaterial(options = {}) {
  const {
    color = '#ffffff',
    shadowColor = '#c2b0d2',
    rimColor = '#ffe4f6',
    rimStrength = 0.22,
    rimPower = 3.5,
    specColor = '#ffffff',
    specStrength = 0.12,
    specShininess = 28.0,
    hairAniso = false,
    sheerSilk = 0.0,
    skinSSS = 0.0,
    skinUnderColor = '#f7cfbe',
    faceShadowSoft = 0.0,
    dominationColor = '#e040fb',
    emissiveColor = '#000000',
    emissiveStrength = 0.0,
    opacity = 1.0,
    map = null,
    domMap = null,
    extraMap = null,
    blinkMap = null,
    alphaTest = 0.0,
    transparent = false,
    side = THREE.FrontSide,
    depthWrite = true
  } = options;

  const dummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  dummyTex.needsUpdate = true;

  const mat = new THREE.ShaderMaterial({
    vertexShader: ANIME_VERTEX_SHADER,
    fragmentShader: ANIME_FRAGMENT_SHADER,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uShadowColor: { value: new THREE.Color(shadowColor) },
      uRimColor: { value: new THREE.Color(rimColor) },
      uRimStrength: { value: rimStrength },
      uRimPower: { value: rimPower },
      uSpecColor: { value: new THREE.Color(specColor) },
      uSpecStrength: { value: specStrength },
      uSpecShininess: { value: specShininess },
      uHairAniso: { value: hairAniso ? 1.0 : 0.0 },
      uSheerSilk: { value: sheerSilk },
      uSkinSSS: { value: skinSSS },
      uSkinUnderColor: { value: new THREE.Color(skinUnderColor) },
      uFaceShadowSoft: { value: faceShadowSoft },
      uDomination: { value: 0.0 },
      uDominationColor: { value: new THREE.Color(dominationColor) },
      uStatusTint: { value: new THREE.Color('#ffffff') },
      uStatusMix: { value: 0.0 },
      uEmissiveColor: { value: new THREE.Color(emissiveColor) },
      uEmissiveStrength: { value: emissiveStrength },
      uOpacity: { value: opacity },
      uUseMap: { value: map ? 1.0 : 0.0 },
      uMap: { value: map || dummyTex },
      uUseDomMap: { value: domMap ? 1.0 : 0.0 },
      uDomMap: { value: domMap || dummyTex },
      uUseExtraMap: { value: extraMap ? 1.0 : 0.0 },
      uExtraMap: { value: extraMap || dummyTex },
      uExtraMix: { value: 0.0 },
      uUseBlinkMap: { value: blinkMap ? 1.0 : 0.0 },
      uBlinkMap: { value: blinkMap || dummyTex },
      uBlink: { value: 0.0 },
      uAlphaTest: { value: alphaTest },
      uLightDir: { value: AnimeLightingState.lightDir.clone() },
      uKeyColor: { value: AnimeLightingState.keyColor.clone() },
      uAmbientTint: { value: AnimeLightingState.ambientTint.clone() },
      uAmbientStrength: { value: AnimeLightingState.ambientStrength },
      uRimBoost: { value: AnimeLightingState.rimBoost },
      uExposure: { value: AnimeLightingState.exposure }
    },
    transparent: transparent || opacity < 1.0,
    side,
    depthWrite
  });

  trackedMaterials.add(mat);
  return mat;
}

const OUTLINE_VERTEX_SHADER = /* glsl */ `
  uniform float uThickness;
  void main() {
    vec3 displaced = position + normal * uThickness;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
  }
`;

const OUTLINE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  void main() {
    gl_FragColor = vec4(uColor, 1.0);
    #include <colorspace_fragment>
  }
`;

export function addAnimeOutline(mesh, thickness = 0.0018, color = '#4a2e3e') {
  const mat = new THREE.ShaderMaterial({
    vertexShader: OUTLINE_VERTEX_SHADER,
    fragmentShader: OUTLINE_FRAGMENT_SHADER,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(color) }
    },
    side: THREE.BackSide,
    depthWrite: true
  });
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.name = `${mesh.name || 'part'}_outline`;
  outline.renderOrder = -1;
  mesh.add(outline);
  return outline;
}
