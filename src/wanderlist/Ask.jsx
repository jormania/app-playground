import Modal from './Modal.jsx'

// "Are you sure?" in this app's own dialog (src/shared/useConfirm asks; this draws it).
// Back, Escape and a tap outside all mean no.
export default function Ask({ question }) {
  if (!question) return null
  const { title, message, yes, no = 'Cancel', danger, answer } = question
  return (
    <Modal title={title} onClose={() => answer(false)}>
      <p>{message}</p>
      <div className="btn-row ask-row">
        <button type="button" className="btn" onClick={() => answer(false)}>{no}</button>
        <button type="button" className={`btn ${danger ? 'ask-danger' : 'primary'}`} onClick={() => answer(true)}>{yes}</button>
      </div>
    </Modal>
  )
}
