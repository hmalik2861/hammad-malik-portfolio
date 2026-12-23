const assert = require('node:assert/strict');
const { test } = require('node:test');
const { SensorFleet } = require('./sensor-simulator/sensor-fleet.cjs');

test('A 5000 ms threshold marks a sensor stale at exactly 5000 ms of age', () => {
  const fleet = new SensorFleet(['pump-pressure'], 5000);
  fleet.record('pump-pressure', 1000, 4.2);

  assert.equal(fleet.snapshot(5999)[0].status, 'fresh');
  assert.equal(fleet.snapshot(6000)[0].status, 'stale');
  assert.equal(fleet.snapshot(6001)[0].status, 'stale');
});

test('Late and duplicate readings leave the last reading and its age intact', () => {
  const fleet = new SensorFleet(['pump-pressure'], 5000);
  assert.equal(fleet.record('pump-pressure', 2000, 4.4), true);
  assert.equal(fleet.record('pump-pressure', 500, 4.1), false);
  assert.equal(fleet.record('pump-pressure', 2000, 99), false);

  assert.deepEqual(fleet.snapshot(7000)[0], {
    sensorId: 'pump-pressure',
    status: 'stale',
    measuredAtMs: 2000,
    ageMs: 5000,
    value: 4.4,
  });
});

test('A new reading restores a stale sensor to fresh', () => {
  const fleet = new SensorFleet(['pump-pressure'], 5000);
  fleet.record('pump-pressure', 1000, 4.2);
  assert.equal(fleet.snapshot(7000)[0].status, 'stale');

  assert.equal(fleet.record('pump-pressure', 7000, 4.5), true);
  const [reading] = fleet.snapshot(7000);
  assert.equal(reading.status, 'fresh');
  assert.equal(reading.ageMs, 0);
  assert.equal(reading.value, 4.5);
});

test('Readings update only their own sensor and preserve the no-data state', () => {
  const fleet = new SensorFleet(['pump-pressure', 'tank-temperature', 'motor-vibration'], 5000);
  fleet.record('pump-pressure', 1000, 4.2);
  fleet.record('tank-temperature', 3800, 63.5);

  const readings = fleet.snapshot(6000);
  assert.deepEqual(readings.map(({ status }) => status), ['stale', 'fresh', 'no data']);
  assert.equal(readings[2].ageMs, null);
});
