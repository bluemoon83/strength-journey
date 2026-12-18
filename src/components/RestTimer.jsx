import React, { useEffect, useState } from 'react'
import { Clock, Plus, RotateCcw } from 'lucide-react'
import { remainingRestSeconds } from '../utils/gymSession'

export default function RestTimer({ deadline, duration, onDuration, onStart, onStop, onExtend }) {
  const [now, setNow] = useState(Date.now)
  const remaining = remainingRestSeconds(deadline, now)
  useEffect(() => {
    setNow(Date.now())
    if (!deadline) return
    const tick = () => setNow(Date.now())
    const interval = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [deadline])
  useEffect(() => {
    if (deadline && remaining === 0 && Date.now() >= deadline) {
      try { navigator.vibrate?.([150, 100, 150]) } catch { /* Unsupported vibration API */ }
    }
  }, [deadline, remaining])

  const finished = Boolean(deadline) && !remaining
  return (
    <section className={`restTimer ${finished ? 'restFinished' : ''}`} aria-label="Rest timer">
      <div className="restTimerTop">
        <div><Clock size={18}/><strong>{finished ? 'Rest complete' : deadline ? 'Rest between sets' : 'Rest timer'}</strong></div>
        <span className="restTime" role="timer" aria-label="Rest time remaining">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
      </div>
      <div className="restControls">
        <label>Rest <select value={duration} onChange={event => onDuration(Number(event.target.value))}>
          {[30, 60, 90, 120, 180].map(seconds => <option key={seconds} value={seconds}>{seconds}s</option>)}
        </select></label>
        <button type="button" onClick={onStart}><RotateCcw size={14}/> {deadline ? 'Restart' : 'Start'}</button>
        {deadline && remaining > 0 && <button type="button" onClick={onExtend}><Plus size={14}/> 15s</button>}
        {deadline && <button type="button" onClick={onStop}>{finished ? 'Dismiss' : 'Skip'}</button>}
      </div>
      {finished && <p role="status">Ready for your next set.</p>}
    </section>
  )
}
