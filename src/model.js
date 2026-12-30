import Papa from 'papaparse'
import { uid } from './data.js'
export const kinds = ['論文本文', '翻訳版', '発表資料', '補足資料', '参考文献']
export const origins = ['実測', '集計・変換', '推定・補完', '生成・例示', '未確認']
export const empty = { documents: [], metrics: [], reviews: [], resolutions: [] }
const validGroup = (d) =>
  d &&
  Object.keys(empty).every(
    (k) => Array.isArray(d[k]) && d[k].every((x) => x && typeof x.id === 'string'),
  ) &&
  d.documents.every(
    (x) => typeof x.name === 'string' && typeof x.text === 'string' && kinds.includes(x.kind),
  ) &&
  d.metrics.every(
    (x) =>
      typeof x.label === 'string' &&
      typeof x.unit === 'string' &&
      typeof x.aliases === 'string' &&
      Number.isFinite(x.value) &&
      Number.isFinite(x.tolerance) &&
      x.tolerance >= 0 &&
      origins.includes(x.origin),
  ) &&
  d.reviews.every(
    (r) =>
      typeof r.comment === 'string' &&
      typeof r.anchor === 'string' &&
      typeof r.done === 'boolean' &&
      ['response', 'location', 'project', 'reviewer'].every(
        (k) => r[k] === undefined || typeof r[k] === 'string',
      ),
  ) &&
  d.resolutions.every((r) => typeof r.reason === 'string' && typeof r.at === 'string')
export function validate(d) {
  if (!validGroup(d)) return false
  if (d.activeFolder === undefined && d.folders === undefined) return true
  if (!Array.isArray(d.folders) || !d.activeFolder) return false
  const all = [d.activeFolder, ...d.folders]
  return (
    all.every(
      (x) => x && typeof x.id === 'string' && x.id && typeof x.name === 'string' && x.name.trim(),
    ) &&
    new Set(all.map((x) => x.id)).size === all.length &&
    d.folders.every((g) => validGroup(g.data))
  )
}
export function currentFolder(d) {
  return d.activeFolder || { id: 'original', name: '原稿 1' }
}
export const folders = (d) => [
  currentFolder(d),
  ...(d.folders || []).map(({ id, name }) => ({ id, name })),
]
const group = (d) => ({
  documents: d.documents,
  metrics: d.metrics,
  reviews: d.reviews,
  resolutions: d.resolutions,
})
export function switchFolder(d, id, remove = false) {
  const prior = currentFolder(d)
  if (id === prior.id) return d
  const next = d.folders?.find((x) => x.id === id)
  if (!next) throw Error('原稿セットが見つかりません。')
  const rest = d.folders.filter((x) => x !== next)
  if (!remove) rest.unshift({ ...prior, data: group(d) })
  return {
    ...(d.sourceCaption ? { sourceCaption: d.sourceCaption } : {}),
    ...(d.localEdition ? { localEdition: d.localEdition } : {}),
    ...group(next.data),
    activeFolder: { name: next.name, id: next.id },
    folders: rest,
  }
}
export function saveFolder(d, name, mode) {
  if (!name?.trim()) throw Error('原稿セット名を入力してください。')
  const prior = currentFolder(d)
  if (folders(d).some((x) => (mode !== 'rename' || prior.id !== x.id) && x.name === name.trim()))
    throw Error('同名の原稿セットがあります。')
  if (mode === 'rename')
    return { ...d, activeFolder: { ...prior, name: name.trim() }, folders: d.folders || [] }
  return {
    ...structuredClone(empty),
    ...(d.sourceCaption ? { sourceCaption: d.sourceCaption } : {}),
    ...(d.localEdition ? { localEdition: d.localEdition } : {}),
    ...(mode === 'reference' || mode === 'revision'
      ? { metrics: structuredClone(d.metrics), reviews: structuredClone(d.reviews) }
      : {}),
    ...(mode === 'revision' ? { documents: structuredClone(d.documents) } : {}),
    activeFolder: { id: uid(), name: name.trim() },
    folders: [{ ...prior, data: group(d) }, ...(d.folders || [])],
  }
}
export const demo = {
  documents: [
    {
      id: 'a',
      name: '原稿 v3',
      kind: '論文本文',
      text: '1. 参加者\n本実験には24名の参加者が参加した。\n\n2. 結果\n平均移動時間は 820 ms、エラー率は 4.2% だった。\n図1に作業時間を示す。図3も参照。\n図1：操作時間の分布\n\n3. 考察\n操作環境の差に注意が必要である。\n比較手法については \\cite{example2025} を参照。',
    },
    {
      id: 'b',
      name: '英語版 v2',
      kind: '翻訳版',
      text: 'We recruited 24 participants.\nMean movement time was 0.82 s.\nError rate was 4.8%.\nThe effect was significant (p = .09).',
    },
    {
      id: 'c',
      name: '口頭発表',
      kind: '発表資料',
      text: '参加者数：20名\n平均移動時間：820 ms\nエラー率：4.2%\n図1 操作時間の分布',
    },
  ],
  metrics: [
    ['参加者数', '参加者,participants,sample size', 24, '名', 0, '実測', '参加者一覧'],
    ['平均移動時間', 'mean movement time,MT', 820, 'ms', 1, '集計・変換', '集計表 A列'],
    ['エラー率', 'error rate,ER', 4.2, '%', 0.05, '集計・変換', '集計表 B列'],
  ].map(([label, aliases, value, unit, tolerance, origin, source], i) => ({
    id: 'm' + i,
    label,
    aliases,
    value,
    unit,
    tolerance,
    origin,
    source,
  })),
  reviews: [
    {
      id: 'r1',
      comment: '参加者数の根拠を追加',
      anchor: 'サンプルサイズ',
      location: '1. 参加者',
      response: '',
      done: false,
    },
  ],
  resolutions: [],
}
const normalize = (s) =>
  String(s).normalize('NFKC').replace(/[−﹣]/g, '-').replace(/\\%/g, '%').replace(/\s+/g, ' ').trim()
