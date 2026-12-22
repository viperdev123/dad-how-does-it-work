// Fills the deformable surfaces (arm skin, bladder, cloth, artery) from the profile functions.
import { ARM, ARTERY, CUFF } from './spec'
import {
  armRadius,
  bladderInner,
  bladderOuter,
  clothInner,
  clothOuter,
  clothX,
  cosineRows,
  arteryRadii,
} from './profile'
import type { Revolved } from './surface'

const armXs = cosineRows(ARM.rows, ARM.x[0], ARM.x[1])
const cuffXs = cosineRows(CUFF.rows, CUFF.x[0], CUFF.x[1])
const clothXs = cosineRows(CUFF.rows, clothX[0], clothX[1])
const arteryXs = cosineRows(ARTERY.rows, ARTERY.x[0], ARTERY.x[1])

export const ARM_ROWS = armXs.length
export const LOOP_ROWS = cuffXs.length * 2
export const ARTERY_ROWS = arteryXs.length

export function fillArm(g: Revolved, p: number) {
  armXs.forEach((x, i) => {
    const r = armRadius(x, p)
    g.set(i, x, 0, r, r)
  })
  g.finish()
}

/** closed loop: the inner face from left to right, then the outer face back (thickness is zero at the ends) */
function fillLoop(
  g: Revolved,
  xs: number[],
  inner: (x: number) => number,
  outer: (x: number) => number,
) {
  const n = xs.length
  xs.forEach((x, i) => {
    const r = inner(x)
    g.set(i, x, 0, r, r)
  })
  xs.forEach((x, i) => {
    const r = outer(x)
    g.set(n + (n - 1 - i), x, 0, r, r)
  })
  g.finish()
}

export const fillBladder = (g: Revolved, p: number) =>
  fillLoop(
    g,
    cuffXs,
    (x) => bladderInner(x, p),
    (x) => bladderOuter(x, p),
  )
export const fillCloth = (g: Revolved, p: number) =>
  fillLoop(
    g,
    clothXs,
    (x) => clothInner(x, p),
    (x) => clothOuter(x, p),
  )

export function fillArtery(g: Revolved, open: number, pulse: number) {
  arteryXs.forEach((x, i) => {
    const { ry, rz } = arteryRadii(x, open, pulse)
    g.set(i, x, ARTERY.y, ry, rz)
  })
  g.finish()
}
