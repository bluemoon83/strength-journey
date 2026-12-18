import { loggedSets } from './trainingReview.js'

export function quickSetTarget(exercise, setIndex) {
  const set = exercise.sets[setIndex]
  if (!set || set.loggedAt || exercise.isComplete) return null
  const entered = String(set.reps ?? '').trim()
  if (exercise.equipment !== 'Bodyweight' && !/^\d+(?:\.\d+)?$/.test(String(set.weight ?? '').trim())) return null
  if (entered) return /^\d+(?:\.\d+)?$/.test(entered) && Number(entered) > 0 ? entered : null
  if (exercise.type === 'target-total') {
    const total = Number(exercise.targetTotal)
    return total > 0 ? String(Math.ceil(total / exercise.sets.length)) : null
  }
  const range = exercise.type === 'timed' ? exercise.target : exercise.reps
  const target = String(range || '').match(/\d+/)?.[0]
  return target && Number(target) > 0 ? target : null
}

export function remainingRestSeconds(deadline, now = Date.now()) {
  return Math.max(0, Math.ceil((Number(deadline || 0) - now) / 1000))
}

export function summarizeSession(record, previousWorkouts = []) {
  const metrics = { exercises: 0, sets: 0, reps: 0, seconds: 0, volume: 0, improvements: [] }
  const previous = new Map()
  function key(exercise, set) {
    return JSON.stringify([exercise.exercise_name?.trim(), exercise.equipment || '', exercise.exercise_type || 'strength', set.unit, set.weight])
  }
  for (const workout of previousWorkouts) {
    for (const exercise of workout.exercises || []) {
      for (const set of loggedSets(exercise)) {
        const id = key(exercise, set)
        previous.set(id, Math.max(previous.get(id) || 0, set.reps))
      }
    }
  }
  const improved = new Map()
  for (const exercise of record.exercises || []) {
    const sets = loggedSets(exercise)
    if (!sets.length) continue
    metrics.exercises++
    metrics.sets += sets.length
    for (const set of sets) {
      if (exercise.exercise_type === 'timed') metrics.seconds += set.reps
      else {
        metrics.reps += set.reps
        if (exercise.equipment !== 'Bodyweight' && set.weight > 0) {
          metrics.volume += set.weight * (set.unit === 'lb' ? 0.45359237 : 1) * set.reps
        }
      }
      const old = previous.get(key(exercise, set))
      const name = exercise.exercise_name
      if (old !== undefined && set.reps > old && (!improved.has(name) || set.reps - old > improved.get(name).after - improved.get(name).before)) {
        improved.set(name, { name, before: old, after: set.reps, weight: set.weight, unit: set.unit, timed: exercise.exercise_type === 'timed' })
      }
    }
  }
  metrics.improvements = [...improved.values()]
  metrics.volume = Math.round(metrics.volume * 100) / 100
  return metrics
}