const rxEscape = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&')
export function unitValue(v, unit, target) {
  const norm = (x) =>
    ({
      秒: 's',
      秒間: 's',
      ミリ秒: 'ms',
      人: '名',
      名: '名',
      participants: '名',
      subjects: '名',
      participant: '名',
      パーセント: '%',
      sec: 's',
      seconds: 's',
      second: 's',
      milliseconds: 'ms',
      msec: 'ms',
      度: '°',
    })[x.toLowerCase()] || x.toLowerCase()
  const a = norm(unit || ''),
    b = norm(target || '')
  if (!a || !b || a === b) return v
  if (a === 's' && b === 'ms') return v * 1000
  if (a === 'ms' && b === 's') return v / 1000
  return null
}
function metricRegex(m) {
  const patterns = [m.label, ...m.aliases.split(/[,、;|]/)]
    .map(normalize)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map(
      (x) =>
        (/^[a-z]/i.test(x) ? '(?<![a-z])' : '') + rxEscape(x) + (/[a-z]$/i.test(x) ? '(?![a-z])' : ''),
    )
  const text = '(?:' + patterns.join('|') + ')'
  const val = '([-+]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|[-+]?\\.\\d+)'
  const unit =
    '(milliseconds|seconds|second|subjects|participants|participant|msec|sec|ms\\b|ms(?=[^a-z])|s\\b|ミリ秒|秒間|秒|%|パーセント|名|人|°|度|mm\\b|cm\\b|kg\\b|g\\b)?'
  return [
    new RegExp(
      text +
        '\\s*(?:\\([^)]{0,10}\\))?\\s*(?:=|:|は|が|の|約|was|were|is|of|を|n\\s*=|\\s){0,6}\\s*' +
        val +
        '\\s*' +
        unit,
      'dgiu',
    ),
    new RegExp('(?<![\\d.])' + val + '\\s*(名|人|%|ms|s|秒)?\\s*(?:の)?\\s*' + text, 'dgiu'),
  ]
}
export const template = Papa.unparse([
  ['label', 'value', 'unit', 'tolerance', 'aliases', 'origin', 'source'],
  ['参加者数', '24', '名', '0', '参加者,participants', '実測', '参加者一覧'],
  ['平均移動時間', '820', 'ms', '1', 'mean movement time,MT', '集計・変換', '分析結果.csv'],
])
export function parseMetrics(input) {
  const out = Papa.parse(input.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (s) => s.trim(),
  })
  if (out.errors.length || !out.data.length || out.data.length > 250)
    throw Error('指標CSVの列・形式を確認してください。最大250件です。')
  return out.data.map((r, i) => {
    const label = r.label || r['指標'],
      value = r.value || r['値'],
      tolerance = Number(r.tolerance || r['許容差'] || 0),
      origin = r.origin || r['由来'] || '未確認'
    if (
      !label?.trim() ||
      !value?.trim() ||
      !Number.isFinite(Number(value)) ||
      !(tolerance >= 0 && Number.isFinite(tolerance)) ||
      !origins.includes(origin)
    )
      throw Error(i + 1 + '行目の指標・値・許容差・由来を確認してください。')
    return {
      id: uid(),
      label: label.trim(),
      value: Number(value),
      unit: r.unit || r['単位'] || '',
      aliases: r.aliases || r['別名'] || '',
      origin,
      tolerance,
      source: r.source || r['出典'] || '',
    }
  })
}
function getlines(doc) {
  return doc.text.split(/\r?\n/).flatMap((s, i) => {
    if (!s.trim()) return []
    return (s.match(/.{1,3000}/gu) || []).map((part) => ({
      line: i + 1,
      text: normalize(part),
      doc: doc.id,
    }))
  })
}
const stopwords = /^(Fig(?:ure)?\.?|Table|図|表)\s*(\d+)\s*(?:[:.．：　\- ]|$)/iu
// Keep a nearby statement of significance tied to the same sentence and
// comparison as the p value. PDF extraction can split a negation across lines.
function claimsSignificance(rows, index, offset) {
  const t = rows[index].text
  const previous = rows
    .slice(Math.max(0, index - 3), index)
    .map((r) => r.text)
    .join(' ')
    .slice(-390)
  const prior = (previous + ' ' + t.slice(0, offset))
    .split(/[。!?！？;；]|\.(?=\s+[A-Z])|\b(?:whereas|but|however)\b|一方/iu)
    .at(-1)
  const after = t
    .slice(offset)
    .split(/[。!?！？;；]|\.(?=\s+[A-Z])|\b(?:whereas|but|however)\b|一方/iu)[0]
  const local = prior.slice(-offset || prior.length) + ' ' + after
  const context = prior + ' ' + after
  return (
    /有意(?:であった|だった|差があ)|\bsignificant\b/i.test(local) &&
    !/非有意|有意(?:差)?(?:で|は|が)?(?:は)?(?:な|認められな)|\b(?:neither|nor|not|insignificant)\b|\bno (?:statistically )?significant/i.test(
      context,
    )
  )
}
// Difference is always manuscript minus reference, after conversion to the reference unit.
function metricDifference(value, unit, metric) {
  if (value === null || !Number.isFinite(value) || Boolean(unit) !== Boolean(metric.unit)) return null
  const delta = Number((value - metric.value).toPrecision(12))
  if (!Number.isFinite(delta)) return null
  const suffix = ['%', 'パーセント'].includes(metric.unit) ? 'ポイント' : metric.unit
  return (delta > 0 ? '+' : '') + delta + suffix
}
export function analyze(d) {
  const issues = [],
    matches = [],
    indirect = [],
    lines = new Map(),
    refs = new Set(),
    metrics = d.metrics.map((m) => [m, metricRegex(m)])
  const found = new Set()
  function add(row, level, type, title, detail, other = '', evidence = {}) {
    const id = JSON.stringify([row.doc, row.line, type, title, row.text.slice(0, 180), detail, other])
    if (found.has(id)) return
    found.add(id)
    const target = evidence.externalFigure ? indirect : issues
    target.push({ ...row, id, type, level, title, detail, other, ...evidence })
  }
  for (const doc of d.documents) {
    const list = getlines(doc)
    lines.set(doc.id, list)
    for (const row of list)
      for (const m of row.text.matchAll(/(?:@\w+\s*[{(]\s*|\\bibitem(?:\[[^\]]*\])?\s*\{)([^\s,}]+)/g))
        refs.add(m[1])
  }
  for (const doc of d.documents) {
    if (doc.kind === '参考文献') continue
    const list = lines.get(doc.id),
      figures = new Set(),
      labels = new Set()
    const fig = (s, n) => (/^t|表/i.test(s) ? '表' : '図') + n
    for (const row of list) {
      const m = row.text.match(stopwords)
      if (m) figures.add(fig(m[1], m[2]))
      for (const l of row.text.matchAll(/\\label\{([^}]+)}/g)) {
        if (labels.has(l[1])) add(row, '確認', '参照', 'ラベルの重複', l[1])
        labels.add(l[1])
      }
    }
    for (const [index, row] of list.entries()) {
      const t = row.text
      // "NaN" is a numerical marker. Do not match a substring of an author's
      // name, a model name or an ordinary word in the middle of a sentence.
      if (
        /(?:未記入|要修正|要確認|仮置き|[?？]{2,}|#REF!)/i.test(t) ||
        /(?:^|[^a-z0-9])(?:TODO|FIXME|XXX+|undefined)(?![a-z0-9])/i.test(t) ||
        /(?:^|[^a-zA-Z0-9])(?:NaN|NAN)(?![a-zA-Z0-9])/.test(t) ||
        /(?:^|[=:,\t])\s*nan\s*(?=$|[,;%\t])/.test(t)
      )
        add(row, '確認', '下書き', '仮の表記が残っています', '確認後、提出版から取り除いてください。')
      for (const m of t.matchAll(/\bp\s*([=<>≤≥])\s*(-?(?:\d+(?:\.\d+)?|\.\d+))/gi)) {
        const p = Number(m[2]),
          location = { span: [m.index, m.index + m[0].length] }
        if (p < 0 || p > 1)
          add(
            row,
            '要修正候補',
            '統計',
            'p値が範囲外です',
            '0から1までの値か、転記元を確認してください。',
            '',
            location,
          )
        else if (p === 0 && m[1] === '=')
          add(row, '確認', '統計', 'p値が0と記載されています', '元の桁数と丸め処理を確認してください。')
        else if (p >= 0.05 && m[1] === '=' && claimsSignificance(list, index, m.index))
          add(
            row,
            '確認',
            '統計',
            '有意性の記述を確認',
            'p = ' +
              p +
              '。有意水準を仮に .05 とした場合の候補です。事前の基準と文脈を確認してください。',
            '',
            location,
          )
      }
      for (const m of t.matchAll(/(?:\b(Fig(?:ure)?\.?|Table)|(図|表))\s*(\d+)/giu)) {
        const key = fig(m[1] || m[2], m[3])
        // A slide often points to a figure in the source paper or a cited work.
        // Keep it inspectable and distinct from unresolved internal references.
        if (m[2] === '表' && /(?:発|代|公|別紙発|評|年|時刻)$/.test(t.slice(0, m.index))) continue
        if (figures.has(key) || t.match(stopwords)) continue
        const externalFigure =
          ['発表資料', '補足資料'].includes(doc.kind) &&
          /(?:^\s*\[\d+\]|本研究|抜粋|出典|本論文|引用|©|§|参考|et al\.|資料|改変|掲載)/iu.test(t)
        add(
          row,
          '確認',
          '参照',
          externalFigure ? key + ' の参照先を確認' : key + ' の見出しが未検出',
          externalFigure
            ? '論文や引用元の図表を指す可能性があります。同じ資料内で対応する見出しは見つかりません。'
            : '同じ資料内に見出しが見つかりません。図の中の文字や別ファイルも確認してください。',
          '',
          { span: [m.index, m.index + m[0].length], externalFigure },
        )
      }
      for (const m of t.matchAll(/\\(?:auto|eq|c|C)?ref\{([^}]+)}/g))
        if (!labels.has(m[1]))
          add(row, '確認', '参照', '参照ラベルが未検出', m[1], '', {
            span: [m.index, m.index + m[0].length],
          })
      for (const m of t.matchAll(/\\(?:cite\w*|parencite|textcite)\*?(?:\[[^\]]*\]){0,2}\{([^}]+)}/g))
        for (const key of m[1].split(',').map((s) => s.trim()))
          if (!refs.has(key))
            add(
              row,
              '確認',
              '引用',
              '引用キーが未検出',
              key + ' のBibTeXまたはbibitemを確認してください。',
              '',
              { span: [m.index, m.index + m[0].length] },
            )
      for (const [metric, patterns] of metrics) {
        const local = new Set()
        for (const rx of patterns)
          for (const m of t.matchAll(rx)) {
            const value = Number(m[1].replaceAll(',', '')),
              u = m[2] || '',
              converted = unitValue(value, u, metric.unit)
            const key = String(value) + '|' + u
            if (local.has(key)) continue
            local.add(key)
            const ok =
              converted !== null && Math.abs(converted - metric.value) <= metric.tolerance + 1e-9
            const actual = value + (u || ''),
              expected = metric.value + metric.unit
            matches.push({ ...row, metric: metric.id, actual, expected, ok })
            const detail =
              '記載 ' +
              actual +
              ' ／ 基準 ' +
              expected +
              ' （許容差 ±' +
              metric.tolerance +
              metric.unit +
              '）'
            const evidence = {
              span: [m.indices[1][0], m.indices[2]?.[1] ?? m.indices[1][1]],
              comparison: {
                metric: metric.id,
                actual,
                expected,
                tolerance: '±' + metric.tolerance + metric.unit,
                delta: metricDifference(converted, u, metric),
              },
            }
            if (!ok)
              add(
                row,
                '要修正候補',
                '数値',
                metric.label + ' の' + (converted === null ? '単位' : '値') + 'を照合',
                detail,
                metric.source,
                evidence,
              )
            if (['推定・補完', '生成・例示', '未確認'].includes(metric.origin))
              add(
                row,
                '確認',
                'データ由来',
                metric.label + ' は「' + metric.origin + '」',
                '実測との区別、説明と使用範囲を確認してください。',
                metric.source,
                { span: evidence.span },
              )
          }
      }
    }
  }
  for (const m of d.metrics)
    if (!matches.some((v) => v.metric === m.id) && d.documents.some((d) => d.kind !== '参考文献'))
      add(
        { doc: '', line: 0, text: m.aliases },
        '確認',
        '数値',
        m.label + ' を検出できません',
        '原稿での表記を「別名」に追加してください。',
        m.source,
      )
  const body = d.documents
    .filter((x) => x.kind === '論文本文')
    .map((x) => normalize(x.text))
    .join('\n')
  for (const r of d.reviews)
    if (!r.done || (r.anchor && !body.includes(normalize(r.anchor))))
      add(
        { doc: '', line: 0, text: r.comment },
        '確認',
        '査読',
        r.done ? '修正語句を本文で再確認' : '査読対応が未完了',
        r.anchor || r.location || '回答と修正箇所を記入してください。',
      )
  const done = new Map(d.resolutions.map((r) => [r.id, r]))
  issues.sort((a, b) => Number(a.level === '確認') - Number(b.level === '確認'))
  const resolved = (r) => ({ ...r, resolution: done.get(r.id) })
  return { issues: issues.map(resolved), matches, indirect: indirect.map(resolved) }
}

