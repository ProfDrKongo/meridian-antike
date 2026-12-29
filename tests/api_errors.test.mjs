import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatNetworkError,
  formatSaveLoadError,
  parseApiErrorResponse,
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
