import React from 'react'
import { Check, Plus, RefreshCw } from 'lucide-react'
import ExerciseCard from './ExerciseCard'
import RestTimer from './RestTimer'
import { quickSetTarget } from '../utils/gymSession'
import { buildWorkoutItems, cleanWeight, createWorkoutDraft, equipmentOptions, hasWorkoutDraftProgress, prefillWorkoutDraft, prefillExerciseWeights } from '../utils/workout'
import { swapExercise } from '../utils/exerciseLibrary'
import '../workoutFlow.css'
import { isHomeAssistant } from '../homeAssistant'

export default function Workout({
  onSave, bests, previousByExercise, currentWorkout, workoutDraft, setWorkoutDraft, resetWorkoutDraft,
  scheduledWorkout, startScheduledWorkout, draftIsOffSchedule, saving
}) {
  const items = workoutDraft?.exercises || []
  const notes = workoutDraft?.notes || ''
  const recovery = workoutDraft?.recovery || 'Good'
  const workoutMode = workoutDraft?.workoutMode || 'standard'
  const restDuration = workoutDraft?.restDuration || 90
  const restDeadline = workoutDraft?.restDeadline || 0

  function updateDraft(updater) {
    setWorkoutDraft(prev => updater(prev || prefillWorkoutDraft(createWorkoutDraft(currentWorkout), previousByExercise)))
  }

  function update(index, key, value) {
    updateDraft(draft => ({
      ...draft,
      exercises: draft.exercises.map((item, i) => i === index ? { ...item, [key]: value } : item)
    }))
  }

  function updateSet(exerciseIndex, setIndex, key, value) {
    updateDraft(draft => ({
      ...draft,
      exercises: draft.exercises.map((item, i) => {
        if (i !== exerciseIndex) return item

        const sets = item.sets.map(set => ({ ...set }))

        if (key === 'weight') {
          const nextWeight = cleanWeight(value)
          sets[setIndex] = {
            ...sets[setIndex],
            weight: nextWeight,
            weightEdited: true,
            loggedAt: null,
            repsBeforeLog: undefined
          }

          // Set 1 acts as the current working weight. Keep untouched later
          // sets in sync, while preserving any set the user changed manually.
          if (setIndex === 0) {
            for (let nextIndex = 1; nextIndex < sets.length; nextIndex += 1) {
              if (!sets[nextIndex].weightEdited && !sets[nextIndex].loggedAt && !String(sets[nextIndex].reps || '').trim()) {
                sets[nextIndex] = { ...sets[nextIndex], weight: nextWeight }
              }
            }
          }
        } else {
          sets[setIndex] = { ...sets[setIndex], [key]: value, loggedAt: null, repsBeforeLog: undefined }
        }

        return { ...item, sets }
      })
    }))
  }

  function logSet(exerciseIndex, setIndex) {
    updateDraft(draft => {
      const exercise = draft.exercises[exerciseIndex]
      if (!exercise) return draft
      const reps = quickSetTarget(exercise, setIndex)
      if (reps === null) return draft
      const now = Date.now()
      return {
        ...draft,
        restStartedAt: now,
        restDeadline: now + (draft.restDuration || 90) * 1000,
        exercises: draft.exercises.map((item, index) => index === exerciseIndex ? {
          ...item,
          sets: item.sets.map((set, i) => i === setIndex ? { ...set, reps, repsBeforeLog: set.reps || '', loggedAt: now } : set)
        } : item)
      }
    })
  }

  function undoLog(exerciseIndex, setIndex) {
    updateDraft(draft => ({
      ...draft,
      restDeadline: draft.exercises[exerciseIndex]?.sets[setIndex]?.loggedAt === draft.restStartedAt ? 0 : draft.restDeadline,
      exercises: draft.exercises.map((item, index) => index === exerciseIndex ? {
        ...item,
        sets: item.sets.map((set, i) => i === setIndex ? { ...set, reps: set.repsBeforeLog ?? set.reps, loggedAt: null, repsBeforeLog: undefined } : set)
      } : item)
    }))
  }

  function addSet(exerciseIndex) {
    updateDraft(draft => ({
      ...draft,
      exercises: draft.exercises.map((item, i) => {
        if (i !== exerciseIndex || item.sets.length >= 6) return item
        const previousSet = item.sets[item.sets.length - 1]
        return {
          ...item,
          sets: [...item.sets, {
            weight: item.equipment === 'Bodyweight'
              ? ''
              : (previousSet?.weight || cleanWeight(item.defaultWeight) || cleanWeight(item.weight) || ''),
            weightEdited: false,
            reps: ''
          }]
        }
      })
    }))
  }

  function removeSet(exerciseIndex) {
    updateDraft(draft => ({
      ...draft,
      exercises: draft.exercises.map((item, i) => {
        if (i !== exerciseIndex || item.sets.length <= 1) return item
        return { ...item, sets: item.sets.slice(0, -1) }
      })
    }))
  }

  function addExercise() {
    updateDraft(draft => ({
      ...draft,
      exercises: [...draft.exercises, {
        name: 'Extra exercise',
        group: 'Accessory',
        trainingOrder: 65,
        type: 'strength',
        equipment: 'Machine',
        equipmentOptions,
        weightUnit: 'kg',
        target: 'Optional extra',
        reps: '8–12',
        defaultWeight: '',
        targetTotal: null,
        isExtra: true,
        isOptional: false,
        isCollapsed: true,
        isComplete: false,
        difficulty: '',
        sets: [{ weight: '', weightEdited: false, reps: '' }, { weight: '', weightEdited: false, reps: '' }]
      }]
    }))
  }

  function replaceExercise(index, replacementName) {
    const item = items[index]
    if (!item || item.name === replacementName) return
    if (item.isComplete || item.sets.some(set => String(set.reps || '').trim())) {
      if (!window.confirm('Changing this exercise will clear its entered sets. Continue?')) return
    }
    const original = buildWorkoutItems(currentWorkout).find(exercise => exercise.name === (item.originalName || item.name))
    const replacement = original?.name === replacementName
      ? { ...original, isCollapsed: false }
      : swapExercise(original || item, replacementName)
    updateDraft(draft => ({
      ...draft,
      exercises: draft.exercises.map((item, i) =>
        i === index ? prefillExerciseWeights(replacement, previousByExercise[replacementName]) : item
      )
    }))
  }

  function restoreExercise(index) {
    if (items[index]?.originalName) replaceExercise(index, items[index].originalName)
  }

  const removeExercise = index => updateDraft(draft => ({
    ...draft,
    exercises: draft.exercises.filter((_, i) => i !== index)
  }))

  const isVisible = (item, mode = workoutMode) => mode === 'extended' || !item.isOptional

  function toggleComplete(index) {
    updateDraft(draft => {
      const complete = !draft.exercises[index].isComplete
      const mode = draft.workoutMode || 'standard'
      const nextIndex = complete
        ? draft.exercises.findIndex((item, i) => i > index && !item.isComplete && isVisible(item, mode))
        : -1

      return {
        ...draft,
        exercises: draft.exercises.map((item, i) => {
          if (i === index) return { ...item, isComplete: complete, isCollapsed: complete }
          if (complete && i === nextIndex) return { ...item, isCollapsed: false }
          return item
        })
      }
    })

    window.setTimeout(() => {
      document.querySelector('.workoutExerciseCard.activeExercise')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 150)
  }

  const toggleCollapsed = index => updateDraft(draft => ({
    ...draft,
    exercises: draft.exercises.map((item, i) => {
      if (i === index) return { ...item, isCollapsed: !item.isCollapsed }
      return item.isComplete ? item : { ...item, isCollapsed: true }
    })
  }))

  const setWorkoutMode = mode => updateDraft(draft => ({
    ...draft,
    workoutMode: mode,
    exercises: draft.exercises.map(item => ({ ...item, isCollapsed: true }))
  }))

  const updateNotes = value => updateDraft(draft => ({ ...draft, notes: value }))
  const updateRecovery = value => updateDraft(draft => ({ ...draft, recovery: value }))

  function handleReset() {
    if (window.confirm('Clear your current workout entries and start again?')) resetWorkoutDraft()
  }

  function handleStartScheduledWorkout() {
    const hasProgress = hasWorkoutDraftProgress(workoutDraft)
    const approved = !hasProgress || window.confirm(
      `Start ${scheduledWorkout.name}? Your entries in ${currentWorkout.name} will be cleared.`
    )
    if (approved) startScheduledWorkout()
  }

  const recoveryOptions = [
    ['Great', '😀'],
    ['Good', '🙂'],
    ['Average', '😐'],
    ['Tired', '😫']
  ]

  const visibleItems = items
    .map((exercise, originalIndex) => ({ exercise, originalIndex }))
    .filter(({ exercise }) => isVisible(exercise))
  const completedCount = visibleItems.filter(({ exercise }) => exercise.isComplete).length
  const progress = visibleItems.length ? Math.round((completedCount / visibleItems.length) * 100) : 0

  return (
    <fieldset className="workoutEditor" disabled={saving}>
      <header className="workoutHeader">
        <div>
          <div className="eyebrow">{currentWorkout.subtitle}</div>
          <h1>{currentWorkout.name}</h1>
          <p className="muted">{visibleItems.length} exercises · {workoutMode === 'extended' ? '60–75' : '45–60'} minutes</p>
        </div>
      </header>

      {draftIsOffSchedule && (
        <section className="scheduleNotice" role="status">
          <div>
            <span className="eyebrow">Next in your rotation</span>
            <strong>{scheduledWorkout.name}</strong>
            <p>This saved draft is from {currentWorkout.name}. You can keep it or move to the scheduled session.</p>
          </div>
          <button type="button" onClick={handleStartScheduledWorkout}>
            <RefreshCw size={17}/> Start next session
          </button>
        </section>
      )}

      <section className="trainingOrder" aria-label="Exercise order">
        <span>Lower body</span><i>→</i><span>Push</span><i>→</i><span>Pull</span><i>→</i>
        <span>Lower + accessories</span><i>→</i><span>Core</span>
      </section>

      <section className="card recoveryCard">
        <h2>How are you feeling today?</h2>
        <p className="muted">The coach will adjust its recommendations.</p>
        <div className="recoveryOptions">
          {recoveryOptions.map(([option, icon]) => (
            <button
              key={option}
              type="button"
              className={recovery === option ? 'recoveryButton active' : 'recoveryButton'}
              onClick={() => updateRecovery(option)}
            >
              <span>{icon}</span>{option}
            </button>
          ))}
        </div>
      </section>

      <section className="card workoutModeCard">
        <h2>Choose your workout</h2>
        <div className="workoutModeOptions">
          <button type="button" className={workoutMode === 'standard' ? 'workoutModeButton active' : 'workoutModeButton'} onClick={() => setWorkoutMode('standard')}>
            <strong>Standard</strong><span>45–60 minutes</span>
          </button>
          <button type="button" className={workoutMode === 'extended' ? 'workoutModeButton active' : 'workoutModeButton'} onClick={() => setWorkoutMode('extended')}>
            <strong>Extended</strong><span>Adds optional exercises</span>
          </button>
        </div>
      </section>

      <section className="workoutProgressCard">
        <div className="workoutProgressHeading">
          <strong>{completedCount} / {visibleItems.length} exercises complete</strong>
          <span>{progress}%</span>
        </div>
        <div className="workoutProgressTrack">
          <div className="workoutProgressFill" style={{ width: `${progress}%` }} />
        </div>
        <RestTimer deadline={restDeadline} duration={restDuration}
          onDuration={seconds => updateDraft(draft => ({ ...draft, restDuration: seconds }))}
          onStart={() => updateDraft(draft => ({ ...draft, restStartedAt: null, restDeadline: Date.now() + (draft.restDuration || 90) * 1000 }))}
          onStop={() => updateDraft(draft => ({ ...draft, restDeadline: 0 }))}
          onExtend={() => updateDraft(draft => ({ ...draft, restDeadline: Math.max(Date.now(), draft.restDeadline || 0) + 15000 }))} />
      </section>

      <section className="workoutList">
        {visibleItems.map(({ exercise, originalIndex }, displayIndex) => (
          <ExerciseCard
            key={`exercise-${originalIndex}`}
            index={originalIndex}
            displayIndex={displayIndex}
            exercise={exercise}
            exerciseOptions={(() => {
              const original = currentWorkout.exercises.find(item => item.name === (exercise.originalName || exercise.name))
              return [...new Set([original?.name, ...(original?.alternatives || exercise.alternatives || []), exercise.name].filter(Boolean))]
            })()}
            best={bests[exercise.name]}
            previous={previousByExercise[exercise.name]}
            recovery={recovery}
            update={update}
            updateSet={updateSet}
            logSet={logSet}
            undoLog={undoLog}
            addSet={addSet}
            removeSet={removeSet}
            removeExercise={removeExercise}
            replaceExercise={replaceExercise}
            restoreExercise={restoreExercise}
            toggleComplete={toggleComplete}
            toggleCollapsed={toggleCollapsed}
          />
        ))}
      </section>

      <button className="secondaryBtn" type="button" onClick={addExercise}>
        <Plus size={18}/> Add extra exercise
      </button>

      <section className="card">
        <label>Session notes</label>
        <textarea
          value={notes}
          onChange={e => updateNotes(e.target.value)}
          placeholder="Energy, difficulty, anything awkward or too easy..."
        />
        <button className="btn" disabled={saving} onClick={() => onSave({ exercises: visibleItems.map(({ exercise }) => exercise), notes })}>
          <Check size={18}/> {saving ? 'Saving workout…' : isHomeAssistant ? 'Finish + save workout' : 'Finish + save to cloud'}
        </button>
        <button className="secondaryBtn" type="button" onClick={handleReset}>
          Start this workout again
        </button>
      </section>
    </fieldset>
  )
}
