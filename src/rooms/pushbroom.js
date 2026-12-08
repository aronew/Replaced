import * as THREE from 'three';

/**
 * "Pushbroom" projection for painted side-scroller rooms.
 *
 * A normal camera projection would paint each screen from one point, so neighbouring screens would never line up.
 * Here every column of the painting strip is seen straight on by the follow camera at that column's x:
 *   - horizontally the strip is orthographic: column = world x (one long seamless panorama),
 *   - vertically it is the game camera's own perspective (same height, distance and pitch as the follow cam on the ground).
 * The same function maps the blockout into the guide strip (what gets painted) and maps the painting back onto the
 * blockout meshes in game, so the art is glued to the geometry and the parallax comes from the real 3D blocks.
 */

export const CAM = { dist: 16.5, height: 1.45, lookUp: 1.55, fov: 30, pixH: 270 };

/** Strip layout from room params: x0/x1 world range, dRef = depth with square texels, v0/v1 = vertical NDC range, density = texels per render pixel. */
export function stripLayout({ x0, x1, W, H, dRef = 20, v0 = -1.1, v1 = 2.6, density = 2 }) {
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(CAM.fov / 2));
  const pitch = Math.atan2(CAM.lookUp, CAM.dist);
  const texel = 2 * dRef * tanHalf / CAM.pixH / density;            // metres per strip texel along x
  // give W/H to fix the strip size in texels (x1/v1 follow), or x1/v1 to derive it
  if (W) x1 = x0 + W * texel; else W = Math.round((x1 - x0) / texel);
  if (H) v1 = v0 + H / (CAM.pixH * density) * 2; else H = Math.round((v1 - v0) / 2 * CAM.pixH * density);
  return { x0, x1: x0 + W * texel, dRef, v0, v1, density, W, H, texel, tanHalf, pitch, camY: CAM.height, camZ: CAM.dist };
}

export function pbUniforms(L) {
  return {
    pbCam: { value: new THREE.Vector4(L.camY, L.camZ, Math.cos(L.pitch), Math.sin(L.pitch)) },
    pbRange: { value: new THREE.Vector4(L.x0, L.x1 - L.x0, L.v0, L.v1 - L.v0) },
    pbTanHalf: { value: L.tanHalf },
  };
}

/** GLSL: vec3 pbProject(vec3 world) -> (u, v, depth along the camera axis). u,v in [0,1] over the strip. */
export const PB_GLSL = /* glsl */`
  uniform vec4 pbCam;    // camY, camZ, cos(pitch), sin(pitch)
  uniform vec4 pbRange;  // x0, xSpan, v0, vSpan
  uniform float pbTanHalf;
  vec3 pbProject(vec3 w) {
    vec3 rel = vec3(0.0, w.y - pbCam.x, w.z - pbCam.y);
    float yv = rel.y * pbCam.z + rel.z * pbCam.w;       // camera up axis
    float dv = rel.y * pbCam.w - rel.z * pbCam.z;       // camera forward axis (depth)
    float ndcY = yv / max(dv, 0.05) / pbTanHalf;
    return vec3((w.x - pbRange.x) / pbRange.y, (ndcY - pbRange.z) / pbRange.w, dv);
  }
`;

/** JS mirror of pbProject, for tooling (chunk metadata, lamp markers). */
export function pbProjectJS(L, x, y, z) {
  const ry = y - L.camY, rz = z - L.camZ, c = Math.cos(L.pitch), s = Math.sin(L.pitch);
  const yv = ry * c + rz * s, dv = ry * s - rz * c;
  const ndcY = yv / Math.max(dv, 0.05) / L.tanHalf;
  return [(x - L.x0) / (L.x1 - L.x0), (ndcY - L.v0) / (L.v1 - L.v0), dv];
}
