import test from 'node:test'
import assert from 'node:assert/strict'
import { quickSetTarget, remainingRestSeconds, summarizeSession } from './gymSession.js'

test('quick logging respects manual reps, target type and load', () => {
  const exercise = { type: 'strength', equipment: 'Machine', reps: '8–10', sets: [{ weight: '80', reps: '' }, { weight: '80', reps: '9' }, { weight: '', reps: '' }] }
  assert.equal(quickSetTarget(exercise, 0), '8')
  assert.equal(quickSetTarget(exercise, 1), '9')
  assert.equal(quickSetTarget(exercise, 2), null)
  assert.equal(quickSetTarget({ ...exercise, isComplete: true }, 0), null)
  assert.equal(quickSetTarget({ ...exercise, sets: [{ weight: '80', reps: '8', loggedAt: 10 }] }, 0), null)
  assert.equal(quickSetTarget({ ...exercise, equipment: 'Bodyweight', type: 'target-total', targetTotal: 45 }, 0), '15')
  assert.equal(quickSetTarget({ ...exercise, equipment: 'Bodyweight', type: 'timed', target: '40–45 seconds' }, 0), '40')
})

test('rest countdown uses actual elapsed time after a delayed tick', () => {
  assert.equal(remainingRestSeconds(90000, 1000), 89)
  assert.equal(remainingRestSeconds(90000, 90001), 0)
  assert.equal(remainingRestSeconds(null, 1000), 0)
})

test('summary counts completed results and only compares matching historical loads', () => {
  const exercise = { exercise_name: 'Leg Press', equipment: 'Machine', exercise_type: 'strength', weight: '80 kg', set_1: '8', set_2: '', weight_3: '90 kg' }
  const record = { exercises: [
    { ...exercise, set_1: '10', set_2: '9' },
    { exercise_name: 'Plank', equipment: 'Bodyweight', exercise_type: 'timed', set_1: '40' },
    { exercise_name: 'Skipped', weight: '90 kg' }
  ] }
  const summary = summarizeSession(record, [{ exercises: [exercise] }])
  assert.equal(summary.exercises, 2)
  assert.equal(summary.sets, 3)
  assert.equal(summary.reps, 19)
  assert.equal(summary.seconds, 40)
  assert.equal(summary.volume, 1520)
  assert.deepEqual(summary.improvements, [{ name: 'Leg Press', before: 8, after: 10, weight: 80, unit: 'kg', timed: false }])
})
