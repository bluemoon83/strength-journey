import { exerciseDetails } from './exerciseLibrary.js'

export const muscleGroups = ['Quads', 'Glutes', 'Hamstrings', 'Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Calves']

const muscleMap = {
  Quads: 'Quads', Glutes: 'Glutes', Hamstrings: 'Hamstrings', Chest: 'Chest',
  'Upper chest': 'Chest', 'Mid back': 'Back', Lats: 'Back', 'Upper back': 'Back',
  Shoulders: 'Shoulders', 'Side shoulders': 'Shoulders', 'Rear shoulders': 'Shoulders', Triceps: 'Arms',
  Biceps: 'Arms', Brachialis: 'Arms', Forearms: 'Arms', Core: 'Core', Abs: 'Core', Calves: 'Calves'
}

const alternatives = {
  'Hack Squat Machine': ['Quads', 'Glutes'], 'FreeMotion Squat': ['Quads', 'Glutes'],
  'Goblet Squat': ['Quads', 'Glutes'], 'Step-ups': ['Quads', 'Glutes'],
  'FreeMotion Chest Press': ['Chest'], 'Dumbbell Chest Press': ['Chest'],
  'Chest Press Machine': ['Chest'], 'FreeMotion Incline Press': ['Chest'],
  'Incline Dumbbell Press': ['Chest'], 'Incline Press-ups': ['Chest'],
  'FreeMotion Fly': ['Chest'], 'Dumbbell Fly': ['Chest'],
  'FreeMotion Row': ['Back'], 'Seated Row Machine': ['Back'], 'FreeMotion High Row': ['Back'],
  'Assisted Pull-up': ['Back'], 'FreeMotion Shoulder Press': ['Shoulders'],
  'Seated Dumbbell Press': ['Shoulders'], 'Cable Lateral Raise': ['Shoulders'],
  'Dumbbell Lateral Raise': ['Shoulders'], 'FreeMotion Lateral Raise': ['Shoulders'],
  'Lying Leg Curl': ['Hamstrings'], 'FreeMotion Hamstring Curl': ['Hamstrings'],
  'Cable Pull-Through': ['Glutes', 'Hamstrings'], 'Dumbbell Romanian Deadlift': ['Glutes', 'Hamstrings'],
  'Glute Drive Machine': ['Glutes'], 'FreeMotion Leg Extension': ['Quads'],
  'FreeMotion Triceps Extension': ['Arms'], 'Dumbbell Overhead Extension': ['Arms'],
  'Assisted Dip Machine': ['Chest', 'Arms'], 'Dumbbell Hammer Curl': ['Arms'],
  'Biceps Curl Machine': ['Arms'], 'Cable Curl': ['Arms'], 'Dead Bug': ['Core'],
  'Situps': ['Core'], 'Sit-ups': ['Core'], 'Press ups': ['Chest'],
  'Calf Raise': ['Calves'], 'Calf Raise Machine': ['Calves'], 'Standing Calf Raise': ['Calves']
}

export function loggedSets(exercise) {
  return Array.from({ length: 6 }, (_, index) => {
    const repsText = String(exercise?.[`set_${index + 1}`] ?? '').trim()
    const reps = /^\d+(?:\.\d+)?$/.test(repsText) ? Number(repsText) : 0
    const raw = String(exercise?.[`weight_${index + 1}`] || exercise?.weight || '').trim()
    const match = raw.match(/^(\d+(?:\.\d+)?)\s*(kg|lb|lbs)?$/i)
    const unit = match?.[2]?.toLowerCase() || 'kg'
    return { reps, weight: match ? Number(match[1]) : null, unit: unit === 'lbs' ? 'lb' : unit }
  }).filter(set => set.reps > 0)
}

export function primaryGroups(name) {
  name = String(name || '').trim()
  const groups = Object.hasOwn(alternatives, name) ? alternatives[name]
    : exerciseDetails(name || '').primaryMuscles.map(muscle => muscleMap[muscle]).filter(Boolean)
  return [...new Set(groups)]
}

function dateKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

function daysBefore(date, days) {
  const result = new Date(date)
  result.setDate(result.getDate() - days)
  return dateKey(result)
}

function summarize(workouts) {
  const groups = Object.fromEntries(muscleGroups.map(group => [group, { sets: 0, sessions: 0 }]))
  const results = new Map()
  let sets = 0
  let sessions = 0
  let unclassified = 0
  for (const workout of workouts) {
    const touched = new Set()
    let completed = false
    for (const exercise of workout.exercises || []) {
      const entries = loggedSets(exercise)
      if (!entries.length) continue
      completed = true
      sets += entries.length
      const primary = primaryGroups(exercise.exercise_name)
      if (!primary.length) unclassified += entries.length
      for (const group of primary) {
        groups[group].sets += entries.length
        touched.add(group)
      }
      if (exercise.exercise_type === 'timed' || exercise.exercise_type === 'target-total') continue
      for (const entry of entries) {
        if (!entry.weight || exercise.equipment === 'Bodyweight') continue
        const key = JSON.stringify([exercise.exercise_name, exercise.equipment || '', entry.unit, entry.weight])
        results.set(key, Math.max(results.get(key) || 0, entry.reps))
      }
    }
    if (completed) sessions++
    for (const group of touched) groups[group].sessions++
  }
  return { groups, results, sets, sessions, unclassified }
}

export function getTrainingReview(workouts = [], now = new Date()) {
  const end = dateKey(now)
  const start = daysBefore(now, 6)
  const previousStart = daysBefore(now, 13)
  const current = summarize(workouts.filter(workout => workout.date >= start && workout.date <= end))
  const previous = summarize(workouts.filter(workout => workout.date >= previousStart && workout.date < start))
  const improvements = new Map()
  for (const [key, reps] of current.results) {
    const old = previous.results.get(key)
    if (old === undefined || reps <= old) continue
    const [name, , unit, weight] = JSON.parse(key)
    const item = { name, unit, weight, before: old, after: reps }
    if (!improvements.has(name) || reps - old > improvements.get(name).after - improvements.get(name).before) improvements.set(name, item)
  }
  const steady = []
  for (const [key, reps] of current.results) {
    if (previous.results.get(key) === reps) {
      const [name] = JSON.parse(key)
      if (!improvements.has(name) && !steady.includes(name)) steady.push(name)
    }
  }
  return { ...current, previousSessions: previous.sessions, previousSets: previous.sets, improvements: [...improvements.values()], steady, start, end }
}
