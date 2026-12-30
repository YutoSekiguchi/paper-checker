import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeEdition } from '../src/edition.js'
import { switchFolder, saveFolder, empty } from '../src/model.js'
const document = (id) => ({ id, name: 'doc-' + id, text: 'text-' + id, kind: '論文本文' })
const folder = (id, docs = []) => ({ id, name: id, data: { ...empty, documents: docs.map(document) } })
const start = {
  ...empty,
  sourceCaption: 'before',
  activeFolder: { id: 'B', name: 'edited' },
  documents: [document('edit')],
  folders: [folder('A', ['q'])],
}
const seed = {
  ...empty,
  sourceCaption: 'now',
  priorCaption: 'before',
  localEdition: 'two',
  previousIds: ['A', 'B', 'q', 'z', 'deleted'],
  activeFolder: { id: 'A', name: 'A' },
  documents: [document('q'), document('x')],
  folders: [folder('B', ['z', 'b']), folder('C'), folder('deleted')],
}
test('merge into the correct active and inactive manuscript sets exactly once', () => {
  const d = mergeEdition(start, seed)
  assert.equal(d.activeFolder.name, 'edited')
  assert.deepEqual(
    d.documents.map((x) => x.id),
    ['edit', 'b'],
  )
  assert.deepEqual(
    d.folders.map((x) => x.id),
    ['A', 'C'],
  )
  assert.deepEqual(
    d.folders[0].data.documents.map((x) => x.id),
    ['q', 'x'],
  )
  assert.equal(start.documents.length, 1)
  const next = saveFolder(switchFolder(d, 'C'), 'custom', 'revision')
  assert.equal(next.localEdition, 'two')
  assert.equal(mergeEdition(next, seed), next)
})
test('do not change a different collection or a blank profile', () => {
  const blank = { ...start, sourceCaption: '' }
  assert.equal(mergeEdition(blank, seed), blank)
  assert.equal(mergeEdition(start, null), start)
  assert.equal(mergeEdition(start, { ...seed, priorCaption: 'another' }), start)
})
