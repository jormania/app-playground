import { Modal as DsModal } from '../../ds/components/Modal'
import { useBackToClose } from '../../shared/useBackToClose'

// The design system's Modal, plus the phone's back gesture: on Android (and an
// installed PWA anywhere) "back" closes the open sheet instead of leaving Loom.
// Same pairing Silva uses; kept here rather than in the DS Modal itself so no
// other app's dialogs change behaviour.
export function Modal(props) {
  useBackToClose(props.open, props.onClose)
  return <DsModal {...props} />
}
