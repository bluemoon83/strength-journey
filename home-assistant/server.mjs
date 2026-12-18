import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { readFile, mkdir } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { createRestorePlan, parseBackup } from '../src/utils/backup.js'

const defaultAssets = fileURLToPath(new URL('../dist-ha/', import.meta.url))
const contentTypes = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2'
}
const maxUploadSize = 20 * 1024 * 1024

class RequestError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

function date(value) {
  const parsed = new Date(value)
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== value) {
    throw new RequestError('A valid date is required.')
  }
  return value
}

function workout(input, importing = false) {
  if (typeof input?.name !== 'string' || !input.name.trim() ||
      !Array.isArray(input.exercises) || input.exercises.some(exercise =>
        typeof exercise?.exercise_name !== 'string' || !exercise.exercise_name.trim() ||
        Object.values(exercise).some(value =>
          value !== null && !['string', 'number', 'boolean'].includes(typeof value)))) {
    throw new RequestError('A workout needs a name and valid exercises.')
  }

  const timestamp = importing && typeof input.createdAt === 'string' ? Date.parse(input.createdAt) : NaN
  return {
    id: typeof input.id === 'string' && input.id ? input.id : randomUUID(),
    date: date(input.date),
    name: input.name,
    notes: typeof input.notes === 'string' ? input.notes : '',
    createdAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString()
      : importing ? '' : new Date().toISOString(),
    exercises: input.exercises
  }
}

function measurement(value, label, optional = false) {
  if (value == null || (typeof value === 'string' && !value.trim())) {
    if (optional) return null
    throw new RequestError(`${label} is required.`)
  }
  const number = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(number) || number <= 0) {
    throw new RequestError(`${label} must be a positive number.`)
  }
  return number
}

function bodyUpdate(input, importing = false) {
  return {
    id: randomUUID(),
    update_date: date(input?.update_date),
    weight_kg: measurement(input.weight_kg, 'Weight', importing),
    waist_cm: measurement(input.waist_cm, 'Waist', true)
  }
}

