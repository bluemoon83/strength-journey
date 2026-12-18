import React, { useState } from 'react'
import { Check, ChevronDown, ChevronUp, Play, Plus, RefreshCw, Trash2, Wrench } from 'lucide-react'
import { Field, SelectField } from './Ui'
import ExerciseDemoModal from './ExerciseDemoModal'
import { getCoachRecommendation } from '../utils/coachEngine'
import { quickSetTarget } from '../utils/gymSession'
import { exerciseDetails } from '../utils/exerciseLibrary'
import { equipmentOptions, numberFrom, summariseSets, weightUnitOptions } from '../utils/workout'
import '../machineCoach.css'

const difficultyOptions = [
  ['Easy', '😀 Easy'],
  ['Good', '🙂 Good'],
  ['Challenging', '🥵 Challenging'],
  ['Failure', '💀 Failure']
]

export default function ExerciseCard({
  index, displayIndex = index, exercise, best, previous, recovery, update, updateSet, addSet, removeSet,
  removeExercise, replaceExercise, restoreExercise, toggleComplete, toggleCollapsed, logSet, undoLog,
  exerciseOptions = []
}) {
  const [showSwaps, setShowSwaps] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const [demoExercise, setDemoExercise] = useState(null)
  const total = exercise.sets.reduce((sum, set) => sum + (numberFrom(set.reps) || 0), 0)
  const isTargetTotal = exercise.type === 'target-total'
  const isBodyweight = exercise.equipment === 'Bodyweight'
  const targetComplete = isTargetTotal && exercise.targetTotal && total >= exercise.targetTotal
  const summary = summariseSets(exercise)
  const coach = getCoachRecommendation(exercise, previous, recovery)
  const details = exerciseDetails(exercise)

  function showDemo(name) {
    const demo = exerciseDetails(name)
    setDemoExercise({ name, demoQuery: demo.demoQuery })
  }

  return (
    <>
      <div className={`workoutExerciseCard ${exercise.isComplete ? 'completedExercise' : ''} ${!exercise.isCollapsed && !exercise.isComplete ? 'activeExercise' : ''}`}>
        <div className="exerciseTitleRow">
          <button className="collapseHeader" type="button" onClick={() => toggleCollapsed(index)}>
            <span className="collapseIcon">
              {exercise.isComplete
                ? <Check size={18}/>
                : exercise.isCollapsed ? <ChevronDown size={18}/> : <ChevronUp size={18}/>}
            </span>
            <span>
              {exercise.isExtra
                ? <span className="extraTitle">{exercise.name || 'Extra exercise'}</span>
                : <h3>{displayIndex + 1}. {exercise.name}</h3>}
              {exercise.isOptional && <span className="optionalPill">Extended</span>}
              {exercise.isSwap && <span className="swapPill">Substitution</span>}
              {exercise.group && <span className={`groupPill group-${exercise.group.toLowerCase().replace(/\s+/g, '-')}`}>{exercise.group}</span>}
              <span className="collapsedSummary">{exercise.isComplete ? (summary || 'Completed') : (summary || exercise.target)}</span>
            </span>
          </button>

          <div className="titleActions">
            {(exercise.isComplete || targetComplete) && <span className="completePill">Complete</span>}
            {exercise.isExtra && (
              <button className="iconBtn" type="button" onClick={() => removeExercise(index)} aria-label="Remove exercise">
                <Trash2 size={16}/>
              </button>
            )}
          </div>
        </div>

        {!exercise.isCollapsed && (
          <>
            {exerciseOptions.length > 1 && (
              <label className="exerciseChoice">
                <span>Choose exercise</span>
                <select value={exercise.name} onChange={event => replaceExercise(index, event.target.value)}>
                  {exerciseOptions.map(name => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
            )}
            {exercise.isExtra && (
              <Field label="Exercise name" value={exercise.name} onChange={value => update(index, 'name', value)} />
            )}

            <WorkoutReplay previous={previous} best={best} />
            <CoachCard recommendation={coach} />

            {isTargetTotal && (
              <div className="totalBox">
                <span>Running total</span>
                <strong>{targetComplete ? '✓ ' : ''}{total} / {exercise.targetTotal}</strong>
              </div>
            )}

            <div className="setRows currentSetsBlock">
              <div className={isBodyweight ? 'setRowHeader bodyweightSetHeader' : 'setRowHeader'}>
                <span>Set</span>
                {!isBodyweight && <span>Current weight</span>}
                <span>{exercise.type === 'timed' ? 'Seconds' : 'Reps'}</span>
              </div>

              {exercise.sets.map((set, setIndex) => {
                const target = quickSetTarget(exercise, setIndex)
                const unit = exercise.type === 'timed' ? 'sec' : 'reps'
                return (
                <div className="quickSetGroup" key={setIndex}>
                <div className={isBodyweight ? 'setRow bodyweightSetRow' : 'setRow'} key={setIndex}>
                  <span className="setNumber">{setIndex + 1}</span>
                  {!isBodyweight && (
                    <input
                      value={set.weight}
                      onFocus={event => event.currentTarget.select()}
                      onClick={event => event.currentTarget.select()}
                      onChange={event => updateSet(index, setIndex, 'weight', event.target.value)}
                      placeholder={exercise.weightUnit || 'kg'}
                      inputMode="decimal"
                      aria-label={`Set ${setIndex + 1} weight`}
                    />
                  )}
                  <input
                    value={set.reps}
                    onFocus={event => event.currentTarget.select()}
                    onChange={event => updateSet(index, setIndex, 'reps', event.target.value)}
                    placeholder={exercise.type === 'timed' ? 'sec' : 'reps'}
                    inputMode="numeric"
                    aria-label={`Set ${setIndex + 1} ${exercise.type === 'timed' ? 'seconds' : 'reps'}`}
                  />
                </div>
                <div className="quickSetAction">
                  {set.loggedAt ? (
                    <button type="button" className="quickSetLogged" onClick={() => undoLog(index, setIndex)} disabled={exercise.isComplete}><Check size={15}/> Logged · Undo</button>
                  ) : (
                    <button type="button" disabled={target === null} onClick={() => logSet(index, setIndex)}>
                      <Check size={15}/> {target === null ? 'Enter weight or reps first' : `Log ${target} ${unit}${isBodyweight ? '' : ` · ${set.weight} ${exercise.weightUnit || 'kg'}`}`}
                    </button>
                  )}
                </div>
                </div>
              )})}
            </div>

            <div className="setControls">
              <button type="button" className="miniBtn" onClick={() => addSet(index)}><Plus size={16}/> Add set</button>
              <button type="button" className="miniBtn" onClick={() => removeSet(index)}>Remove set</button>
            </div>

            <div className="difficultyPicker">
              <label>How did it feel? (optional)</label>
              <div className="difficultyOptions">
                {difficultyOptions.map(([value, label]) => (
                  <button
                    type="button"
                    key={value}
                    aria-pressed={exercise.difficulty === value}
                    className={exercise.difficulty === value ? 'active' : ''}
                    onClick={() => update(index, 'difficulty', exercise.difficulty === value ? '' : value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="exerciseDetailsToggle"
              onClick={() => setShowDetails(value => !value)}
              aria-expanded={showDetails}
            >
              <span>{showDetails ? 'Hide details' : 'More details'}</span>
              {showDetails ? <ChevronUp size={18}/> : <ChevronDown size={18}/>}
            </button>

            {showDetails && (
              <div className="exerciseDetailsPanel">
                {!exercise.isExtra && <p className="target">Target: {exercise.target} · {exercise.reps}</p>}

                <button className="demoButton" type="button" onClick={() => showDemo(exercise.name)}>
                  <Play size={18} fill="currentColor"/> Watch quick demo
                </button>

                <div className="muscleGrid">
                  <div>
                    <span className="guideLabel">Primary</span>
                    <strong>{details.primaryMuscles.join(' · ') || 'Not set'}</strong>
                  </div>
                  {details.secondaryMuscles.length > 0 && (
                    <div>
                      <span className="guideLabel">Also works</span>
                      <strong>{details.secondaryMuscles.join(' · ')}</strong>
                    </div>
                  )}
                </div>

                {details.cue && (
                  <div className="techniqueCard">
                    <span className="guideLabel">Technique</span>
                    <p>{details.cue}</p>
                  </div>
                )}

                {details.alternatives.length > 0 && (
                  <div className="machineBusy">
                    <button className="busyButton" type="button" onClick={() => setShowSwaps(value => !value)}>
                      <Wrench size={17}/> {showSwaps ? 'Hide alternatives' : 'Machine busy?'}
                    </button>

                    {showSwaps && (
                      <div className="swapOptions">
                        <p>Choose an alternative for today:</p>
                        {details.alternatives.map(name => (
                          <div className="swapOptionRow" key={name}>
                            <button className="swapDemoButton" type="button" onClick={() => showDemo(name)}>
                              <Play size={15}/> Demo
                            </button>
                            <button
                              className="swapChoiceButton"
                              type="button"
                              onClick={() => {
                                replaceExercise(index, name)
                                setShowSwaps(false)
                              }}
                            >
                              <strong>{name}</strong>
                              <span>Use this exercise</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {exercise.isSwap && exercise.originalName && (
                      <button className="restoreButton" type="button" onClick={() => restoreExercise(index)}>
                        <RefreshCw size={15}/> Restore {exercise.originalName}
                      </button>
                    )}
                  </div>
                )}

                <div className="grid">
                  <SelectField
                    label="Equipment"
                    value={exercise.equipment}
                    options={exercise.equipmentOptions || equipmentOptions}
                    onChange={value => update(index, 'equipment', value)}
                  />
                  {!isBodyweight && (
                    <SelectField
                      label="Weight unit"
                      value={exercise.weightUnit || 'kg'}
                      options={weightUnitOptions}
                      onChange={value => update(index, 'weightUnit', value)}
                    />
                  )}
                </div>

              </div>
            )}

            <button type="button" className="completeBtn" onClick={() => toggleComplete(index)}>
              <Check size={18}/> {exercise.isComplete ? 'Reopen exercise' : 'Mark exercise complete'}
            </button>
          </>
        )}
      </div>

      {demoExercise && (
        <ExerciseDemoModal
          exerciseName={demoExercise.name}
          demoQuery={demoExercise.demoQuery}
          onClose={() => setDemoExercise(null)}
        />
      )}
    </>
  )
}

function WorkoutReplay({ previous, best }) {
  const previousSets = getPreviousSets(previous)
  if (!previousSets.length && !best) {
    return (
      <div className="replayBox compactReplayBox">
        <span className="replayLabel">Previous workout</span>
        <p className="muted">No previous result logged for this exercise.</p>
      </div>
    )
  }

  return (
    <div className="replayBox compactReplayBox">
      <div className="replayHeading">
        <div>
          <span className="replayLabel">Previous workout</span>
          {previous?.workoutDate && <small>{formatReplayDate(previous.workoutDate)}</small>}
        </div>
        <div className="replayBest">
          <span className="replayLabel">Best</span>
          <strong>{best?.display || '—'}</strong>
        </div>
      </div>
      {previousSets.length > 0 && (
        <div className="replaySets">
          {previousSets.map((set, setIndex) => (
            <div className="replaySet" key={setIndex}>
              <span>Set {setIndex + 1}</span>
              <strong>{set}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function getPreviousSets(previous) {
  if (!previous) return []
  const weights = [1, 2, 3, 4, 5, 6].map(index => previous[`weight_${index}`])
  const reps = [1, 2, 3, 4, 5, 6].map(index => previous[`set_${index}`])
  return reps.map((rep, index) => {
    if (!rep) return null
    const weight = weights[index] || previous.weight
    return weight ? `${weight} × ${rep}` : `${rep}`
  }).filter(Boolean)
}

function formatReplayDate(dateValue) {
  const date = new Date(`${dateValue}T12:00:00`)
  if (Number.isNaN(date.getTime())) return dateValue
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function CoachCard({ recommendation }) {
  return (
    <div className={`coachRecommendation coach-${recommendation.tone}`}>
      <div className="coachRecommendationHeader">
        <span>Coach recommendation</span>
        <strong>{recommendation.action}</strong>
      </div>
      <p className="coachTarget">{recommendation.target}</p>
      <p className="coachReason">{recommendation.reason}</p>
      <div className="confidence">
        <span>Based on your logged sets and recovery</span>
      </div>
    </div>
  )
}
