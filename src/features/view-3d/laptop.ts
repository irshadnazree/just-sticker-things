import { PointLight } from 'three'
import type { Group, Material, Mesh, Object3D, Texture } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

import type { Lid } from '../../shared/lib/model.ts'

const MODEL_URL = '/models/macbook-pro-14.003b4109a4.glb'
const SCREEN_GLOW = 20
const GLOW_HEIGHT_CM = 0.2

/**
 * Downloads the laptop model. `tools/laptop-model` makes it, and R2 stores it.
 *
 * @throws When the download fails or the file isn't a model.
 */
export async function loadLaptop(): Promise<Group> {
  const { scene } = await new GLTFLoader().loadAsync(MODEL_URL)
  return scene
}

const isMesh = (part: Object3D): part is Mesh => 'isMesh' in part
const hasMap = (material: Material): material is Material & { map: Texture | null } =>
  'map' in material

function partOf(laptop: Group, name: string) {
  const part = laptop.getObjectByName(name)
  if (!part) {
    throw new Error(`The laptop model has no part named ${name}`)
  }
  return part
}

/** Puts `skin` on the lid of a downloaded laptop, and returns how to open it. */
export function dressLaptop(laptop: Group, lid: Lid, skin: Material, anisotropy: number) {
  const top = partOf(laptop, 'lid')
  const stickers = partOf(laptop, 'stickers')
  laptop.traverse((part) => {
    if (!isMesh(part)) {
      return
    }
    part.castShadow = part.userData.castsShadow === true
    part.receiveShadow = true
    for (const material of [part.material].flat()) {
      if (hasMap(material) && material.map) {
        material.map.anisotropy = anisotropy
      }
    }
    if (part === stickers) {
      part.material = skin
    }
  })
  const glow = new PointLight('#d9f2a4', 0, 30, 1.6)
  glow.position.set(0, GLOW_HEIGHT_CM, -lid.heightCm * 0.55)
  top.add(glow)

  return (degreesOpen: number) => {
    top.rotation.x = (degreesOpen * Math.PI) / 180
    glow.intensity = SCREEN_GLOW * Math.min(1, Math.max(0, (degreesOpen - 12) / 50))
  }
}
