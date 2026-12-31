import test from 'node:test'
import assert from 'node:assert/strict'
import {endMessage, victoryLines} from '../ui/victory.mjs'
import {formatVictoryRules} from '../ui/high-cultures.mjs'

test('defeat identifies the triggering turn, winner and threshold', () => {
  const text = endMessage({triggering_turn: 17, round: 18, victoryReason: 'Forschung',
    outcome_text: 'Israel hat „Signal“ erforscht.', victory_metrics: {Wissen: [85,85]}})
  assert.match(text, /Runde 17.*Israel.*Signal.*85\/85/)
})

test('end report shows Signal status and active progress even after another victory', () => {
  const frame = {round: 30, victory_type: 'round_limit', victory_progress: {science: null}}
  assert.match(endMessage(frame), /Signal.*deaktiviert/)
  frame.victory_progress.science = {name: 'Maya', science: {Wissen: [70,85]}}
  assert.match(endMessage(frame), /Signal.*aktiv.*Maya.*70\/85/)
})

test('victory preview distinguishes disabled goals and shows the AI leader', () => {
  const frame = {round: 17, victory_progress: {conquest: 5, culture: null, limit: 30,
    science: {name: 'Israel', science: {Wissen: [66,85]}}}}
  const text = victoryLines(frame).join(' ')
  assert.match(text, /Israel.*66\/85.*Kultursieg.*deaktiviert.*Remis nach Runde 30/)
  frame.victory_progress.science = null
  assert.match(formatVictoryRules(frame), /Forschungssieg.*aus.*Kultursieg aus.*30/)
})
