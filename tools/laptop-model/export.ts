import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'

import { LID } from '../../src/shared/lib/model.ts'
import { createLaptop } from './laptop.ts'

const HASH_LENGTH = 10

type Exported = Awaited<ReturnType<GLTFExporter['parseAsync']>>
const isBinary = (file: Exported): file is ArrayBuffer => 'byteLength' in file

const file = await new GLTFExporter().parseAsync(createLaptop(LID), { binary: true })
if (!isBinary(file)) {
  throw new TypeError('Expected a binary model')
}
const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', file))
const hash = digest.toHex().slice(0, HASH_LENGTH)
const link = document.createElement('a')
link.href = URL.createObjectURL(new Blob([file], { type: 'model/gltf-binary' }))
link.download = `macbook-pro-14.${hash}.glb`
link.textContent = `${link.download}, ${Math.round(file.byteLength / 1000)} kB`
document.querySelector('#status')?.replaceChildren(link)
link.click()
