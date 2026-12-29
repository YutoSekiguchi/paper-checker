import test from 'node:test'
import assert from 'node:assert/strict'
import {
  validate,
  empty,
  demo,
  analyze,
  aggregate,
  translationHints,
  parseMetrics,
  template,
  unitValue,
} from '../src/model.js'
test('demo includes intentional discrepancies only', () => {
  assert.ok(validate(demo))
  assert.ok(validate(empty))
  const r = analyze(demo)
  assert.equal(r.matches.length, 9)
  assert.equal(r.matches.filter((x) => !x.ok).length, 2)
  assert.equal(r.issues.length, 6)
})
test('unit handling', () => {
  assert.equal(unitValue(0.82, 's', 'ms'), 820)
  assert.equal(unitValue(5, '名', '%'), null)
  assert.equal(unitValue(820, 'ms', 's'), 0.82)
})
test('CSV mean and sample sd', () => {
  const r = aggregate('a,b\n1,c\n2,x\n3,y')
  assert.deepEqual(r, [{ key: 'a', mean: 2, n: 3, sd: 1 }])
  assert.equal(parseMetrics(template).length, 2)
})
test('Japanese English differences', () => {
  assert.equal(translationHints('有意ではない', 'not significant').length, 0)
  assert.ok(translationHints('有意ではない', 'significant').length)
  assert.ok(translationHints('10名', '12 participants').length >= 2)
})
test('reference resolves across bib file', () => {
  const d = {
    ...empty,
    documents: [
      { id: '1', text: '\\cite{t} \\ref{f}\n\\label{f} p = 1.4', kind: '論文本文' },
      { id: '2', text: '@article{t,title={Example}}', kind: '参考文献' },
    ],
  }
  assert.deepEqual(
    analyze(d).issues.map((i) => i.type),
    ['統計'],
  )
})
test('source tags', () => {
  const r = analyze({ ...demo, metrics: [{ ...demo.metrics[0], origin: '生成・例示' }] })
  assert.ok(r.issues.some((i) => i.type === 'データ由来'))
})
