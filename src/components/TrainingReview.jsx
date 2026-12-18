import React from 'react'
import { getTrainingReview, muscleGroups } from '../utils/trainingReview'
import '../trainingReview.css'

export default function TrainingReview({ workouts, showMuscles = false }) {
  const review = getTrainingReview(workouts)
  const maxSets = Math.max(1, ...muscleGroups.map(group => review.groups[group].sets))
  const formatDate = value => new Date(`${value}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const uncovered = muscleGroups.filter(group => !review.groups[group].sets)

  return (
    <section className="card trainingReview">
      <div className="row">
        <h2>{showMuscles ? 'Muscle group tracking' : 'Weekly coaching review'}</h2>
        <span className="pill">{formatDate(review.start)} – {formatDate(review.end)}</span>
      </div>
      {!showMuscles && (
        <>
          <div className="reviewMetrics">
            <div><strong>{review.sessions}/3</strong><span>Workouts · {review.previousSessions} last week</span></div>
            <div><strong>{review.sets}</strong><span>Logged sets · {review.previousSets} last week</span></div>
          </div>
          {review.sessions === 0 ? (
            <p className="muted">No completed training sets in the last seven days. Your next session starts a fresh review.</p>
          ) : (
            <>
              <h3>Progress highlights</h3>
              {review.improvements.length ? review.improvements.slice(0, 4).map(item => (
                <div className="reviewHighlight" key={item.name}>
                  <strong>{item.name}</strong>
                  <span>{item.before} → {item.after} reps at {item.weight} {item.unit}</span>
                </div>
              )) : <p className="muted">No confirmed rep improvements at the same weight and equipment compared with the previous seven days.</p>}
              <h3>Next session focus</h3>
              {review.steady.length > 0 && <p className="muted">Matched previous reps and load on {review.steady.slice(0, 3).join(', ')}. Aim for another controlled rep when recovery allows.</p>}
              <p>{review.sessions < 3 ? 'Aim to complete your three-session rotation at a pace you can recover from.' : 'You have logged at least three sessions. Keep the next workout controlled and use your exercise coach to choose the load.'}</p>
              {uncovered.length > 0 && <p className="muted">No direct sets logged for {uncovered.join(', ')}. Check your programme coverage over the next few sessions.</p>}
            </>
          )}
        </>
      )}
      {showMuscles && (
        <>
          <p className="muted">Completed sets credited to primary muscle groups over the last seven days. Compound exercises can count towards more than one group; indirect work is excluded.</p>
          <div className="muscleReviewList">
            {muscleGroups.map(group => (
              <div className="muscleReviewRow" key={group}>
                <div><strong>{group}</strong><span>{review.groups[group].sets} sets · {review.groups[group].sessions} sessions</span></div>
                <div className="muscleReviewTrack"><div style={{ width: `${review.groups[group].sets / maxSets * 100}%` }} /></div>
              </div>
            ))}
          </div>
          {review.unclassified > 0 && <p className="muted">{review.unclassified} sets from exercises without a known muscle mapping.</p>}
        </>
      )}
    </section>
  )
}
