import test from 'node:test'
import assert from 'node:assert/strict'
import { getTrainingReview } from './trainingReview.js'
import { getCoachRecommendation } from './coachEngine.js'

test('weekly review counts only logged sets, maps alternatives, and compares matching loads', () => {
  const now = new Date(2026, 11, 8, 12)
  const exercise = { exercise_name: 'Leg Press', equipment: 'Machine', weight: '80 kg', set_1: '8' }
  const report = getTrainingReview([
    { date: '2026-12-01', exercises: [exercise] },
    { date: '2026-12-02', exercises: [{ ...exercise, set_1: '10', set_2: '' }, { exercise_name: 'Dumbbell Fly', set_1: '12' }] },
    { date: '2026-12-08', exercises: [{ ...exercise, set_1: '0' }, { exercise_name: 'Unknown exercise', set_1: '8' }] },
    { date: '2026-12-09', exercises: [exercise] }
  ], now)
  assert.equal(report.sessions, 2)
  assert.equal(report.sets, 3)
  assert.equal(report.groups.Quads.sets, 1)
  assert.equal(report.groups.Chest.sessions, 1)
  assert.equal(report.unclassified, 1)
  assert.equal(report.previousSessions, 1)
  assert.deepEqual(report.improvements, [{ name: 'Leg Press', weight: 80, unit: 'kg', before: 8, after: 10 }])
})

test('coach uses actual prior load and holds when sets are incomplete or units differ', () => {
  const exercise = { type: 'strength', equipment: 'Machine', weightUnit: 'kg', reps: '8–10', sets: [{}, {}, {}] }
  const previous = { equipment: 'Machine', weight: '80 kg', set_1: '10', set_2: '10', set_3: '10' }
  assert.equal(getCoachRecommendation(exercise, previous).tone, 'increase')
  assert.match(getCoachRecommendation(exercise, previous).target, /80 kg/)
  assert.equal(getCoachRecommendation(exercise, { ...previous, set_3: '' }).tone, 'hold')
  assert.equal(getCoachRecommendation(exercise, previous, 'Tired').tone, 'reduce')
  assert.equal(getCoachRecommendation(exercise, { ...previous, difficulty: 'Challenging' }).tone, 'hold')
  assert.equal(getCoachRecommendation(exercise, { ...previous, weight: '80 lb' }).tone, 'neutral')
  assert.equal(getCoachRecommendation(exercise, { ...previous, set_3: '5', weight_3: '90 kg' }).tone, 'reduce')
})
