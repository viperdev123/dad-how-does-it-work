import * as THREE from 'three'

/** Cylinder along the X axis. */
export const cylX = (r: number, len: number, seg = 40) =>
  new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2)

/** Hollow ring along X: inner radius ri, outer ro, axial width w, centred on x = 0. */
export const ringX = (ri: number, ro: number, w: number, seg = 56) => {
  const pts = [
    [ri, -w / 2],
    [ro, -w / 2],
    [ro, w / 2],
    [ri, w / 2],
    [ri, -w / 2],
  ].map(([a, b]) => new THREE.Vector2(a, b))
  return new THREE.LatheGeometry(pts, seg).rotateZ(-Math.PI / 2)
}

/** Lathe profile as [radius, x] pairs, revolved about the X axis. */
export const latheX = (profile: [number, number][], seg = 64) =>
  new THREE.LatheGeometry(
    profile.map(([r, x]) => new THREE.Vector2(r, x)),
    seg,
  ).rotateZ(-Math.PI / 2)