async function readJson(request) {
  if (request.headers['x-strength-journey'] !== '1' ||
      request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new RequestError('A Strength Journey JSON request is required.', 415)
  }
  const chunks = []
  let size = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    if (size > maxUploadSize) {
      request.resume()
      throw new RequestError('The upload is larger than 20 MB.', 413)
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  response.end(JSON.stringify(body))
}

export async function createApp({ databasePath, assets = defaultAssets, ingressPeer = '172.30.32.2' }) {
  await mkdir(dirname(databasePath), { recursive: true })
  const index = await readFile(join(assets, 'index.html'), 'utf8')
  const db = new DatabaseSync(databasePath)
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS workouts (id TEXT NOT NULL UNIQUE, date TEXT NOT NULL, created_at TEXT NOT NULL, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS body_updates (id TEXT NOT NULL UNIQUE, date TEXT NOT NULL, payload TEXT NOT NULL);
  `)
  const listWorkouts = db.prepare('SELECT payload FROM workouts ORDER BY date, created_at, rowid')
  const listBody = db.prepare('SELECT payload FROM body_updates ORDER BY date, rowid')
  const insertWorkout = db.prepare('INSERT INTO workouts VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING')
  const insertBody = db.prepare('INSERT INTO body_updates VALUES (?, ?, ?)')
  const selectWorkout = db.prepare('SELECT payload FROM workouts WHERE id = ?')
  const updateWorkout = db.prepare('UPDATE workouts SET date = ?, payload = ? WHERE id = ?')
  const history = () => ({
    workouts: listWorkouts.all().map(row => JSON.parse(row.payload)),
    body: listBody.all().map(row => JSON.parse(row.payload))
  })
  const saveWorkout = record => insertWorkout.run(record.id, record.date, record.createdAt, JSON.stringify(record))
  const saveBody = record => insertBody.run(record.id, record.update_date, JSON.stringify(record))

  function editWorkout(input) {
    if (typeof input?.id !== 'string' || !input.id) throw new RequestError('Workout ID is required.')
    const row = selectWorkout.get(input.id)
    if (!row) throw new RequestError('Workout no longer exists.', 404)
    const current = JSON.parse(row.payload)
    if ((current.updatedAt || '') !== (input.updatedAt || '')) {
      throw new RequestError('This workout was changed elsewhere. Reload history before editing.', 409)
    }
    const validated = workout(input, true)
    for (const exercise of validated.exercises) {
      for (let number = 1; number <= 6; number++) {
        const reps = String(exercise[`set_${number}`] ?? '').trim()
        const weight = String(exercise[`weight_${number}`] ?? '').trim()
        if (reps && (!/^\d+(?:\.\d+)?$/.test(reps) || !Number.isFinite(Number(reps)) || Number(reps) <= 0)) {
          throw new RequestError('Set results must be positive numbers or blank.')
        }
        if (weight && !/^\d+(?:\.\d+)?\s*(kg|lb|lbs)?$/i.test(weight)) {
          throw new RequestError('Weights must be numerical loads or blank.')
        }
      }
    }
    const record = { ...current, ...validated, createdAt: current.createdAt, updatedAt: randomUUID() }
    updateWorkout.run(record.date, JSON.stringify(record), record.id)
    return record
  }

  function restore(backup) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const existing = history()
      const plan = createRestorePlan(backup, existing.workouts, existing.body, { preserveMetadata: true })
      let workouts = 0
      for (const entry of plan.workouts) {
        const record = workout({
          id: entry.id, date: entry.workout_date, name: entry.workout_name,
          createdAt: entry.createdAt, notes: entry.notes, exercises: entry.sets
        }, true)
        workouts += saveWorkout(record).changes
      }
      for (const entry of plan.bodyUpdates) saveBody(bodyUpdate(entry, true))
      db.exec('COMMIT')
      return { workouts, bodyUpdates: plan.bodyUpdates.length }
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    if (request.socket.remoteAddress !== ingressPeer) {
      return json(response, 403, { error: 'Open Strength Journey from Home Assistant.' })
    }
    const path = request.url.split('?')[0]
    try {
      if (request.method === 'GET' && path === '/api/history') return json(response, 200, history())
      if (request.method === 'GET' && (path === '/' || path === '/index.html')) {
        const ingressPath = request.headers['x-ingress-path']
        const base = typeof ingressPath === 'string' && /^\/(?:[\w-]+\/)*[\w-]+\/?$/.test(ingressPath)
          ? ingressPath.replace(/\/?$/, '/') : './'
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        return response.end(index.replace('<head>', `<head><base href="${base}">`))
      }
      if (request.method === 'GET' && /^\/assets\/[\w.-]+$/.test(path)) {
        const type = contentTypes[extname(path)]
        if (type) {
          const file = await readFile(join(assets, path.slice(1)))
          response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' })
          return response.end(file)
        }
      }
      if (request.method === 'POST' && ['/api/workout', '/api/workout/edit', '/api/body', '/api/restore'].includes(path)) {
        const raw = await readJson(request)
        if (path === '/api/restore') {
          let backup
          try { backup = parseBackup(raw) } catch (error) { throw new RequestError(error.message) }
          return json(response, 200, restore(backup))
        }
        let payload
        try { payload = JSON.parse(raw) } catch { throw new RequestError('Invalid JSON.') }
        if (path === '/api/workout/edit') return json(response, 200, editWorkout(payload))
        if (path === '/api/workout') saveWorkout(workout(payload))
        else saveBody(bodyUpdate(payload))
        return json(response, 200, { saved: true })
      }
      return json(response, 404, { error: 'Not found.' })
    } catch (error) {
      if (error instanceof RequestError) return json(response, error.status, { error: error.message })
      if (error.code === 'ENOENT') return json(response, 404, { error: 'Not found.' })
      console.error('Strength Journey request failed:', error.code || error.name)
      return json(response, 500, { error: 'The local database request failed. Check the Home Assistant app log.' })
    }
  })
  server.on('close', () => db.close())
  return server
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await createApp({ databasePath: '/data/strength-journey.sqlite' })
  server.listen(8099, '0.0.0.0', () => console.log('Strength Journey is ready for Home Assistant Ingress.'))
}
