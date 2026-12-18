import React from 'react'
import { CheckCircle2, Trophy } from 'lucide-react'
import { getNextWorkout } from '../utils/workout'
import { summarizeSession } from '../utils/gymSession'

export default function WorkoutSummary({ record, previousWorkouts, onHistory, onHome }) {
  const summary = summarizeSession(record, previousWorkouts)
  const next = getNextWorkout([...previousWorkouts, record])
  const number = value => value.toLocaleString('en-GB', { maximumFractionDigits: 1 })
  return (
    <section className="card workoutSummary">
      <div className="summarySuccess"><CheckCircle2 size={38}/><span>Workout saved</span></div>
      <h1>{record.name}</h1>
      <p className="muted">{new Date(record.date + 'T12:00:00').toLocaleDateString('en-GB', { dateStyle: 'long' })}</p>
      <div className="summaryMetrics">
        <div><strong>{summary.exercises}</strong><span>Exercises logged</span></div>
        <div><strong>{summary.sets}</strong><span>Sets logged</span></div>
        <div><strong>{number(summary.reps)}</strong><span>Repetitions</span></div>
        <div><strong>{number(summary.volume)} kg</strong><span>Weighted volume</span></div>
      </div>
      {summary.seconds > 0 && <p className="muted">{number(summary.seconds)} seconds of timed exercises</p>}
      <h2><Trophy size={20}/> Progress highlights</h2>
      {summary.improvements.length ? summary.improvements.map(item => (
        <div className="summaryHighlight" key={item.name}>
          <strong>{item.name}</strong>
          <span>{item.before} → {item.after} {item.timed ? 'seconds' : 'reps'}{item.weight !== null ? ` at ${item.weight} ${item.unit}` : ''}</span>
        </div>
      )) : <p className="muted">No new rep or time bests at a previously logged load this session.</p>}
      <div className="summaryNext"><span className="muted">Next scheduled workout</span><strong>{next.name}</strong></div>
      <button type="button" className="btn" onClick={onHistory}>View workout history</button>
      <button type="button" className="secondaryBtn" onClick={onHome}>Back to home</button>
    </section>
  )
}
