import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Activity, AlertTriangle, BarChart3, CheckCircle2, Dumbbell, Home, LoaderCircle, RefreshCw, Settings as SettingsIcon } from 'lucide-react'
import { supabase, supabaseConfigError } from './supabase'
import { isHomeAssistant, requestHomeAssistant } from './homeAssistant'
import { profile } from './seed'
import Dashboard from './components/Dashboard'
import Workout from './components/Workout'
import History from './components/History'
import Progress from './components/Progress'
import Settings from './components/Settings'
import WorkoutSummary from './components/WorkoutSummary'
import {
  createWorkoutDraft,
  getLatestWorkout,
  getNextWorkout,
  getTemplateByName,
  hasWorkoutDraftProgress,
  prefillWorkoutDraft,
  loadStoredWorkoutDraft,
  today,
  workoutDraftKey
} from './utils/workout'
import { chooseProfileId } from './utils/profile'
import { buildCloudWorkoutSets } from './utils/cloudPayload'
import { createRestorePlan } from './utils/backup'
import { loggedSets } from './utils/trainingReview'

const storageName = isHomeAssistant ? 'Home Assistant' : 'Supabase'

export default function App() {
  const [tab, setTab] = useState('home')
  const [sessionSummary, setSessionSummary] = useState(null)
  const [savingWorkout, setSavingWorkout] = useState(false)
  const saveInProgress = useRef(false)
  const [workouts, setWorkouts] = useState([])
  const [body, setBody] = useState([])
  const [cloudState, setCloudState] = useState({
    status: 'loading',
    message: `Loading workout history from ${storageName}...`
  })
  const [workoutDraft, setWorkoutDraft] = useState(loadStoredWorkoutDraft)
  const loadRequestId = useRef(0)
  const hasLoadedCloudData = useRef(false)

  useEffect(() => {
    loadCloudData()
  }, [])

  const nextWorkout = useMemo(() => getNextWorkout(workouts), [workouts])
  const latestWorkout = useMemo(() => getLatestWorkout(workouts), [workouts])

  const currentWorkout = useMemo(() => {
    if (workoutDraft?.workoutName) {
      return getTemplateByName(workoutDraft.workoutName) || nextWorkout
    }
    return nextWorkout
  }, [nextWorkout, workoutDraft?.workoutName])

  useEffect(() => {
    if (cloudState.status === 'loading') return

    setWorkoutDraft(existingDraft => {
      if (!existingDraft) {
        return createWorkoutDraft(nextWorkout, latestWorkout?.id || null)
      }

      const draftMatchesSchedule = existingDraft.workoutName === nextWorkout.name
      if (draftMatchesSchedule || hasWorkoutDraftProgress(existingDraft)) {
        return existingDraft
      }

      return createWorkoutDraft(nextWorkout, latestWorkout?.id || null)
    })
  }, [cloudState.status, latestWorkout?.id, nextWorkout.name])

  useEffect(() => {
    if (workoutDraft) {
      localStorage.setItem(workoutDraftKey, JSON.stringify(workoutDraft))
    } else {
      localStorage.removeItem(workoutDraftKey)
    }
  }, [workoutDraft])

  function requireSupabase() {
    if (supabaseConfigError) throw supabaseConfigError
    return supabase
  }

  async function ensureProfile({ createIfMissing = false } = {}) {
    const client = requireSupabase()
    const cachedProfileId = localStorage.getItem('sj_profile_id')
    const { data: matchingProfiles, error: profileError } = await client
      .from('profiles')
      .select('id, created_at')
      .eq('name', profile.name)

    if (profileError) throw profileError

    if (matchingProfiles?.length) {
      const profileIds = matchingProfiles.map(item => item.id)
      const { data: workoutReferences, error: referenceError } = await client
        .from('workouts')
        .select('id, profile_id')
        .in('profile_id', profileIds)

      if (referenceError) throw referenceError

      const resolvedProfileId = chooseProfileId(
        matchingProfiles,
        workoutReferences,
        cachedProfileId
      )

      localStorage.setItem('sj_profile_id', resolvedProfileId)
      return resolvedProfileId
    }

    if (!createIfMissing) {
      throw new Error(`No cloud profile was found for ${profile.name}.`)
    }

    const { data, error } = await client
      .from('profiles')
      .insert({
        name: profile.name,
        age: profile.age,
        gym: profile.gym,
        goal: profile.goal,
        starting_weight_kg: profile.startingWeightKg,
        target_weight_kg: profile.targetWeightKg
      })
      .select()
      .single()

    if (error) throw error

    localStorage.setItem('sj_profile_id', data.id)
    return data.id
  }

  async function loadCloudData() {
    const requestId = ++loadRequestId.current

    try {
      setCloudState({
        status: 'loading',
        message: hasLoadedCloudData.current
          ? `Refreshing workout history from ${storageName}...`
          : `Loading workout history from ${storageName}...`
      })

      if (isHomeAssistant) {
        const history = await requestHomeAssistant('history')
        if (requestId !== loadRequestId.current) return
        setWorkouts(history.workouts)
        setBody(history.body)
        hasLoadedCloudData.current = true
        setCloudState({
          status: 'connected',
          message: `Home Assistant connected · ${history.workouts.length} workouts loaded`
        })
        return
      }

      const client = requireSupabase()
      const pid = await ensureProfile()

      const { data: cloudWorkouts, error: workoutError } = await client
        .from('workouts')
        .select('id, workout_date, workout_name, notes, created_at, workout_sets(*)')
        .eq('profile_id', pid)
        .order('workout_date', { ascending: true })

      if (workoutError) throw workoutError

      const { data: bodyRows, error: bodyError } = await client
        .from('body_updates')
        .select('*')
        .eq('profile_id', pid)
        .order('update_date', { ascending: true })

      if (bodyError) throw bodyError
      if (requestId !== loadRequestId.current) return

      setWorkouts((cloudWorkouts || []).map(workout => ({
        id: workout.id,
        date: workout.workout_date,
        createdAt: workout.created_at,
        name: workout.workout_name,
        notes: workout.notes,
        exercises: workout.workout_sets || []
      })))
      setBody(bodyRows || [])
      hasLoadedCloudData.current = true
      setCloudState({
        status: 'connected',
        message: `Cloud connected · ${cloudWorkouts?.length || 0} workouts loaded`
      })
    } catch (error) {
      if (requestId !== loadRequestId.current) return

      setCloudState({
        status: 'error',
        message: hasLoadedCloudData.current
          ? `Refresh failed. Showing the last history loaded in this session. ${error.message}`
          : `Workout history could not be loaded. No sample or cached workouts are being shown. ${error.message}`
      })
    }
  }

  const bests = useMemo(() => {
    const output = {}

    for (const workout of workouts) {
      for (const exercise of workout.exercises || []) {
        const name = exercise.exercise_name?.trim()
        if (!name) continue
        for (const set of loggedSets(exercise)) {
          const kg = set.weight === null ? 0 : set.weight * (set.unit === 'lb' ? 0.45359237 : 1)
          const score = (kg || 1) * set.reps
          if (!output[name] || score > output[name].score) {
            output[name] = {
              display: `${set.weight === null ? exercise.equipment || '' : `${set.weight} ${set.unit}`} × ${set.reps}`.trim(),
              score,
              weight: kg
            }
          }
        }
      }
    }

    return output
  }, [workouts])

  const previousByExercise = useMemo(() => {
    const output = Object.create(null)

    for (const workout of [...workouts].reverse()) {
      for (const exercise of workout.exercises || []) {
        const name = exercise.exercise_name?.trim()
        if (!name || output[name] || !loggedSets(exercise).length) continue

        output[name] = {
          ...exercise,
          workoutDate: workout.date,
          workoutName: workout.name,
          workoutNotes: workout.notes
        }
      }
    }

    return output
  }, [workouts])

  useEffect(() => {
    if (cloudState.status !== 'connected') return
    setWorkoutDraft(draft => draft && !hasWorkoutDraftProgress(draft)
      ? prefillWorkoutDraft(draft, previousByExercise) : draft)
  }, [cloudState.status, previousByExercise])

  const exerciseProgress = useMemo(() => {
    const output = {}

    for (const workout of workouts) {
      for (const exercise of workout.exercises || []) {
        const name = exercise.exercise_name?.trim()
        if (!name) continue

        const weights = loggedSets(exercise)
          .filter(set => set.weight > 0)
          .map(set => set.weight * (set.unit === 'lb' ? 0.45359237 : 1))

        if (!weights.length) continue

        if (!output[name]) output[name] = []
        output[name].push({
          date: formatChartDate(workout.date),
          fullDate: workout.date,
          weight: Math.max(...weights)
        })
      }
    }

    for (const name of Object.keys(output)) {
      output[name].sort((a, b) => String(a.fullDate).localeCompare(String(b.fullDate)))
    }

    return output
  }, [workouts])

  const legPressChart = exerciseProgress['Leg Press'] || []

  async function saveWorkout(formData) {
    if (saveInProgress.current) return
    saveInProgress.current = true
    setSavingWorkout(true)
    try {
      const date = today()
      const notes = formData.notes || ''
      const exercises = buildCloudWorkoutSets(formData.exercises)
      if (!exercises.some(exercise => loggedSets(exercise).length)) {
        throw new Error('Log at least one completed set before saving.')
      }
      const record = { id: workoutDraft?.saveId, date, name: currentWorkout.name, notes, exercises }
      if (isHomeAssistant) {
        await requestHomeAssistant('workout', record)
      } else {
        const client = requireSupabase()
        const pid = await ensureProfile({ createIfMissing: true })
        const { error } = await client.rpc('save_workout_with_sets', {
          p_profile_id: pid,
          p_workout_date: date,
          p_workout_name: currentWorkout.name,
          p_notes: notes,
          p_sets: exercises
        })
        if (error) throw explainDatabaseFunctionError(error)
      }

      setSessionSummary({ record: { ...record, createdAt: new Date().toISOString() }, previousWorkouts: workouts.filter(workout => workout.id !== record.id) })
      setWorkoutDraft(null)
      await loadCloudData()
      setTab('summary')
    } catch (error) {
      alert('Could not save workout: ' + error.message)
    } finally {
      saveInProgress.current = false
      setSavingWorkout(false)
    }
  }

  function resetWorkoutDraft() {
    const freshDraft = prefillWorkoutDraft(createWorkoutDraft(nextWorkout, latestWorkout?.id || null), previousByExercise)
    setWorkoutDraft(freshDraft)
    localStorage.setItem(workoutDraftKey, JSON.stringify(freshDraft))
  }

  function startScheduledWorkout() {
    setWorkoutDraft(prefillWorkoutDraft(createWorkoutDraft(nextWorkout, latestWorkout?.id || null), previousByExercise))
  }

  async function editWorkout(workout) {
    const result = await requestHomeAssistant('workout/edit', workout)
    setWorkouts(previous => previous.map(item => item.id === result.id ? result : item)
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))))
    await loadCloudData()
    return result
  }

  async function saveBody(weight, waist) {
    try {
      const update = { update_date: today(), weight_kg: weight, waist_cm: waist || null }
      if (isHomeAssistant) {
        await requestHomeAssistant('body', update)
      } else {
        const client = requireSupabase()
        const pid = await ensureProfile({ createIfMissing: true })
        const { error } = await client.from('body_updates').insert({ profile_id: pid, ...update })
        if (error) throw error
      }
      await loadCloudData()
      alert('Body update saved.')
    } catch (error) {
      alert('Could not save body update: ' + error.message)
    }
  }

  async function restoreBackup(backup) {
    if (isHomeAssistant) {
      const result = await requestHomeAssistant('restore', backup)
      await loadCloudData()
      return result
    }

    const client = requireSupabase()
    const pid = await ensureProfile({ createIfMissing: true })
    const plan = createRestorePlan(backup, workouts, body)

    if (!plan.workouts.length && !plan.bodyUpdates.length) {
      return { workouts: 0, bodyUpdates: 0 }
    }

    const { data, error } = await client.rpc('restore_strength_journey_backup', {
      p_profile_id: pid,
      p_workouts: plan.workouts,
      p_body_updates: plan.bodyUpdates
    })

    if (error) throw explainDatabaseFunctionError(error)
    await loadCloudData()

    return {
      workouts: Number(data?.workouts ?? plan.workouts.length),
      bodyUpdates: Number(data?.body_updates ?? plan.bodyUpdates.length)
    }
  }

  return (
    <div>
      <main className="app">
        <CloudStatusBanner cloudState={cloudState} onRetry={loadCloudData} />

        {tab === 'home' && (
          <Dashboard
            workouts={workouts}
            body={body}
            bests={bests}
            cloudStatus={cloudState.message}
            legPressChart={legPressChart}
            currentWorkout={currentWorkout}
          />
        )}

        {tab === 'workout' && (
          <Workout
            saving={savingWorkout}
            onSave={saveWorkout}
            bests={bests}
            previousByExercise={previousByExercise}
            currentWorkout={currentWorkout}
            workoutDraft={workoutDraft}
            setWorkoutDraft={setWorkoutDraft}
            resetWorkoutDraft={resetWorkoutDraft}
            scheduledWorkout={nextWorkout}
            startScheduledWorkout={startScheduledWorkout}
            draftIsOffSchedule={Boolean(
              cloudState.status === 'connected' &&
              workoutDraft?.workoutName &&
              workoutDraft.workoutName !== nextWorkout.name
            )}
          />
        )}

        {tab === 'summary' && sessionSummary && <WorkoutSummary {...sessionSummary}
          onHistory={() => setTab('history')} onHome={() => setTab('home')} />}

        {tab === 'history' && <History workouts={workouts} onEdit={isHomeAssistant ? editWorkout : undefined} />}

        {tab === 'progress' && (
          <Progress
            workouts={workouts}
            bests={bests}
            body={body}
            onSaveBody={saveBody}
            exerciseProgress={exerciseProgress}
          />
        )}

        {tab === 'settings' && (
          <Settings
            cloudStatus={cloudState.message}
            reload={loadCloudData}
            workouts={workouts}
            body={body}
            bests={bests}
            onRestoreBackup={restoreBackup}
          />
        )}
      </main>

      <nav className="tabbar">
        <button className={tab === 'home' ? 'active' : ''} onClick={() => setTab('home')}>
          <Home size={18}/>Home
        </button>
        <button className={tab === 'workout' ? 'active' : ''} onClick={() => setTab('workout')}>
          <Dumbbell size={18}/>Workout
        </button>
        <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>
          <Activity size={18}/>History
        </button>
        <button className={tab === 'progress' ? 'active' : ''} onClick={() => setTab('progress')}>
          <BarChart3 size={18}/>Progress
        </button>
        <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>
          <SettingsIcon size={18}/>Settings
        </button>
      </nav>
    </div>
  )
}

function explainDatabaseFunctionError(error) {
  if (error?.code === 'PGRST202' || /function|schema cache/i.test(error?.message || '')) {
    return new Error('The v0.9.2 Supabase migration has not been installed yet. No data was changed.')
  }
  return error
}

function CloudStatusBanner({ cloudState, onRetry }) {
  const Icon = cloudState.status === 'connected'
    ? CheckCircle2
    : cloudState.status === 'error'
      ? AlertTriangle
      : LoaderCircle

  return (
    <section
      className={`cloudBanner cloudBanner-${cloudState.status}`}
      role={cloudState.status === 'error' ? 'alert' : 'status'}
    >
      <Icon className={cloudState.status === 'loading' ? 'cloudSpinner' : ''} size={20} />
      <p>{cloudState.message}</p>
      {cloudState.status === 'error' && (
        <button type="button" onClick={onRetry}>
          <RefreshCw size={16} /> Retry
        </button>
      )}
    </section>
  )
}

function formatChartDate(dateValue) {
  if (!dateValue) return ''
  const date = new Date(`${dateValue}T12:00:00`)
  if (Number.isNaN(date.getTime())) return dateValue
  return date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short'
  })
}
