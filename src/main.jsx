import {
  Shortcuts,
  useFinder,
  useEditing,
  Boundary,
  Workspace,
  Dialog,
  Btn,
  Tag,
  Heading,
  Field,
  Section,
  Blank,
  Switches,
  SearchBox,
  FileBtn,
  useApp,
  form,
  required,
} from './ui'
import { ReceiveMaterial } from './receive'
import { useState, useEffect, useMemo, useRef, useEffectEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { uid, localDay, download, csv, textOf, replaceBy } from './data'
import './app.css'
import {
  ScanSearch,
  FolderOpen,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ListChecks,
  FileText,
  ListFilter,
  Files,
  Database,
  MessageSquare,
  Plus,
  Download,
  Pencil,
  Trash2,
  Check,
  CheckCircle2,
  AlertTriangle,
  FileUp,
  Globe2,
  RotateCcw,
  FlaskConical,
} from 'lucide-react'
import {
  demo,
  empty,
  validate,
  kinds,
  origins,
  template,
  currentFolder,
  folders,
  saveFolder,
  switchFolder,
  parseMetrics,
  parseReviews,
  suggestMetrics,
  aggregate,
  analyze,
  translationHints,
} from './model'
import { docs, readDocument } from './reader'
const nav = [
  ['issues', 'チェック', ScanSearch],
  ['documents', '資料', Files],
  ['metrics', '基準値', Database],
  ['bilingual', '日英比較', Globe2],
  ['reviews', '査読対応', MessageSquare],
]
const guide = [
  [
    '論文ごとに資料を登録',
    '画面上部で原稿セットを切り替えます。PDF、Word、PowerPoint、LaTeX、BibTeXなどをテキストにして登録します。図の見出し・レイアウトによっては読み取りが不完全です。',
  ],
  [
    '基準値を追加',
    '分析結果と名称・別名・単位・許容差・出典を対応付けます。集計前の数値CSVから平均値等を登録することもできます。',
  ],
  [
    '候補から原文へ',
    '候補を選択して、該当行と出典を確認します。修正はアプリ内のテキストだけに反映されるため、提出元のファイルにも反映してください。',
  ],
  [
    '確認を記録',
    '対応内容や除外理由を記録します。資料に変更があれば再計算します。査読対応や日英比較も併せて利用できます。',
  ],
]
const privacy = '照合は端末内で行います。機械的な候補の抽出には見落としや誤検出があります。'
const types = {
  documents: '資料',
  metrics: '基準値',
  reviews: '査読コメント',
  resolutions: '確認記録',
}
function Evidence({ item }) {
  const box = useRef(null)
  useEffect(() => {
    if (!box.current) return
    const hit = box.current.querySelector('mark')
    box.current.scrollTop = hit ? Math.max(0, hit.offsetTop - box.current.clientHeight / 3) : 0
  }, [item.id])
  const { text, span } = item
  return (
    <div className="evidence" ref={box} tabIndex={0} role="region" aria-label="該当する記述">
      {span ? (
        <>
          {text.slice(0, span[0])}
          <mark>{text.slice(...span)}</mark>
          {text.slice(span[1])}
        </>
      ) : (
        text || '記載なし'
      )}
    </div>
  )
}
function Values({ values, edit }) {
  return (
    <div className="value-check">
      <div className="values">
        <div>
          <small>原稿の記載</small>
          <b>{values.actual}</b>
        </div>
        <ArrowRight size={18} aria-hidden />
        <button onClick={edit} title="基準値を編集">
          <small>
            基準値 <Pencil size={13} />
          </small>
          <b>{values.expected}</b>
        </button>
      </div>
      <div className="between delta-line">
        {values.delta === null ? (
          <strong>単位を確認してください</strong>
        ) : (
          <span>
            記載 − 基準　<strong>{values.delta}</strong>
          </span>
        )}
        <span>許容差 {values.tolerance}</span>
      </div>
    </div>
  )
}
function MatchGraphic({ good, all }) {
  return (
    <svg className="match-graphic" viewBox="0 0 54 54" width={52} height={52} fill="none" aria-hidden>
      <circle cx="27" cy="27" r="22" stroke="currentColor" strokeOpacity=".16" strokeWidth="5" />
      <circle
        cx="27"
        cy="27"
        r="22"
        transform="rotate(-90 27 27)"
        pathLength="100"
        stroke="currentColor"
        strokeLinecap="round"
        strokeDasharray={(all ? (100 * good) / all : 0) + ' 100'}
        strokeWidth="5"
      />
      <path
        d="m19 27 5 5 10-11"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}
function SourcePage({ doc, line }) {
  if (
    !doc ||
    typeof doc.sourceRecord !== 'string' ||
    !document.querySelector('meta[name="research-session"]')
  )
    return null
  const page =
    line && Array.isArray(doc.pageStarts)
      ? doc.pageStarts.filter((n) => Number.isSafeInteger(n) && n > 0 && n <= line).length
      : 0
  return (
    <a
      className="link"
      href={'/#material=' + encodeURIComponent(doc.sourceRecord) + '&page=' + (page || 1)}
      rel="noopener noreferrer"
      target="_blank"
    >
      {page ? '原本の' + page + 'ページを開く' : 'このMacの原本を開く'} ↗
    </a>
  )
}
function App() {
  const { data: d, set, notify, go } = useApp()
  const [mode, setMode] = useState('')
  const here = currentFolder(d)
  const linkToSet = useEffectEvent(() => {
    const query = new URLSearchParams(location.hash.slice(1))
    const id = query.get('set')
    if (!id || !document.querySelector('meta[name="research-session"]')) return
    if (!folders(d).some((row) => row.id === id)) {
      notify('リンク先の原稿セットが見つかりません。', true)
      return
    }
    if (here.id !== id) {
      if (mode || hasDraft.current || document.querySelector('dialog[open]')) {
        notify('入力中の原稿はそのままです。編集を終えてから原稿セットを切り替えてください。', true)
        return
      }
      set(switchFolder(d, id), false)
      go('issues')
    }
    query.delete('set')
    history.replaceState(
      null,
      '',
      location.pathname + location.search + (query.size ? '#' + query.toString() : ''),
    )
  })
  useEffect(() => {
    const open = () => linkToSet()
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])
  const hasDraft = useRef(false)
  const leaveComparison = () =>
    !hasDraft.current ||
    confirm('日英比較に手入力した内容があります。破棄して別の原稿セットを開きますか？')
  const move = (id, drop = false) => {
    if (!leaveComparison()) return
    set(switchFolder(d, id, drop))
    setMode('')
    go('issues')
  }
  return (
    <>
      <div className="between folder-row">
        <div className="row tight grow">
          <label htmlFor="which-folder">
            <FolderOpen size={18} /> <span>原稿セット</span>
          </label>
          <select id="which-folder" value={here.id} onChange={(e) => move(e.target.value)}>
            {folders(d).map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <Btn
            variant="ghost icon"
            aria-label="原稿セットを編集"
            icon={Pencil}
            onClick={() => setMode('rename')}
          />
        </div>
        <Btn variant="small" icon={Plus} onClick={() => setMode('create')}>
          新しいセット
        </Btn>
      </div>
      {mode && (
        <Dialog
          title={mode === 'rename' ? '原稿セットを編集' : '新しい原稿セット'}
          close={() => setMode('')}
          save={mode === 'rename' ? '保存' : '作成して開く'}
          submit={(fd) => {
            if (mode !== 'rename' && !leaveComparison()) return
            const updated = saveFolder(
              d,
              String(fd.get('folder')),
              mode === 'rename' ? mode : fd.get('seed'),
            )
            set(updated)
            setMode('')
            if (mode !== 'rename') go('issues')
            notify('原稿セットを保存しました')
          }}
          extra={
            mode === 'rename' &&
            d.folders?.length > 0 && (
              <Btn
                variant="ghost warning"
                icon={Trash2}
                onClick={() => {
                  if (confirm('「' + here.name + '」の資料・基準値・査読と確認記録を削除しますか？'))
                    move(d.folders[0].id, true)
                }}
              >
                削除
              </Btn>
            )
          }
        >
          <Field label="原稿セット名" hint="このセットの資料、基準値、査読コメントだけを照合します。">
            <input
              name="folder"
              required
              maxLength={100}
              defaultValue={mode === 'rename' ? here.name : ''}
              placeholder="例　手書き入力の論文 ・ 修正第2稿"
            />
          </Field>
          {mode !== 'rename' && (
            <>
              <Field label="引き継ぐ内容">
                <select name="seed">
                  <option value="blank">空の状態で始める</option>
                  <option value="reference">基準値と査読対応をコピー</option>
                  <option value="revision">資料・基準値・査読対応をコピー</option>
                </select>
              </Field>
              <small>
                コピー元は「{here.name}
                」です。チェック候補の確認記録は引き継ぎません。元の資料と記録は残ります。
              </small>
            </>
          )}
        </Dialog>
      )}
      <Inspection key={here.id} hasDraft={hasDraft} />
    </>
  )
}
function Inspection({ hasDraft }) {
  const { data: d, set, notify, page, go } = useApp(),
    [modal, setModal] = useState(null),
    [id, setId] = useState(''),
    [status, setStatus] = useState('open'),
    [type, setType] = useState(''),
    [q, setQ] = useState(''),
    [stats, setStats] = useState(null),
    [target, setTarget] = useState(null),
    [a, setA] = useState(''),
    [b, setB] = useState(''),
    [batch, setBatch] = useState(null),
    [processing, setProcessing] = useState('')
  const [includeRefs, setIncludeRefs] = useState(false)
  const analysis = useMemo(() => analyze(d), [d])
  const { matches, indirect } = analysis
  const issues = includeRefs ? [...analysis.issues, ...indirect] : analysis.issues
  const suggestions = useMemo(() => suggestMetrics(d.documents, d.metrics), [d.documents, d.metrics])
  const conflicts = suggestions.filter((g) => g.options.length > 1)
  const visible = issues.filter(
    (r) =>
      (status === 'all' || !!r.resolution === (status === 'done')) &&
      (!type || type === r.type) &&
      [r.title, r.text, r.detail].join(' ').toLowerCase().includes(q.toLowerCase()),
  )
  const curr = visible.find((x) => x.id === id) || visible[0],
    source = d.documents.find((v) => v.id === curr?.doc)
  const position = visible.indexOf(curr)
  const good = matches.filter((x) => x.ok).length
  const openCount = issues.filter((x) => !x.resolution).length
  const allOpen = () => {
    setQ('')
    setStatus('open')
    setType('')
    setId('')
    requestAnimationFrame(() =>
      document.querySelector('.check-filters')?.scrollIntoView({ block: 'start' }),
    )
  }
  const inspect = (r, fromList = false) => {
    if (!r) return
    setId(r.id)
    requestAnimationFrame(() => {
      const item = document.querySelector('.issue-row[aria-pressed=true]')
      const box = document.querySelector('.inspection-pane')
      if (item && !fromList) {
        const pane = item.closest('.check-left')
        if (pane) {
          const rect = item.getBoundingClientRect(),
            viewport = pane.getBoundingClientRect()
          if (rect.top < viewport.top || rect.bottom > viewport.bottom)
            pane.scrollTop += rect.top - viewport.top - pane.clientHeight * 0.2
        }
      }
      if (box) {
        const small = matchMedia('(max-width: 980px)').matches
        if (small || box.getBoundingClientRect().top > innerHeight * 0.48)
          box.scrollIntoView({ block: 'start' })
        if (small || fromList) box.querySelector('.inspect-status')?.focus({ preventScroll: true })
      }
    })
  }
  const modalDoc = useRef(null)
  const { k, x, line } = modal || {}
  function open(k, x = {}, line = 0, prior = null) {
    setModal({
      k,
      x,
      line,
      prior,
    })
  }
  useEffect(() => {
    if (line && modalDoc.current) {
      const t = modalDoc.current,
        from = t.value
          .split('\n')
          .slice(0, line - 1)
          .reduce((n, s) => n + s.length + 1, 0)
      t.focus()
      t.setSelectionRange(
        from,
        t.value.indexOf('\n', from) < 0 ? t.value.length : t.value.indexOf('\n', from),
      )
      t.scrollTop = (line - 2) * parseFloat(getComputedStyle(t).lineHeight)
    }
  }, [line])
  const many = (key, rows) =>
    set({
      ...d,
      [key]: [...rows, ...d[key]],
    })
  function remove() {
    if (confirm('この項目を削除しますか？')) {
      set({
        ...d,
        [k]: d[k].filter((r) => r.id !== x.id),
      })
      setModal(null)
      notify('削除しました')
    }
  }
  function submit(fd) {
    const obj = {
      ...x,
      ...form(fd),
      id: x.id || uid(),
    }
    if (k === 'metrics') {
      required(obj.label)
      obj.value = Number(obj.value)
      obj.tolerance = Number(obj.tolerance)
      if (!Number.isFinite(obj.value) || !Number.isFinite(obj.tolerance))
        throw Error('有効な数値を入力してください。')
      if (d.metrics.some((m) => m.label === obj.label && m.id !== obj.id))
        throw Error('同名の基準値が登録されています。')
    }
    if (k === 'documents') {
      required(obj.name)
      required(obj.text)
      if (obj.text !== x.text) delete obj.pageStarts
      if (modal.prior) {
        if (fd.get('replace') === 'replace') obj.id = modal.prior.id
        else if (obj.name === modal.prior.name)
          throw Error('別の資料として追加するには資料名を変更してください。')
        delete obj.replace
      }
      if (obj.text.length > 400000) throw Error('40万文字以内に分けてください。')
    }
    if (k === 'reviews') {
      required(obj.comment)
      obj.done = fd.has('done')
    }
    if (k === 'resolutions') {
      required(obj.reason)
      obj.at = localDay()
    }
    set({
      ...d,
      [k]: replaceBy(d[k], obj),
    })
    setModal(null)
    notify(k === 'resolutions' ? '確認を記録しました' : '保存して再チェックしました')
  }
  async function loadDocs(fs, sourceKind = '') {
    if (fs.length > 15) throw Error('15件以内で選択してください。')
    const rows = []
    try {
      for (const f of fs) {
        setProcessing(f.name)
        const text = await readDocument(f, (i, n) => setProcessing(f.name + ' ' + i + ' / ' + n))
        if (text.length > 400000) throw Error(f.name + ' は40万文字以内に分けてください。')
        rows.push({
          id: uid(),
          text,
          name: f.name,
          kind:
            sourceKind === 'slides'
              ? '発表資料'
              : /\.bib$/i.test(f.name) || /^\s*@[a-z]+\s*[{(]\s*[^\s,]+,/iu.test(text)
                ? '参考文献'
                : /\.pptx$|slide|発表/i.test(f.name)
                  ? '発表資料'
                  : /訳|english|_en\b/i.test(f.name)
                    ? '翻訳版'
                    : '論文本文',
        })
      }
      if (rows.length === 1) {
        const candidates = d.documents.filter((doc) => doc.name === rows[0].name)
        if (candidates.length === 1)
          open(
            'documents',
            {
              ...rows[0],
              kind: candidates[0].kind,
            },
            0,
            candidates[0],
          )
        else open('documents', rows[0])
      } else
        setBatch({
          kind: 'documents',
          rows,
        })
    } finally {
      setProcessing('')
    }
  }
  const input = (
    <FileBtn variant="primary" icon={FileUp} multiple accept={docs + ',.bib'} onFile={loadDocs}>
      資料を開く
    </FileBtn>
  )
  const add = (k) => (
    <Btn variant="primary" icon={Plus} onClick={() => open(k)}>
      {types[k]}を追加
    </Btn>
  )
  const share = () =>
    csv('check-' + localDay() + '.csv', [
      ['種類', '優先度', '候補', '詳細', '資料', '行', '抜粋', '照合元', '確認記録', '日付'],
      ...visible.map((i) => [
        i.type,
        i.level,
        i.title,
        i.detail,
        d.documents.find((x) => x.id === i.doc)?.name,
        i.line || '',
        i.text,
        i.other,
        i.resolution?.reason,
        i.resolution?.at,
      ]),
    ])
  function loadMetrics(text) {
    const rows = parseMetrics(text),
      labels = new Set(d.metrics.map((m) => m.label))
    for (const r of rows) {
      if (labels.has(r.label))
        throw Error(
          '「' +
            r.label +
            '」は重複しています。CSVの指標名を変更するか、既存の基準値を編集してください。',
        )
      labels.add(r.label)
    }
    setBatch({
      kind: 'metrics',
      rows,
    })
  }
  const hints = useMemo(() => translationHints(a, b), [a, b])
  const originals = d.documents.filter((doc) => doc.kind === '論文本文' && doc.text.trim())
  const translations = d.documents.filter((doc) => doc.kind === '翻訳版' && doc.text.trim())
  const pair = originals.length === 1 && translations.length === 1
  const docFor = (value) => (value ? d.documents.find((doc) => doc.text === value) : null)
  const isDraft = (value) => !!value.trim() && !docFor(value)
  const dirty = isDraft(a) || isDraft(b)
  useEditing(dirty, '日英比較に手入力した内容があります。')
  useEffect(() => {
    hasDraft.current = dirty
    return () => {
      hasDraft.current = false
    }
  }, [dirty, hasDraft])
  function revealComparison() {
    requestAnimationFrame(() => {
      const region = document.getElementById('translation-result')
      if (region && region.getBoundingClientRect().bottom > innerHeight - 95)
        region.scrollIntoView({ block: 'nearest' })
    })
  }
  const compareInput = (label, val, change, kind) => (
    <Section
      title={label}
      className="stack compact lang-card"
      actions={<small>{val.length.toLocaleString('ja-JP')}文字</small>}
    >
      <select
        value={docFor(val)?.id || ''}
        aria-label={label + 'の資料'}
        onChange={(e) => {
          if (isDraft(val) && !confirm(label + 'に手入力した内容を登録資料で置き換えますか？')) return
          const doc = d.documents.find((x) => x.id === e.target.value)
          if (doc) change(doc.text)
        }}
      >
        <option value="" disabled>
          {isDraft(val) ? '手入力・編集中' : '登録資料から本文を反映'}
        </option>
        {[...d.documents]
          .sort((x, y) => Number(y.kind === kind) - Number(x.kind === kind))
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.name} ・ {x.kind}
            </option>
          ))}
      </select>
      <textarea
        aria-label={label}
        lang={label === '日本語' ? 'ja' : 'en'}
        rows={8}
        placeholder={
          label === '日本語'
            ? '日本語の段落を貼り付けてください'
            : '対応する英語の段落を貼り付けてください'
        }
        value={val}
        onChange={(e) => change(e.target.value)}
      />
    </Section>
  )
  useFinder(() => [
    ...d.documents.map((r) => ({
      label: r.name,
      type: '資料',
      action: () => open('documents', r),
    })),
    ...d.metrics.map((r) => ({
      label: r.label,
      type: '基準値',
      text: r.aliases,
      action: () => open('metrics', r),
    })),
    ...issues.map((r) => ({
      label: r.title,
      type: r.type,
      text: r.text,
      action: () => {
        setId(r.id)
        setType('')
        setQ('')
        setStatus('all')
        go('issues')
        inspect(r)
      },
    })),
  ])
  return (
    <>
      <ReceiveMaterial
        action="内容を確認"
        context={'「' + currentFolder(d).name + '」に追加する前に、本文と資料の種類を確認できます。'}
        receive={async (file, source) => {
          await loadDocs([file], source.kind)
        }}
      />
      <Shortcuts
        title="登録資料"
        icon={Files}
        items={d.documents
          .slice(0, 4)
          .map((x) => ({ label: x.name, action: () => open('documents', x) }))}
        more={() => go('documents')}
      />
      {processing && (
        <div className="notice" role="status">
          {processing}　読み込み中
        </div>
      )}
      {page === 'issues' && (
        <>
          <Heading
            title="提出前チェック"
            note="数値・参照・引用・査読対応を照合し、確認したい箇所を抽出します。"
          >
            <Btn icon={Download} disabled={!visible.length} onClick={share}>
              表示分をCSV
            </Btn>
            {input}
          </Heading>
          <div className="stack">
            {!d.documents.length ? (
              <Section>
                <Blank
                  welcome
                  title="論文やスライドを追加しましょう"
                  note="資料を登録後、比較したい基準値を入力します。"
                >
                  <Btn onClick={() => open('documents')}>本文を貼り付ける</Btn>
                </Blank>
              </Section>
            ) : (
              <>
                <div className="check-summary">
                  <button
                    className="panel waiting"
                    title="絞り込みを解除して未確認を表示"
                    onClick={allOpen}
                  >
                    <span className="summary-icon">
                      <ListChecks size={26} />
                    </span>
                    <span>
                      <span>未確認の候補</span>
                      <b>
                        {openCount}
                        <small> 件</small>
                      </b>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                  <button
                    className="panel matching"
                    onClick={() => go('metrics')}
                    title="数値の照合を開く"
                  >
                    <MatchGraphic good={good} all={matches.length} />
                    <span>
                      <span>数値の一致</span>
                      <b>
                        {matches.length ? (
                          <>
                            {good}
                            <small> / {matches.length}</small>
                          </>
                        ) : (
                          '—'
                        )}
                      </b>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                  <button
                    className="panel registered"
                    onClick={() => go('documents')}
                    title="登録した資料を開く"
                  >
                    <span className="summary-icon">
                      <Files size={24} />
                    </span>
                    <span>
                      <span>登録資料</span>
                      <b>
                        {d.documents.length}
                        <small> 件</small>
                      </b>
                    </span>
                    <ChevronRight size={16} />
                  </button>
                </div>
                {indirect.length > 0 && (
                  <div className="external-cites">
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={includeRefs}
                        onChange={(e) => {
                          setIncludeRefs(e.target.checked)
                          allOpen()
                        }}
                      />
                      引用元などの図表参照も表示（{indirect.length}件）
                    </label>
                    <small>
                      発表資料や補足資料にある出典付きの参照などを分けました。オンにすると確認とCSV出力の対象に含まれます。
                    </small>
                  </div>
                )}
                {(!d.metrics.length || conflicts.length > 0) && (
                  <div className="notice between">
                    <span>
                      {conflicts.length
                        ? '異なる値を検出　' +
                          conflicts.map((x) => x.metric.label).join('、') +
                          '。基準にする値を確認してください。'
                        : suggestions.length
                          ? '資料から ' +
                            suggestions.length +
                            ' 指標の候補を抽出しました。基準にする値を選べます。'
                          : '数値の照合には基準値と別名を登録します。'}
                    </span>
                    <Btn onClick={() => go('metrics')}>基準値へ</Btn>
                  </div>
                )}
                <div className="between check-filters">
                  <div className="row grow">
                    <SearchBox value={q} set={setQ} placeholder="指摘・原文を検索" />
                    <select
                      value={type}
                      aria-label="種類を絞り込み"
                      onChange={(e) => setType(e.target.value)}
                    >
                      <option value="">全種類</option>
                      {['数値', '参照', '引用', '統計', 'データ由来', '査読', '下書き'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                  <Switches
                    value={status}
                    set={setStatus}
                    items={[
                      ['open', '未確認'],
                      ['done', '確認済み'],
                      ['all', 'すべて'],
                    ]}
                  />
                </div>
                {curr ? (
                  <div className="check-grid">
                    <div className="stack compact check-left" aria-label="チェック候補" role="group">
                      {visible.map((r) => (
                        <button
                          className="issue-row"
                          key={r.id}
                          aria-pressed={curr.id === r.id}
                          onClick={() => inspect(r, true)}
                        >
                          {r.resolution ? (
                            <CheckCircle2 size={19} className="green" />
                          ) : (
                            <AlertTriangle size={18} className={r.level === '確認' ? 'amber' : 'red'} />
                          )}
                          <div className="grow stack compact">
                            <b>{r.title}</b>
                            <div className="row tight">
                              <Tag tone={r.resolution ? 'green' : 'gray'}>{r.type}</Tag>
                              <small>
                                {d.documents.find((x) => x.id === r.doc)?.name || '登録情報'}{' '}
                                {r.line ? '・ ' + r.line + '行目' : ''}
                              </small>
                            </div>
                          </div>
                          <ChevronRight size={16} className="issue-next" />
                        </button>
                      ))}
                    </div>
                    <div className="panel sticky stack inspection-pane">
                      <div className="between pane-controls">
                        <div>
                          <Btn
                            variant="ghost small back-to-list"
                            icon={ListFilter}
                            onClick={() => {
                              const row = document.querySelector('.issue-row[aria-pressed=true]')
                              row?.focus({ preventScroll: true })
                              row?.scrollIntoView({ block: 'center' })
                            }}
                          >
                            候補一覧
                          </Btn>
                          <span className="inspect-status" tabIndex={-1} aria-live="polite">
                            {position + 1} / {visible.length} 件
                          </span>
                        </div>
                        <div className="row tight">
                          <Btn
                            variant="icon"
                            icon={ChevronLeft}
                            aria-label="前の候補"
                            title="前の候補"
                            disabled={position <= 0}
                            onClick={() => inspect(visible[position - 1])}
                          />
                          <Btn
                            variant="icon"
                            icon={ChevronRight}
                            aria-label="次の候補"
                            title="次の候補"
                            disabled={position === visible.length - 1}
                            onClick={() => inspect(visible[position + 1])}
                          />
                        </div>
                      </div>
                      <div className="between">
                        <h2 className="grow">{curr.title}</h2>
                        <Tag tone={curr.resolution ? 'green' : curr.level === '確認' ? 'amber' : 'red'}>
                          {curr.resolution ? '確認済み' : curr.level}
                        </Tag>
                      </div>
                      {curr.comparison ? (
                        <Values
                          values={curr.comparison}
                          edit={() =>
                            open(
                              'metrics',
                              d.metrics.find((m) => m.id === curr.comparison.metric),
                            )
                          }
                        />
                      ) : (
                        <p className="issue-detail">{curr.detail}</p>
                      )}
                      <div className="stack compact">
                        <small className="row tight">
                          <FileText size={15} />
                          {source?.name || '関連情報'} {curr.line ? curr.line + '行目' : ''}
                        </small>
                        <SourcePage doc={source} line={curr.line} />
                        <Evidence item={curr} />
                        {curr.other && <small>照合元　{curr.other}</small>}
                      </div>
                      {curr.resolution && (
                        <div className="notice green">
                          <b>{curr.resolution.at}</b>
                          <p>{curr.resolution.reason}</p>
                        </div>
                      )}
                      <div className="row inspect-actions">
                        {source ? (
                          <Btn icon={Pencil} onClick={() => open('documents', source, curr.line)}>
                            原文を編集
                          </Btn>
                        ) : (
                          <Btn onClick={() => go(curr.type === '査読' ? 'reviews' : 'metrics')}>
                            登録内容を確認
                          </Btn>
                        )}
                        {curr.resolution ? (
                          <Btn
                            icon={RotateCcw}
                            onClick={() =>
                              set({
                                ...d,
                                resolutions: d.resolutions.filter((v) => v.id !== curr.id),
                              })
                            }
                          >
                            未確認に戻す
                          </Btn>
                        ) : (
                          <Btn
                            variant="primary"
                            icon={Check}
                            onClick={() =>
                              open('resolutions', {
                                id: curr.id,
                              })
                            }
                          >
                            確認を記録
                          </Btn>
                        )}
                      </div>
                      <small>
                        元ファイルは変更しません。抽出したテキストと実際の提出物を照らし合わせてください。
                      </small>
                    </div>
                  </div>
                ) : (
                  <Section>
                    <Blank
                      icon={CheckCircle2}
                      title={
                        type || q
                          ? '条件に合う候補がありません'
                          : status === 'open'
                            ? '未確認の候補はありません'
                            : '表示対象の候補はありません'
                      }
                      note="見落としがない保証ではありません。基準値や図表を原本でも確認してください。"
                    >
                      {(type || q) && (
                        <Btn
                          onClick={() => {
                            setQ('')
                            setType('')
                          }}
                        >
                          条件をリセット
                        </Btn>
                      )}
                    </Blank>
                  </Section>
                )}
              </>
            )}
          </div>
        </>
      )}
      {page === 'documents' && (
        <>
          <Heading title="資料" note="PDF、DOCX、PPTX、LaTeX、BibTeX、テキストを登録できます。">
            <Btn onClick={() => open('documents')} icon={Plus}>
              貼り付ける
            </Btn>
            {input}
          </Heading>
          <div className="stack">
            <p className="notice">
              図の中の文字・画像のみのPDFは対象外です。原本と異なる順に抽出されることがあります。
            </p>
            <div className="cards">
              {d.documents.map((x) => (
                <Section key={x.id} className="stack doc-card">
                  <div className="between">
                    <div className="row tight">
                      <FileText size={22} />
                      <Tag>{x.kind}</Tag>
                    </div>
                    <small>{x.text.length.toLocaleString()}字</small>
                  </div>
                  <h3>{x.name}</h3>
                  <SourcePage doc={x} />
                  <p className="pre muted">
                    {x.text.slice(0, 140)}
                    {x.text.length > 140 ? '…' : ''}
                  </p>
                  <div className="between">
                    <Btn icon={Pencil} onClick={() => open('documents', x)}>
                      編集
                    </Btn>
                    <Btn
                      icon={Download}
                      variant="ghost"
                      onClick={() => download(x.name + '.txt', x.text)}
                    >
                      本文を保存
                    </Btn>
                  </div>
                </Section>
              ))}
            </div>
          </div>
        </>
      )}
      {page === 'metrics' && (
        <>
          <Heading
            title="数値の照合"
            note="分析結果と本文、翻訳、スライドの数値を同じ基準で確認します。"
          >
            {add('metrics')}
          </Heading>
          <div className="stack">
            <Section className="stack compact">
              <div className="row">
                <Btn icon={Download} onClick={() => download('metrics.csv', '\uFEFF' + template)}>
                  CSV見本
                </Btn>
                <FileBtn accept=".csv,.tsv" onFile={async (f) => loadMetrics(await textOf(f, 2))}>
                  基準値CSV
                </FileBtn>
                <FileBtn
                  icon={FlaskConical}
                  accept=".csv,.tsv"
                  onFile={async (f) => {
                    setStats(aggregate(await textOf(f, 8)))
                    setTarget(f.name)
                  }}
                >
                  生データCSVを集計
                </FileBtn>
              </div>
              <small>
                生データの集計は空欄を除外。抽出された数値列の件数、平均、標本標準偏差を確認し、登録する値を選べます。
              </small>
            </Section>
            {!!suggestions.length && (
              <Section title="資料から見つけた基準値の候補" className="stack compact">
                <small>
                  同じ単位に換算し、値ごとに最初の記載箇所を表示します。条件の違いもあるので、分析元と照らし合わせて選んでください。
                </small>
                <div className="list">
                  {suggestions.map(({ metric, options }) => (
                    <article key={metric.label} className="stack compact">
                      <div className="row">
                        <h3>{metric.label}</h3>
                        {options.length > 1 && <Tag tone="amber">複数の値</Tag>}
                      </div>
                      {options.map((o) => (
                        <div className="between" key={o.value}>
                          <div className="grow">
                            <b>{o.quote}</b>
                            <div>
                              <small>
                                {o.source} {o.count > 1 ? ' ほか' + (o.count - 1) + '箇所' : ''}
                              </small>
                            </div>
                          </div>
                          <Btn
                            onClick={() =>
                              open('metrics', {
                                ...metric,
                                value: o.value,
                                source: o.source,
                                origin: '未確認',
                              })
                            }
                          >
                            {o.value}
                            {metric.unit} を確認
                          </Btn>
                        </div>
                      ))}
                    </article>
                  ))}
                </div>
              </Section>
            )}
            {d.metrics.length
              ? d.metrics.map((m) => (
                  <Section
                    key={m.id}
                    title={m.label}
                    actions={
                      <Btn icon={Pencil} onClick={() => open('metrics', m)}>
                        編集
                      </Btn>
                    }
                  >
                    <div className="row">
                      <strong>
                        {m.value}
                        {m.unit} ± {m.tolerance}
                        {m.unit}
                      </strong>
                      <Tag tone={['実測', '集計・変換'].includes(m.origin) ? 'green' : 'amber'}>
                        {m.origin}
                      </Tag>
                      <small>{m.source}</small>
                    </div>
                    <div
                      className="scroller"
                      tabIndex={0}
                      role="region"
                      aria-label={m.label + 'の照合結果'}
                    >
                      <table>
                        <thead>
                          <tr>
                            <th>資料</th>
                            <th>検出値</th>
                            <th>照合</th>
                          </tr>
                        </thead>
                        <tbody>
                          {d.documents
                            .filter((x) => x.kind !== '参考文献')
                            .map((doc) => {
                              const items = matches.filter((t) => t.doc === doc.id && t.metric === m.id)
                              return (
                                <tr key={doc.id}>
                                  <td>{doc.name}</td>
                                  <td>
                                    {items.slice(0, 15).map((t, j) => (
                                      <Btn
                                        key={j}
                                        variant="ghost small"
                                        onClick={() => open('documents', doc, t.line)}
                                      >
                                        {t.actual}（{t.line}行）
                                      </Btn>
                                    ))}
                                    {items.length > 15 ? 'ほか' + (items.length - 15) + '件' : ''}
                                  </td>
                                  <td>
                                    <Tag
                                      tone={
                                        !items.length
                                          ? 'gray'
                                          : items.every((t) => t.ok)
                                            ? 'green'
                                            : 'red'
                                      }
                                    >
                                      {!items.length
                                        ? '未検出'
                                        : items.every((t) => t.ok)
                                          ? '一致'
                                          : '要確認'}
                                    </Tag>
                                  </td>
                                </tr>
                              )
                            })}
                        </tbody>
                      </table>
                    </div>
                  </Section>
                ))
              : !suggestions.length && (
                  <Blank
                    title="比較の基準を登録してください"
                    note="例えば「参加者数」「24」「名」と、英語の別名「participants」を入力します。"
                  />
                )}
          </div>
        </>
      )}
      {page === 'bilingual' && (
        <>
          <Heading
            title="日英の段落を比較"
            note="同じ箇所を並べて、数値や否定、増減表現の違いを確認します。"
          >
            {a.trim() && b.trim() && (
              <Btn
                variant="soft"
                icon={ScanSearch}
                onClick={() =>
                  document.getElementById('translation-result')?.scrollIntoView({ block: 'center' })
                }
              >
                違いを確認 ・ {hints.length}件
              </Btn>
            )}
            {(a || b) && (
              <Btn
                icon={RotateCcw}
                onClick={() => {
                  if (dirty && !confirm('手入力した内容を含む、日英比較の入力をクリアしますか？')) return
                  setA('')
                  setB('')
                }}
              >
                入力をクリア
              </Btn>
            )}
          </Heading>
          <div className="stack">
            {!a && !b && pair && (
              <div className="compare-pair">
                <div className="row nowrap grow">
                  <Globe2 size={24} />
                  <div>
                    <small>この原稿セットにある本文と翻訳版</small>
                    <strong>
                      {originals[0].name}　×　{translations[0].name}
                    </strong>
                  </div>
                </div>
                <Btn
                  variant="primary"
                  icon={Files}
                  onClick={() => {
                    setA(originals[0].text)
                    setB(translations[0].text)
                    revealComparison()
                  }}
                >
                  2件を並べて比較
                </Btn>
              </div>
            )}
            <div className="grid2">
              {compareInput('日本語', a, setA, '論文本文')}
              {compareInput('英語', b, setB, '翻訳版')}
            </div>
            <Section
              id="translation-result"
              title="確認の手がかり"
              actions={
                a.trim() && b.trim() ? (
                  <Tag tone={hints.length ? 'amber' : 'gray'}>{hints.length}件</Tag>
                ) : null
              }
            >
              {!a.trim() || !b.trim() ? (
                <p className="muted">
                  両方の文章を入力すると、ここに違いが表示されます。入力内容は保存しません。
                </p>
              ) : (
                <div className="stack compact">
                  {hints.length ? (
                    hints.map((h) => (
                      <p className="notice amber" key={h}>
                        {h}
                      </p>
                    ))
                  ) : (
                    <p>対象となる語の違いは検出されませんでした。</p>
                  )}
                  <small>
                    語句と数値の出現を比較しています。図番号なども含み、単位換算や意味の一致は判定しません。入力内容は保存しません。
                  </small>
                </div>
              )}
            </Section>
          </div>
        </>
      )}
      {page === 'reviews' && (
        <>
          <Heading title="査読対応" note="修正した語句が論文本文に残っているかを再チェックします。">
            <FileBtn
              accept=".csv,.tsv"
              onFile={async (f) =>
                setBatch({
                  kind: 'reviews',
                  rows: parseReviews(await textOf(f, 4), d.reviews),
                })
              }
            >
              Research OSのCSV
            </FileBtn>
            {add('reviews')}
          </Heading>
          <Section>
            <div className="list">
              {d.reviews.map((r) => (
                <article key={r.id} className="stack compact">
                  <div className="between">
                    <Tag tone={r.done ? 'green' : 'amber'}>{r.done ? '対応済み' : '未完了'}</Tag>
                    <Btn onClick={() => open('reviews', r)}>編集</Btn>
                  </div>
                  {(r.project || r.reviewer) && (
                    <small>{[r.project, r.reviewer].filter(Boolean).join('　・　')}</small>
                  )}
                  <h3>{r.comment}</h3>
                  <p className="pre">{r.response}</p>
                  <small>
                    {r.location}　検索する語句　{r.anchor || '未設定'}
                  </small>
                </article>
              ))}
              {!d.reviews.length && <Blank title="指摘を登録してください" />}
            </div>
          </Section>
        </>
      )}
      {modal && (
        <Dialog
          wide={k === 'documents'}
          title={
            modal.prior
              ? '資料の更新を確認'
              : types[k] +
                (k === 'resolutions' ? '' : d[k].some((r) => r.id === x.id) ? 'を編集' : 'を追加')
          }
          close={() => setModal(null)}
          submit={submit}
          extra={
            k !== 'resolutions' &&
            d[k].some((r) => r.id === x.id) && (
              <Btn variant="ghost warning" icon={Trash2} onClick={remove}>
                削除
              </Btn>
            )
          }
        >
          {k === 'documents' && (
            <>
              {modal.prior && (
                <div className="notice stack compact">
                  <b>同名の資料があります</b>
                  <p>
                    前回 {modal.prior.text.length.toLocaleString()} 字　→　今回{' '}
                    {x.text.length.toLocaleString()} 字
                  </p>
                  <Field label="登録方法">
                    <select name="replace" defaultValue="replace">
                      <option value="replace">既存の資料を新しい内容に更新</option>
                      <option value="add">資料名を変えて別の資料として追加</option>
                    </select>
                  </Field>
                </div>
              )}
              <div className="grid2">
                <Field label="資料名">
                  <input name="name" required defaultValue={x.name} />
                </Field>
                <Field label="種類">
                  <select name="kind" defaultValue={x.kind}>
                    {kinds.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field
                label={'本文' + (line ? ' ・ ' + line + '行目' : '')}
                hint="このアプリ内のコピーだけを変更します。"
              >
                <textarea
                  className="ref-text"
                  ref={modalDoc}
                  name="text"
                  defaultValue={x.text}
                  maxLength={400000}
                  required
                />
              </Field>
            </>
          )}
          {k === 'metrics' && (
            <>
              <Field label="指標名">
                <input name="label" required defaultValue={x.label} placeholder="例　平均移動時間" />
              </Field>
              <Field label="別名（カンマ区切り）">
                <input name="aliases" defaultValue={x.aliases} placeholder="MT,mean movement time" />
              </Field>
              <div className="grid3">
                <Field label="基準値">
                  <input required type="number" step="any" name="value" defaultValue={x.value} />
                </Field>
                <Field label="単位">
                  <input name="unit" defaultValue={x.unit} placeholder="ms" />
                </Field>
                <Field label="許容差 ±">
                  <input
                    required
                    name="tolerance"
                    type="number"
                    min="0"
                    step="any"
                    defaultValue={x.tolerance ?? 0}
                  />
                </Field>
              </div>
              <Field label="データの由来">
                <select name="origin" defaultValue={x.origin || '未確認'}>
                  {origins.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </Field>
              <Field label="照合元のファイル名・列・分析条件">
                <input name="source" defaultValue={x.source} />
              </Field>
            </>
          )}
          {k === 'reviews' && (
            <>
              <Field label="指摘">
                <textarea name="comment" defaultValue={x.comment} required />
              </Field>
              <Field label="回答">
                <textarea name="response" defaultValue={x.response} />
              </Field>
              <Field label="修正箇所">
                <input name="location" defaultValue={x.location} />
              </Field>
              <Field label="論文本文で検索する語句">
                <input name="anchor" defaultValue={x.anchor} />
              </Field>
              <label className="check">
                <input type="checkbox" name="done" defaultChecked={x.done} />
                対応済み
              </label>
            </>
          )}
          {k === 'resolutions' && (
            <Field label="確認結果・対応内容">
              <textarea required name="reason" placeholder="原典や共著者との照合結果を記入" />
            </Field>
          )}
        </Dialog>
      )}
      {batch && (
        <Dialog
          title={batch.rows.length + '件を取り込む'}
          close={() => setBatch(null)}
          submit={() => {
            many(batch.kind, batch.rows)
            setBatch(null)
            notify('取り込みました')
          }}
          save="追加"
        >
          {batch.kind === 'reviews' && (
            <small>
              重複する内容は除外しました。「完了」以外は未完了で追加します。異なる内容は別項目として扱います。
            </small>
          )}
          <ul>
            {batch.rows.map((x) => (
              <li key={x.id}>
                {batch.kind === 'reviews' ? (
                  [x.project, x.reviewer, x.comment, x.done ? '対応済み' : '未完了']
                    .filter(Boolean)
                    .join('　')
                ) : (
                  <>
                    {x.name || x.label}　{x.kind || String(x.value) + x.unit}
                  </>
                )}
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {stats && (
        <Dialog title="登録したい集計値を選択" close={() => setStats(null)}>
          <p className="muted">{target}　空欄を除いた数値列のみ</p>
          {stats.map((r) => (
            <div className="stack compact" key={r.key}>
              <h3>{r.key}</h3>
              <div className="row">
                {[
                  ['件数', r.n],
                  ['平均', r.mean],
                  ['標本SD', r.sd],
                ]
                  .filter((t) => t[1] != null)
                  .map(([key, v]) => (
                    <Btn
                      key={key}
                      onClick={() => {
                        setStats(null)
                        open('metrics', {
                          label: r.key + 'の' + key,
                          source: target + ' / ' + r.key + ' / ' + key,
                          origin: '集計・変換',
                          value: Number(v.toPrecision(12)),
                        })
                      }}
                    >
                      {key}　{Number(v.toPrecision(8))}
                    </Btn>
                  ))}
              </div>
            </div>
          ))}
        </Dialog>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(
  <Boundary>
    <Workspace
      {...{
        App,
        demo,
        empty,
        validate,
        nav,
        guide,
        privacy,
      }}
    />
  </Boundary>,
)
