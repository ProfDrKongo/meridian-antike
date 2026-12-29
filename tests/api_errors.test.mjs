import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatNetworkError,
  formatSaveLoadError,
  isUnitQueueAction,
  parseApiErrorResponse,
  reconcileDraftPlan,
  targetsUncommittedCity,
} from '../ui/api-errors.mjs'

test('parseApiErrorResponse handles plain-text 500, JSON details, 404, and 503 cleanly', () => {
  const err500 = parseApiErrorResponse(500, 'Internal Server Error')
  assert.equal(err500.status, 500)
  assert.match(err500.message, /Serverfehler \(HTTP 500\): Internal Server Error/)

  const err400 = parseApiErrorResponse(400, JSON.stringify({detail: 'Ungültiger Spielstand'}))
  assert.equal(err400.status, 400)
  assert.equal(err400.message, 'Anfrage oder Spielstand abgelehnt (HTTP 400): Ungültiger Spielstand')

  const err422 = parseApiErrorResponse(422, JSON.stringify({detail: [{msg: 'field required'}]}))
  assert.equal(err422.status, 422)
  assert.equal(err422.message, 'Anfrage oder Spielstand abgelehnt (HTTP 422): field required')

  const err404 = parseApiErrorResponse(404, '')
  assert.equal(err404.status, 404)
  assert.match(err404.message, /nicht gefunden \(HTTP 404\)/)

  const err503 = parseApiErrorResponse(503, 'Service Unavailable')
  assert.equal(err503.status, 503)
  assert.match(err503.message, /kurzzeitig nicht erreichbar \(HTTP 503\)/)
})

test('formatNetworkError flags fetch and abort failures as network errors', () => {
  const fetchErr = formatNetworkError(new TypeError('Failed to fetch'))
  assert.equal(fetchErr.isNetworkError, true)
  assert.match(fetchErr.message, /momentan nicht erreichbar/)

  const abortErr = new Error('The operation was aborted')
  abortErr.name = 'AbortError'
  const mappedAbort = formatNetworkError(abortErr)
  assert.equal(mappedAbort.isNetworkError, true)

  const otherErr = formatNetworkError(new Error('Sonstiges'))
  assert.equal(otherErr.isNetworkError, false)
  assert.equal(otherErr.message, 'Sonstiges')
})

test('formatSaveLoadError clears rejected saves but keeps save on temporary network errors', () => {
  const netErr = formatNetworkError(new TypeError('Failed to fetch'))
  const netResult = formatSaveLoadError(netErr)
  assert.equal(netResult.shouldClearSave, false)
  assert.match(netResult.message, /momentan nicht erreichbar/)

  const saveErr = new Error('Serverfehler (HTTP 500): Internal Server Error')
  saveErr.status = 500
  const saveResult = formatSaveLoadError(saveErr)
  assert.equal(saveResult.shouldClearSave, true)
  assert.match(saveResult.message, /HTTP 500/)
  assert.match(saveResult.message, /neue Partie starten/)
})

test('isUnitQueueAction and reconcileDraftPlan discard stale MOVE drafts on 409, foreign turn, and ROUND_CYCLE', () => {
  const move = {type: 'MOVE', unit: 'A1', to: 17}
  const produce = {type: 'PRODUCE', city: '37', item: 'Bote'}
  assert.equal(isUnitQueueAction(move), true)
  assert.equal(isUnitQueueAction(produce), false)
  assert.equal(isUnitQueueAction({type: 'RESEARCH', tech: 'Archiv'}), false)

  // Same own turn with no conflict -> preserved.
  const kept = reconcileDraftPlan([move], {
    prevTurnKey: 'g1:3:A', nextTurnKey: 'g1:3:A', isOwnLiveTurn: true, conflictStatus: 0,
  })
  assert.equal(kept.dropped, false)
  assert.deepEqual(kept.plan, [move])

  // ROUND_CYCLE -> stale MOVE dropped.
  const cycle = reconcileDraftPlan([move], {
    prevTurnKey: 'g1:3:A', nextTurnKey: 'g1:4:A', isOwnLiveTurn: true, conflictStatus: 0,
  })
  assert.equal(cycle.dropped, true)
  assert.equal(cycle.reason, 'round_cycle')
  assert.deepEqual(cycle.plan, [])

  // Foreign turn -> stale MOVE dropped.
  const foreign = reconcileDraftPlan([move], {
    prevTurnKey: 'g1:3:A', nextTurnKey: 'g1:3:B', isOwnLiveTurn: false, conflictStatus: 0,
  })
  assert.equal(foreign.dropped, true)
  assert.equal(foreign.reason, 'foreign_turn')
  assert.deepEqual(foreign.plan, [])

  // HTTP 409 conflict -> stale MOVE dropped immediately.
  const conflict = reconcileDraftPlan([move], {
    prevTurnKey: 'g1:3:A', nextTurnKey: 'g1:3:A', isOwnLiveTurn: true, conflictStatus: 409,
  })
  assert.equal(conflict.dropped, true)
  assert.equal(conflict.reason, 'conflict_409')
  assert.deepEqual(conflict.plan, [])
})

test('targetsUncommittedCity keeps newly founded draft cities on preview instead of /api/manage', () => {
  const persisted = new Set(['37'])
  const draftProduce = [{type: 'PRODUCE', city: '70', item: 'Heilhaus'}]
  const existingProduce = [{type: 'PRODUCE', city: '37', item: 'Heilhaus'}]
  const research = [{type: 'RESEARCH', tech: 'Optik'}]

  assert.equal(targetsUncommittedCity(draftProduce, persisted, [{type: 'FOUND_CITY', unit: 'A2'}]), true)
  assert.equal(targetsUncommittedCity(existingProduce, persisted, [{type: 'FOUND_CITY', unit: 'A2'}]), false)
  assert.equal(targetsUncommittedCity(research, persisted, [{type: 'FOUND_CITY', unit: 'A2'}]), false)
  assert.equal(targetsUncommittedCity(draftProduce, new Set(), [{type: 'FOUND_CITY', unit: 'A2'}]), true)
  assert.equal(targetsUncommittedCity(draftProduce, new Set(), [{type: 'ATTACK', unit: 'A2', target: 'cities:70'}]), true)
  assert.equal(targetsUncommittedCity(draftProduce, new Set(), [{type: 'MOVE', unit: 'A1', to: 70}]), false)
})
