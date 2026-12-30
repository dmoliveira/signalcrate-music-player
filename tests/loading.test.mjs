import test from 'node:test'
import assert from 'node:assert/strict'
import { folderReading, bufferedReading, progressText } from '../src/loading.ts'

test('a known workload estimates remaining time from completed work and elapsed time', () => {
  const task = folderReading('Music', 4, 38, 10, 'Music/Album')
  assert.equal(task.item, 'Music/Album')
  assert.deepEqual(progressText(task, 8000), { percent: 40, time: '~0:12 left' })
  assert.equal(progressText({ ...task, done: 10 }, 20000).percent, 100)
  assert.equal(progressText({ ...task, done: 0 }, 2000).time, '0:02 elapsed')
})

test('live streams and unknown totals use elapsed time while finite media reports buffered coverage', () => {
  assert.deepEqual(progressText({ label: 'Connecting' }, 4000), { percent: undefined, time: '0:04 elapsed' })
  assert.equal(progressText(folderReading('Music', 4, 38), 1000).percent, undefined)
  const media = bufferedReading('Song', [[0, 10], [20, 30]], 100)
  assert.deepEqual(progressText(media, 5000), { percent: 20, time: '0:05 elapsed' })
  assert.equal(progressText(bufferedReading('Live', [[0, 10]], Infinity), 1000).percent, undefined)
})
