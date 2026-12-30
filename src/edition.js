// Migrate a known starter collection once. Previous IDs include removed items,
// so somebody's earlier deletions are respected even on the first upgrade.
export function mergeEdition(current, source) {
  if (
    !source?.localEdition ||
    current.localEdition ||
    !current.sourceCaption ||
    current.sourceCaption !== source.priorCaption ||
    !Array.isArray(source.previousIds)
  )
    return current
  const previous = new Set(source.previousIds)
  const unseen = (items, row) => !previous.has(row.id) && !items.some((x) => x.id === row.id)
  const next = { ...current, sourceCaption: source.sourceCaption, localEdition: source.localEdition }
  if (!current.activeFolder || !Array.isArray(current.folders)) return current
  const src = [{ ...source.activeFolder, data: source }, ...source.folders]
  const existing = [current.activeFolder, ...current.folders]
  const addDocuments = (id, items) => {
    const input = src.find((f) => f.id === id)?.data.documents || []
    return [
      ...items.map((x) => {
        const original = input.find((doc) => doc.id === x.id && doc.text === x.text)
        return original?.sourceRecord
          ? { ...x, sourceRecord: original.sourceRecord, pageStarts: original.pageStarts }
          : x
      }),
      ...input.filter(
        (doc) => unseen(items, doc) && !items.some((r) => r.name === doc.name || r.text === doc.text),
      ),
    ]
  }
  return {
    ...next,
    documents: addDocuments(current.activeFolder.id, current.documents),
    folders: [
      ...current.folders.map((f) => ({
        ...f,
        data: { ...f.data, documents: addDocuments(f.id, f.data.documents) },
      })),
      ...source.folders.filter((f) => unseen(existing, f) && !existing.some((g) => g.name === f.name)),
    ],
  }
}
