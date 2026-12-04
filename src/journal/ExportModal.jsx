import Modal from './Modal.jsx'

// Three ways out, each for a different job. The HTML book is for reading (photos baked
// in, fetched a couple at a time); Markdown and JSON are for keeping and moving, built
// straight from what is on screen, so they work offline and finish at once.
const KINDS = [
  { id: 'html', name: 'Book · HTML', about: 'Everything, photos included, as one page that reads the same offline, forever.' },
  { id: 'markdown', name: 'Markdown', about: 'Plain text for any editor or notes app. Each photo is named, not included.' },
  { id: 'json', name: 'JSON', about: 'Every field, for a script or another app. Each photo is named, not included.' },
]

export default function ExportModal({ count, onExport, onClose }) {
  return (
    <Modal title="Export" onClose={onClose}>
      <p className="export-lede">{count} {count === 1 ? 'delight' : 'delights'}, as a file saved to this device.</p>
      <div className="export-kinds">
        {KINDS.map(k => (
          <button key={k.id} type="button" className="export-kind" onClick={() => { onClose(); onExport(k.id) }}>
            <span className="export-name">{k.name}</span>
            <span className="export-about">{k.about}</span>
          </button>
        ))}
      </div>
    </Modal>
  )
}
