import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from './server.mjs'
import { getNextWorkout } from '../src/utils/workout.js'

test('serves the Home Assistant build and persists workout history', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'strength-journey-test-'))
  const databasePath = join(directory, 'test.sqlite')
  let server
  let url

  async function start(ingressPeer = '127.0.0.1') {
    server = await createApp({ databasePath, ingressPeer })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    url = `http://127.0.0.1:${server.address().port}`
  }

  async function stop() {
    const current = server
    server = undefined
    if (current) await new Promise((resolve, reject) =>
      current.close(error => error && error.code !== 'ERR_SERVER_NOT_RUNNING' ? reject(error) : resolve()))
  }

  function send(path, payload, appHeader = true) {
    return fetch(`${url}/api/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(appHeader ? { 'X-Strength-Journey': '1' } : {}) },
      body: JSON.stringify(payload)
    })
  }

  const workout = {
    id: 'existing-workout', date: '2026-12-01', name: 'Upper Pull & Core',
    createdAt: '2026-12-02T13:00:00Z', notes: 'Imported',
    exercises: [{ exercise_name: 'Leg Press', weight_1: '80 kg', set_1: '10' }]
  }
  const backup = {
    format: 'strength-journey-backup',
    workouts: [workout],
    body: [{ update_date: '2026-12-01', weight_kg: 87.5 }]
  }

  try {
    await start()
    const page = await (await fetch(url, { headers: { 'X-Ingress-Path': '/api/hassio_ingress/test-token' } })).text()
    assert.match(page, /<base href="\/api\/hassio_ingress\/test-token\/">/)
    const asset = page.match(/src="\.\/(assets\/[^"]+\.js)"/)?.[1]
    assert.ok(asset)
    const script = await fetch(`${url}/${asset}`)
    assert.equal(script.status, 200)
    assert.match(await script.text(), /Home Assistant storage/)
    assert.equal((await send('restore', backup, false)).status, 415)

    const restore = await send('restore', backup)
    assert.equal(restore.status, 200)
    assert.deepEqual(await restore.json(), { workouts: 1, bodyUpdates: 1 })
    assert.deepEqual(await (await send('restore', backup)).json(), { workouts: 0, bodyUpdates: 0 })

    const failedRestore = await send('restore', {
      ...backup,
      workouts: [{ ...workout, id: 'rollback', date: '2026-12-03' }],
      body: [{ update_date: '2026-12-03', weight_kg: -1 }]
    })
    assert.equal(failedRestore.status, 400)

    let history = await (await fetch(`${url}/api/history`)).json()
    assert.equal(history.workouts.length, 1)
    assert.equal(history.workouts[0].createdAt, '2026-12-02T13:00:00.000Z')
    assert.equal(getNextWorkout(history.workouts).name, 'Full Body Strength')

    const original = history.workouts[0]
    const incorrect = await send('workout/edit', { ...original, exercises: [{ ...original.exercises[0], set_1: '-1' }] })
    assert.equal(incorrect.status, 400)
    const corrected = { ...original, exercises: [{ ...original.exercises[0], set_1: '8' }] }
    const edit = await send('workout/edit', corrected)
    assert.equal(edit.status, 200)
    const edited = await edit.json()
    assert.equal(edited.createdAt, original.createdAt)
    assert.equal(edited.exercises[0].set_1, '8')
    assert.equal((await send('workout/edit', original)).status, 409)
    assert.equal((await send('workout/edit', { ...original, id: 'missing' })).status, 404)

    const session = { ...workout, id: 'new-draft', date: '2026-12-08', name: 'Full Body Strength' }
    assert.equal((await send('workout', session)).status, 200)
    assert.equal((await send('workout', session)).status, 200)
    assert.equal((await send('body', { update_date: session.date, weight_kg: '87' })).status, 200)
    await stop()

    await start()
    history = await (await fetch(`${url}/api/history`)).json()
    assert.deepEqual(history.workouts.map(item => item.id), ['existing-workout', 'new-draft'])
    assert.equal(history.workouts[0].exercises[0].set_1, '8')
    assert.deepEqual(history.body.map(item => item.weight_kg), [87.5, 87])
    assert.equal(getNextWorkout(history.workouts).name, 'Lower Body & Push')
    await stop()

    await start('172.30.32.2')
    assert.equal((await fetch(url, { headers: { 'X-Forwarded-For': '172.30.32.2' } })).status, 403)
  } finally {
    await stop()
    await rm(directory, { recursive: true, force: true })
  }
})