export function aggregate(text) {
  const data = Papa.parse(text.trim(), { header: true, skipEmptyLines: 'greedy' })
  if (data.errors.some((x) => x.type !== 'Delimiter')) throw Error('CSVの列数を確認してください。')
  const result = []
  for (const key of Object.keys(data.data[0] || {})) {
    const arr = data.data.map((row) => normalize(row[key] || '')).filter((x) => x.length)
    if (!arr.length || arr.some((x) => !Number.isFinite(Number(x)))) continue
    const values = arr.map(Number),
      mean = values.reduce((a, b) => a + b, 0) / values.length
    result.push({
      key,
      n: values.length,
      mean,
      sd:
        values.length > 1
          ? Math.sqrt(values.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (values.length - 1))
          : null,
    })
  }
  if (!result.length) throw Error('見出しと数値のみの列が必要です。空欄は集計から除きます。')
  return result
}
export function translationHints(a, b) {
  const result = []
  if (!a.trim() || !b.trim()) return result
  const nums = (s) => {
    const found = new Set()
    const re =
      /(?<![\d.])[-+]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?(?:\s*%)?/gu
    for (const [raw] of normalize(s).matchAll(re)) {
      const cleaned = raw
        .replace(/[,\s]/g, '')
        .replace(/^\+/, '')
        .replace(/^(-?)\./, (_, sign) => sign + '0.')
      found.add(cleaned)
    }
    return found
  }
  const x = nums(a),
    y = nums(b)
  const reportMissing = (from, to, label) => {
    const missing = [...from].filter((n) => !to.has(n))
    if (missing.length)
      result.push(
        label +
          'だけにある数値　' +
          missing.slice(0, 20).join('、') +
          (missing.length > 20 ? ' ほか' + (missing.length - 20) + '件' : ''),
      )
  }
  reportMissing(x, y, '日本語')
  reportMissing(y, x, '英語')
  for (const [name, rx] of [
    [
      '否定',
      /ない|なかった|認めず|出来ず|みられず|有意差なし|有意でなく|非有意|\b(no|not|without|never|neither|didn.t|nonsignificant)\b/i,
    ],
    ['増加', /増加|上昇|増え|\b(increas\w*|higher|greater)\b/i],
    ['減少', /減少|低下|減っ|\b(decreas\w*|lower|less|reduc\w*)\b/i],
    ['不確実性', /可能性|示唆|かもしれ|\b(may|might|could|suggest\w*)\b/i],
  ])
    if (rx.test(a) !== rx.test(b))
      result.push(name + 'を表す語が' + (rx.test(a) ? '日本語' : '英語') + 'だけにあります。')
  return result
}

