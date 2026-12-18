import React, { useState } from 'react'

const setNumbers = [1, 2, 3, 4, 5, 6]

export default function WorkoutHistoryEditor({ workout, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => ({
    ...workout,
    exercises: (workout.exercises || []).map(exercise => ({
      ...exercise,
      ...Object.fromEntries(setNumbers.map(number => [
        `weight_${number}`, exercise.equipment === 'Bodyweight' ? '' : (exercise[`weight_${number}`] || (exercise[`set_${number}`] ? exercise.weight : '') || '')
      ]))
    }))
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const update = (key, value) => setDraft(previous => ({ ...previous, [key]: value }))
  const updateExercise = (index, key, value) => setDraft(previous => ({
    ...previous,
    exercises: previous.exercises.map((exercise, i) => i === index ? { ...exercise, [key]: value } : exercise)
  }))

  async function save(event) {
    event.preventDefault()
    if (saving) return
    setError('')
    setSaving(true)
    try {
      const exercises = draft.exercises.map(exercise => {
        const next = { ...exercise, weight: '' }
        for (const number of setNumbers) {
          const reps = String(exercise[`set_${number}`] ?? '').trim()
          const weight = String(exercise[`weight_${number}`] ?? '').trim()
          if (reps && (!/^\d+(?:\.\d+)?$/.test(reps) || Number(reps) <= 0)) throw new Error(`${exercise.exercise_name}: enter positive reps or seconds, or leave the set blank.`)
          if (weight && !/^\d+(?:\.\d+)?\s*(kg|lb|lbs)?$/i.test(weight)) throw new Error(`${exercise.exercise_name}: enter a numerical weight with kg or lb.`)
          next[`set_${number}`] = reps
          next[`weight_${number}`] = weight
        }
        return next
      })
      await onSave({ ...draft, exercises })
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="historyEditor" onSubmit={save}>
      <h2>Edit workout</h2>
      <fieldset disabled={saving}>
        <label>Date<input required type="date" value={draft.date} onChange={event => update('date', event.target.value)} /></label>
        <label>Workout name<input required value={draft.name} onChange={event => update('name', event.target.value)} /></label>
        <label>Notes<textarea value={draft.notes || ''} onChange={event => update('notes', event.target.value)} /></label>
        {draft.exercises.map((exercise, index) => (
          <details className="historyEditExercise" key={index}>
            <summary>{exercise.exercise_name}</summary>
            <label>Exercise name<input required value={exercise.exercise_name} onChange={event => updateExercise(index, 'exercise_name', event.target.value)} /></label>
            <label>Difficulty<select value={exercise.difficulty || ''} onChange={event => updateExercise(index, 'difficulty', event.target.value)}>
              {[...new Set(['', 'Easy', 'Good', 'Challenging', 'Failure', exercise.difficulty || ''])].map(value => <option key={value} value={value}>{value || 'Not rated'}</option>)}
            </select></label>
            <div className="historyEditSets">
              <strong>Set</strong><strong>Weight (kg / lb)</strong><strong>{exercise.exercise_type === 'timed' ? 'Seconds' : 'Reps'}</strong>
              {setNumbers.map(number => (
                <React.Fragment key={number}>
                  <span>{number}</span>
                  <input aria-label={`Set ${number} weight`} value={exercise[`weight_${number}`] || ''} onChange={event => updateExercise(index, `weight_${number}`, event.target.value)} placeholder="e.g. 27 kg" />
                  <input aria-label={`Set ${number} reps or seconds`} inputMode="numeric" value={exercise[`set_${number}`] || ''} onChange={event => updateExercise(index, `set_${number}`, event.target.value)} />
                </React.Fragment>
              ))}
            </div>
          </details>
        ))}
      </fieldset>
      {error && <p role="alert" className="muted">{error}</p>}
      <button className="btn" disabled={saving} type="submit">{saving ? 'Saving…' : 'Save changes'}</button>
      <button className="secondaryBtn" disabled={saving} type="button" onClick={onCancel}>Cancel</button>
    </form>
  )
}
