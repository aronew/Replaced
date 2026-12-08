import * as THREE from 'three';

/**
 * Replaces three's exp2 fog with height fog: dense in the street, thinning with altitude,
 * broken up by large-scale world-space noise so it reads as drifting banks rather than a flat haze.
 */
export function installHeightFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = `#ifdef USE_FOG
    varying float vFogDepth; varying vec3 vFogWorld;
  #endif`;
  C.fog_vertex = `#ifdef USE_FOG
    vFogDepth = - mvPosition.z;
    vFogWorld = (inverse(viewMatrix) * mvPosition).xyz;
  #endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWorld;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear; uniform float fogFar;
    #endif
  #endif`;
  C.fog_fragment = `#ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
      float hfFog = exp( - max( vFogWorld.y, 0.0 ) * 0.11 );
      float nzFog = 0.72 + 0.28 * sin( vFogWorld.x * 0.13 + vFogWorld.y * 0.19 ) * sin( vFogWorld.x * 0.067 - vFogWorld.z * 0.15 + 1.7 );
      fogFactor = clamp( fogFactor * ( 0.45 + 1.05 * hfFog ) * nzFog, 0.0, 1.0 );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #endif`;
}
