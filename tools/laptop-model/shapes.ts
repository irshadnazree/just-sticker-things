import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Path,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  Vector2,
} from 'three'

const CORNER_STEPS = 14
const EDGE_STEPS = 6

/** A rounded rectangle around the origin, in centimetres. */
export interface Face {
  readonly widthCm: number
  readonly heightCm: number
  readonly radiusCm: number
}

/** One step along an edge: how far it lies inside the outline, and how high. */
export type EdgeStep = readonly [insetCm: number, zCm: number]

export const inset = ({ widthCm, heightCm, radiusCm }: Face, by: number): Face => ({
  widthCm: widthCm - by * 2,
  heightCm: heightCm - by * 2,
  radiusCm: Math.max(0.01, radiusCm - by),
})

/** The outline, anticlockwise, always with the same number of points. */
export function outline(face: Face, xCm = 0, yCm = 0, cornerSteps = CORNER_STEPS): Array<Vector2> {
  const { widthCm, heightCm, radiusCm } = face
  const right = widthCm / 2 - radiusCm
  const top = heightCm / 2 - radiusCm
  const corners = [
    [right, top],
    [-right, top],
    [-right, -top],
    [right, -top],
  ] as const
  return corners.flatMap(([x, y], corner) =>
    Array.from({ length: cornerSteps + 1 }, (_, step) => {
      const angle = ((corner + step / cornerSteps) * Math.PI) / 2
      return new Vector2(xCm + x + Math.cos(angle) * radiusCm, yCm + y + Math.sin(angle) * radiusCm)
    }),
  )
}

const quarter = Array.from(
  { length: EDGE_STEPS + 1 },
  (_, step) => (step / EDGE_STEPS) * (Math.PI / 2),
)

/** A rounded lower edge that starts at z 0. */
export const lowerEdge = (radius: number): Array<EdgeStep> =>
  quarter.map((angle) => [radius * (1 - Math.sin(angle)), radius * (1 - Math.cos(angle))])

/** A rounded upper edge that ends at `zCm`. */
export const upperEdge = (radius: number, zCm: number): Array<EdgeStep> =>
  quarter.map((angle) => [radius * (1 - Math.cos(angle)), zCm - radius + radius * Math.sin(angle)])

/** The wall around a face. It looks outwards when the steps go up, and inwards when they go down. */
export function wall(
  face: Face,
  steps: ReadonlyArray<EdgeStep>,
  { xCm = 0, yCm = 0, cornerSteps = CORNER_STEPS } = {},
) {
  const rings = steps.map(([by]) => outline(inset(face, by), xCm, yCm, cornerSteps))
  const count = (cornerSteps + 1) * 4
  const positions = rings.flatMap((ring, index) =>
    ring.flatMap(({ x, y }) => [x, y, steps[index][1]]),
  )
  const indices: Array<number> = []
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let point = 0; point < count; point++) {
      const here = ring * count + point
      const next = ring * count + ((point + 1) % count)
      indices.push(here, next, next + count, here, next + count, here + count)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(new Float32Array(rings.length * count * 2), 2),
  )
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

interface FlatOptions {
  xCm?: number
  yCm?: number
  cornerSteps?: number
  hole?: ReturnType<typeof outline>
}

/** A flat rounded rectangle that looks towards +z. */
export function flat(face: Face, { xCm, yCm, cornerSteps, hole }: FlatOptions = {}) {
  const shape = new Shape(outline(face, xCm, yCm, cornerSteps))
  if (hole) {
    shape.holes.push(new Path(hole))
  }
  return new ShapeGeometry(shape)
}

/** Lays a picture of this size, centred on the origin, over the geometry from above. */
export function pictureFromAbove(
  geometry: BufferGeometry,
  { widthCm, heightCm }: Pick<Face, 'widthCm' | 'heightCm'>,
) {
  const { position, uv } = geometry.attributes
  for (let index = 0; index < position.count; index++) {
    uv.setXY(index, position.getX(index) / widthCm + 0.5, position.getY(index) / heightCm + 0.5)
  }
  return geometry
}

export function pictureOf(canvas: OffscreenCanvas) {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.userData.mimeType = 'image/webp'
  return texture
}
