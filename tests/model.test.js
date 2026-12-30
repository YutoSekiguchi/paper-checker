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
  parseReviews,
  suggestMetrics,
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

test('candidate metrics compare bilingual documents without treating a reported value as verified', () => {
  const groups = suggestMetrics(demo.documents)
  assert.equal(groups.length, 3)
  assert.deepEqual(
    groups[0].options.map((x) => x.value),
    [24, 20],
  )
  assert.deepEqual(
    groups[1].options.map((x) => x.value),
    [820],
  )
  assert.equal(groups[1].options[0].count, 3)
  assert.equal(groups[2].options.length, 2)
  assert.equal(suggestMetrics(demo.documents, demo.metrics).length, 0)
  assert.deepEqual(suggestMetrics([{ text: '2025年, p<.05. 正答率は0.2。反応時間3人。' }]), [])
})
test('Research OS review transfer is idempotent and checks completion', () => {
  const src =
    '\uFEFF研究,査読者,コメント,回答,修正箇所,状態\r\nA,R1,"理由,追記",反映,4,完了\r\nA,R2,確認,,,確認待ち'
  const data = parseReviews(src)
  assert.equal(data.length, 2)
  assert.equal(data[0].done, true)
  assert.equal(data[1].done, false)
  assert.ok(validate({ ...empty, reviews: data }))
  assert.throws(() => parseReviews(src, data))
  assert.throws(() => parseReviews(template))
})

import { folders, saveFolder, switchFolder, currentFolder } from '../src/model.js'
test('sets isolate projects and migrate existing work unchanged', () => {
  const one = saveFolder(demo, 'A', 'rename')
  const two = saveFolder(one, 'B', 'blank')
  assert.equal(analyze(two).issues.length, 0)
  assert.equal(folders(two).length, 2)
  assert.ok(validate(two))
  const back = switchFolder(two, currentFolder(one).id)
  assert.deepEqual(back.documents, demo.documents)
  const rev = saveFolder(
    { ...back, resolutions: [{ id: 'x', reason: 'done', at: '2026-01-01' }] },
    'A v2',
    'revision',
  )
  assert.equal(rev.resolutions.length, 0)
  rev.documents[0].name = 'changed'
  assert.notEqual(back.documents[0].name, 'changed')
  assert.ok(validate(rev))
  const remaining = switchFolder(rev, currentFolder(one).id, true)
  assert.equal(folders(remaining).length, 2)
  assert.throws(() => saveFolder(back, 'B', 'blank'))
  assert.throws(() => switchFolder(two, 'unlisted'))
  assert.ok(!validate({ ...two, folders: [{ ...two.folders[0], data: {} }] }))
})

test('link exact normalized text to a comparison and express percent changes in points', () => {
  const issues = analyze(demo).issues
  const row = issues.find((i) => i.comparison?.actual === '4.8%')
  assert.equal(row.comparison.expected, '4.2%')
  assert.equal(row.comparison.delta, '+0.6ポイント')
  assert.equal(row.text.slice(...row.span), '4.8%')
  for (const r of issues.filter((i) => i.span)) assert.ok(r.span[0] >= 0 && r.span[1] <= r.text.length)
})
test('preserve the printed figure and handle conversions and mismatched units separately', () => {
  const input = (text) =>
    analyze({
      ...empty,
      documents: [{ id: 't', text, kind: '論文本文' }],
      metrics: [
        {
          id: 'v',
          label: '反応時間',
          unit: 'ms',
          aliases: 'response time',
          source: '測定',
          value: 820,
          tolerance: 1,
        },
      ],
    }).issues.find((r) => r.comparison)
  for (const [text, part, delta] of [
    ['2026年、反応時間は０．８０ 秒。', '0.80 秒', '-20ms'],
    ['1,200msの反応時間', '1,200ms', '+380ms'],
    ['response time = 10%', '10%', null],
    ['反応時間は42。', '42', null],
  ]) {
    const r = input(text)
    assert.equal(r.text.slice(...r.span), part)
    assert.equal(r.comparison.delta, delta)
  }
})

test('bilingual cues keep minus signs and name each language on narrow layouts', () => {
  assert.deepEqual(translationHints('−0.82 と １２．５％', '-.82 and 12.5 %'), [])
  assert.deepEqual(translationHints('1,000名', '1000 participants'), [])
  assert.deepEqual(translationHints('-5', '5'), ['日本語だけにある数値　-5', '英語だけにある数値　5'])
  assert.ok(translationHints('有意ではない', 'significant').some((t) => t.includes('日本語')))
})

test('separate source-paper references without suppressing missing figures in the manuscript or an internal slide', () => {
  const data = {
    ...empty,
    documents: [
      {
        id: 'a',
        kind: '発表資料',
        text: '[1] 先行研究から Fig. 4 を引用\n図7に本日の実測値を示す\n研究発表 2026',
      },
      { id: 'b', kind: '論文本文', text: '本研究の図5を参照。' },
      { id: 'c', kind: '補足資料', text: '出典：先行論文 表3\nTODO: 削除' },
    ],
  }
  const result = analyze(data)
  assert.deepEqual(
    result.indirect.map((x) => x.title),
    ['図4 の参照先を確認', '表3 の参照先を確認'],
  )
  assert.equal(result.issues.filter((x) => x.type === '参照').length, 2)
  assert.ok(result.issues.some((x) => x.type === '下書き'))
  const again = analyze({
    ...data,
    resolutions: [{ id: result.indirect[0].id, reason: 'cited', at: 'today' }],
  })
  assert.equal(again.indirect[0].resolution.reason, 'cited')
})

test('draft markers are words or numeric tokens, not substrings', () => {
  const drafts = (text) =>
    analyze({
      documents: [{ id: 'doc', kind: '論文本文', name: 'draft', text }],
      metrics: [],
      resolutions: [],
      reviews: [],
    }).issues.filter((x) => x.type === '下書き')
  assert.equal(drafts('maintenance, banana, nanometer, Nan Smith, version-nano, Todos').length, 0)
  assert.equal(
    drafts('実測値はNaNです。\n値 = nan, 7\nTODO: revise\n作業を要確認\n(fixme)\n訂正XXX').length,
    6,
  )
})

test('recognizes isolated figure numbers and scopes significance to the tested comparison', () => {
  const inspect = (text) =>
    analyze({
      documents: [{ id: 'a', kind: '論文本文', name: 'text', text }],
      metrics: [],
      resolutions: [],
      reviews: [],
    }).issues
  assert.equal(inspect('図2\n\n対象と方法\n方法は図2を参照。').length, 0)
  assert.equal(
    inspect('Neither the input\nnor the practice condition\n(p = .2) was significant.').length,
    0,
  )
  assert.equal(
    inspect('The first result was not (p = .2). The next result was significant (p = .01).').length,
    0,
  )
  assert.equal(
    inspect('The first result was not significant (p = .7). The second was significant (p = .39).')
      .length,
    1,
  )
  assert.equal(inspect('The result was significant (p = .52).').length, 1)
})
