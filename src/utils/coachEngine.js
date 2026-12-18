import { loggedSets } from './trainingReview.js'

function targetRange(exercise) {
  const matches = String(exercise.reps || '').match(/(\d+)(?:\D+(\d+))?/)
  if (!matches) return { low: 8, high: 10 }
  return {
    low: Number(matches[1]),
    high: matches[2] ? Number(matches[2]) : Number(matches[1])
  }
}

function difficultyText(previous) {
  return `${previous?.difficulty || ''} ${previous?.workoutNotes || ''}`.toLowerCase()
}

function wasHard(previous) {
  return ['challenging', 'failure', 'hard', 'struggle', 'sore', 'tired']
    .some(word => difficultyText(previous).includes(word))
}

function wasEasy(previous) {
  return ['easy'].some(word => difficultyText(previous).includes(word))
}

export function getCoachRecommendation(exercise, previous, recovery = 'Good') {
  if (!previous) {
    return {
      action: 'Start steady',
      tone: 'neutral',
      target: exercise.target || 'Use a comfortable starting weight',
      reason: 'There is no previous result for this exercise yet.',
      confidence: 1
    }
  }

  const sets = loggedSets(previous)

  if (!sets.length || (previous.equipment && previous.equipment !== exercise.equipment)) {
    return {
      action: 'Start steady', tone: 'neutral', target: exercise.target,
      reason: 'No comparable completed sets are available for this equipment.', confidence: 1
    }
  }

  if (exercise.type === 'target-total') {
    const total = sets.reduce((sum, set) => sum + set.reps, 0)
    const target = exercise.targetTotal || 40
    const setCount = sets.length

    if (recovery === 'Tired' || wasHard(previous)) {
      return {
        action: 'Keep it comfortable',
        tone: 'hold',
        target: `${Math.max(20, target - 5)} total reps`,
        reason: 'Recovery is lower today, so keep clean form and leave a little in reserve.',
        confidence: 4
      }
    }

    if (total >= target && setCount <= 3) {
      return {
        action: 'Progress',
        tone: 'increase',
        target: `${target + 5} total reps`,
        reason: `You reached ${total} reps in ${setCount} sets. Add five total reps.`,
        confidence: 4
      }
    }

    if (total >= target) {
      return {
        action: 'Consolidate',
        tone: 'hold',
        target: `${target} total reps in fewer sets`,
        reason: `You reached the total, but needed ${setCount} sets. Match it more efficiently before adding reps.`,
        confidence: 4
      }
    }

    return {
      action: 'Repeat',
      tone: 'hold',
      target: `${target} total reps`,
      reason: `You completed ${total} reps last time. Build towards the existing target.`,
      confidence: 4
    }
  }

  if (exercise.type === 'timed') {
    const best = Math.max(...sets.map(set => set.reps), 0)
    if (recovery === 'Tired' || wasHard(previous)) {
      return {
        action: 'Hold',
        tone: 'hold',
        target: `${Math.max(1, best - 5)} seconds per set`,
        reason: 'Keep the holds controlled while recovery is lower.',
        confidence: 4
      }
    }
    return {
      action: 'Add a little time',
      tone: 'increase',
      target: `${best + 5} seconds on the first set`,
      reason: `Your longest previous hold was ${best} seconds.`,
      confidence: 3
    }
  }

  const { low, high } = targetRange(exercise)
  const weighted = exercise.equipment !== 'Bodyweight'
  const targetUnit = exercise.weightUnit || 'kg'
  const plannedSets = Array.isArray(exercise.sets) ? exercise.sets.length : (exercise.sets || 3)
  if (weighted && sets.some(set => !set.weight || set.unit !== targetUnit)) {
    return {
      action: 'Check your load', tone: 'neutral', target: exercise.target,
      reason: 'Previous weights are missing or use different units. Confirm the machine and weight before progressing.',
      confidence: 1
    }
  }
  const completedReps = sets.map(set => set.reps)
  const allAtTop = completedReps.every(reps => reps >= high)
  const allInRange = completedReps.every(reps => reps >= low)
  const weights = sets.map(set => set.weight).filter(weight => weight !== null)
  const uniqueWeights = [...new Set(weights)]
  const finalSet = sets[sets.length - 1]
  const lastWeight = weighted ? `${finalSet.weight} ${targetUnit}` : 'Bodyweight'
  const workingWeight = weighted ? Math.min(...weights) : null
  const workingLabel = weighted ? `${workingWeight} ${targetUnit}` : 'Bodyweight'
  const onlyFinalSetHeavier = uniqueWeights.length > 1 &&
    finalSet.weight === Math.max(...weights) &&
    sets.filter(set => set.weight === finalSet.weight).length === 1

  if (recovery === 'Tired') {
    return {
      action: 'Ease back',
      tone: 'reduce',
      target: `Use ${workingLabel} or less; stop with 2–3 reps in reserve`,
      reason: 'Recovery is lower today. Keep movement quality high and avoid grinding.',
      confidence: 5
    }
  }

  if (wasHard(previous)) {
    return {
      action: 'Repeat',
      tone: 'hold',
      target: `Repeat ${workingLabel}`,
      reason: 'The previous session was challenging. Own this load before increasing.',
      confidence: 5
    }
  }

  if (!allInRange) {
    return {
      action: 'Hold or reduce', tone: 'reduce', target: `Use ${workingLabel} or less`,
      reason: `Some sets fell below ${low} reps. Build controlled reps before increasing.`, confidence: 4
    }
  }

  if (sets.length < plannedSets) {
    return {
      action: 'Complete the planned sets', tone: 'hold', target: `Repeat ${workingLabel}`,
      reason: `Only ${sets.length} of ${plannedSets} planned sets were logged last time.`, confidence: 3
    }
  }

  if (onlyFinalSetHeavier) {
    return {
      action: 'Build the new weight',
      tone: 'hold',
      target: `Repeat ${lastWeight} on two sets`,
      reason: 'The heavier load was used for one successful set. Make it repeatable before increasing again.',
      confidence: 5
    }
  }

  if (allAtTop && weighted && uniqueWeights.length === 1 && wasEasy(previous)) {
    return {
      action: 'Increase confidently',
      tone: 'increase',
      target: `Use the next machine increment above ${lastWeight}`,
      reason: `You reached the top of the range and marked the exercise easy.`,
      confidence: 5
    }
  }

  if (allAtTop && weighted && uniqueWeights.length === 1) {
    return {
      action: 'Increase',
      tone: 'increase',
      target: `Start at ${workingLabel}; try the next smallest increment on the final set`,
      reason: `You reached the top of the ${low}–${high} rep range on every set.`,
      confidence: 4
    }
  }

  return {
    action: 'Repeat and improve',
    tone: 'hold',
    target: `Repeat ${workingLabel}`,
    reason: 'All sets were in range. Add one controlled rep somewhere before increasing the load.',
    confidence: 4
  }
}