// Suggestions only. Values must be checked against the original analysis before registration.
const common = [
  ['参加者数', '参加者,participants,participant,sample size,subjects,被験者,実験参加者', '名'],
  ['平均移動時間', '移動時間,mean movement time,movement time,MT', 'ms'],
  ['平均反応時間', '反応時間,mean reaction time,reaction time,RT', 'ms'],
  ['平均回答時間', '回答時間,mean response time,response time', 'ms'],
  ['エラー率', '誤答率,error rate,ER', '%'],
  ['正答率', 'accuracy,correct answer rate', '%'],
  ['成功率', 'success rate', '%'],
  ['通過率', '合格率,pass rate', '%'],
].map(([label, aliases, unit]) => ({ label, aliases, unit }))
export function suggestMetrics(documents, metrics = []) {
  const fieldNames = (m) =>
    [m.label, ...m.aliases.split(/[,、;|]/)].map((s) => normalize(s).toLowerCase()).filter(Boolean)
  const saved = new Set(metrics.flatMap(fieldNames))
  const groups = common
    .filter((m) => !fieldNames(m).some((s) => saved.has(s)))
    .map((m) => ({ metric: m, patterns: metricRegex(m), values: new Map() }))
  if (!groups.length) return []
  for (const doc of documents) {
    if (doc.kind === '参考文献') continue
    for (const row of getlines(doc)) {
      if (!/\d/u.test(row.text)) continue
      for (const { metric, patterns, values } of groups)
        for (const rx of patterns) {
          for (const match of row.text.matchAll(rx)) {
            const number = Number(match[1].replaceAll(',', ''))
            if (!match[2] && metric.unit !== '名') continue
            const v = unitValue(number, match[2] || '', metric.unit)
            if (
              v === null ||
              !Number.isFinite(v) ||
              v < 0 ||
              (metric.unit === '名' && (!Number.isInteger(v) || !v)) ||
              (metric.unit === '%' && v > 100)
            )
              continue
            const key = Number(v.toPrecision(12))
            if (values.has(key)) {
              values.get(key).count++
              continue
            }
            if (values.size >= 30) continue
            const source = doc.name + ' ・ ' + row.line + '行目'
            values.set(key, { value: key, source, quote: match[0], count: 1 })
          }
        }
    }
  }
  return groups
    .filter((g) => g.values.size)
    .map((g) => ({ metric: g.metric, options: Array.from(g.values.values()) }))
}
export function parseReviews(text, existing = []) {
  const parsed = Papa.parse(text.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (x) => x.trim(),
  })
  if (
    parsed.errors.length ||
    !parsed.data.length ||
    parsed.data.length > 1000 ||
    !['研究', '査読者', 'コメント', '回答', '修正箇所', '状態'].every((k) =>
      parsed.meta.fields?.includes(k),
    )
  )
    throw Error('Research OSの「査読対応」で書き出したCSVを指定してください。最大1,000件です。')
  const key = (x) =>
    JSON.stringify([x.project || '', x.reviewer || '', x.comment, x.response, x.location, x.done])
  const used = new Set(existing.map(key)),
    rows = []
  for (const [i, r] of parsed.data.entries()) {
    if (!r['コメント']?.trim() || !['未対応', '修正中', '確認待ち', '完了'].includes(r['状態']))
      throw Error(i + 1 + '件目のコメントと状態を確認してください。')
    const item = {
      id: uid(),
      project: r['研究'],
      reviewer: r['査読者'],
      comment: r['コメント'],
      response: r['回答'],
      location: r['修正箇所'],
      anchor: '',
      done: r['状態'] === '完了',
    }
    if (used.has(key(item))) continue
    used.add(key(item))
    rows.push(item)
  }
  if (!rows.length) throw Error('すべて登録済みです。')
  return rows
}
