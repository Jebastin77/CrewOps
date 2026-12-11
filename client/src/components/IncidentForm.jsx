import { useState } from 'react'

const SEVERITIES = ['Low', 'Medium', 'High', 'Critical']

export default function IncidentForm({ incident, onClose, onSave }) {
  const [values, setValues] = useState({
    title: incident?.title ?? '',
    description: incident?.description ?? '',
    severity: incident?.severity ?? 'Medium',
    assignee: incident?.assignee ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function update(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave(values)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="incident-form-title">
        <div className="modal-heading">
          <div><p className="eyebrow">{incident ? 'INCIDENT' : 'NEW WORK'}</p><h2 id="incident-form-title">{incident ? 'Edit incident' : 'Create incident'}</h2></div>
          <button className="close-button" aria-label="Close dialog" onClick={onClose}>×</button>
        </div>
        <form onSubmit={submit} className="incident-form">
          <label>Title<input name="title" value={values.title} onChange={update} maxLength="160" required autoFocus placeholder="e.g. API latency elevated" /></label>
          <label>Description<textarea name="description" value={values.description} onChange={update} maxLength="5000" rows="4" placeholder="What is happening?" /></label>
          <div className="form-row">
            <label>Severity<select name="severity" value={values.severity} onChange={update}>{SEVERITIES.map((severity) => <option key={severity}>{severity}</option>)}</select></label>
            <label>Assignee<input name="assignee" value={values.assignee} onChange={update} maxLength="120" placeholder="Name (optional)" /></label>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button className="button button-primary" disabled={saving}>{saving ? 'Saving…' : incident ? 'Save changes' : 'Create incident'}</button></div>
        </form>
      </section>
    </div>
  )
}
