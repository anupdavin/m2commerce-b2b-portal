import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const [roadmap, portal] = process.argv.slice(2)
assert(roadmap && portal, 'Provide roadmap and SupplyOS checkout paths, in that order')
const read = (root, path) => readFileSync(join(root, path), 'utf8')
const folder = '.agents/skills/m2-stage-review/'
for (const file of ['SKILL.md', 'check.mjs']) {
  assert(read(roadmap, folder + file) === read(portal, folder + file), file + ' differs across repositories')
}
const html = read(roadmap, 'index.html')
const refs = JSON.parse(read(roadmap, 'tests/task-refs.json'))
const rows = read(roadmap, folder + 'SKILL.md').split('\n').filter(line => /^\| \d/.test(line))
const ids = []
for (const row of rows) {
  const [, id, title, area, evidence] = row.split('|').map(cell => cell.trim())
  ids.push(id)
  assert(area && evidence, 'Incomplete mapping for ' + id)
  const marker = 'data-step-id="' + id + '"'
  const parts = html.split(marker)
  assert.equal(parts.length, 2, 'Missing or duplicate roadmap node ' + id)
  const node = parts[1].split('</button>')[0]
  const label = node.match(/class="road-title">([^<]+)/)?.[1].replaceAll('&amp;', '&')
  assert.equal(label, title, 'Title mismatch for ' + id)
  assert(refs.includes(id + '.3'), 'Missing outcome reference for ' + id)
}
assert.deepEqual(ids, ['3.1','6.1','6.2','6.3','6.4','6.5','6.6','6.7','6.8','7.1'])
for (const file of ['js/operations.js', 'js/money.js', 'docs/agents/product-selection-pipeline.md']) {
  assert(read(portal, file).trim(), 'Empty portal source ' + file)
}
console.log('Verified 10 stage titles, outcome IDs, portal sources and both skill copies.')
