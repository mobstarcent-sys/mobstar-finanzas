import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const jobs = [
  ['public/favicon.svg', 'public/icons/icon-192.png', 192],
  ['public/favicon.svg', 'public/icons/icon-512.png', 512],
  ['public/icon-maskable.svg', 'public/icons/icon-maskable-512.png', 512],
  ['public/icon-apple.svg', 'public/apple-touch-icon.png', 180],
]

for (const [svgRel, pngRel, size] of jobs) {
  const svgPath = path.join(root, svgRel)
  const pngPath = path.join(root, pngRel)
  const svg = fs.readFileSync(svgPath)
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: size },
  })
  const rendered = resvg.render()
  if (rendered.width !== size) {
    throw new Error(`${svgRel} rendered at ${rendered.width}px, expected ${size}`)
  }
  fs.mkdirSync(path.dirname(pngPath), { recursive: true })
  fs.writeFileSync(pngPath, rendered.asPng())
  console.log(pngRel, rendered.width)
}
