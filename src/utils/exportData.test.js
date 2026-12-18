import test from 'node:test'
import assert from 'node:assert/strict'
import { buildWorkoutSetRows, calculateSummary } from './exportData.js'
import { prefillExerciseWeights } from './workout.js'

test('export excludes unused default weight rows and counts completed sets', () => {
  const workouts = [{ exercises: [
    { exercise_name: 'Pec Deck', weight: '27 kg', set_1: '10', set_2: '10', set_3: '10', set_4: '', set_5: '0' },
    { exercise_name: 'Unused exercise', weight: '90 kg' }
  ] }]
  assert.equal(buildWorkoutSetRows(workouts).filter(row => row.set !== '').length, 3)
  const summary = calculateSummary(workouts, [], {})
  assert.equal(summary.completedSets, 3)
  assert.equal(summary.exercisesLogged, 1)
  assert.equal(summary.estimatedWeightedVolume, 810)
})

test('prefill reuses completed loads and preserves manual entries and unit choices', () => {
  const exercise = { equipment: 'Machine', weightUnit: 'kg', sets: [
    { weight: '70', reps: '' }, { weight: '70', reps: '' }, { weight: '75', reps: '', weightEdited: true }
  ] }
  const previous = { equipment: 'Machine', weight_1: '80 kg', weight_2: '85 kg', set_1: '10', set_2: '8' }
  assert.deepEqual(prefillExerciseWeights(exercise, previous).sets.map(set => set.weight), ['80', '85', '75'])
  assert.equal(prefillExerciseWeights(exercise, { ...previous, equipment: 'Cable' }), exercise)
  assert.equal(prefillExerciseWeights(exercise, { ...previous, weight_2: '85 lb' }), exercise)
})
