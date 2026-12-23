const { SensorFleet } = require('./sensor-fleet.cjs');

const fleet = new SensorFleet(['pump-07/pressure', 'tank-02/temperature', 'motor-03/vibration'], 5000);
fleet.record('pump-07/pressure', 0, 4.2);
fleet.record('tank-02/temperature', 2000, 63.5);

for (const atMs of [4999, 5000]) {
  console.log(`Readings at ${atMs} ms`);
  console.table(fleet.snapshot(atMs));
}

const sensorId = 'pump-07/pressure';
fleet.record(sensorId, 5200, 4.4);
const acceptedLateReading = fleet.record(sensorId, 4800, 4.1);
console.log(`Accepted late reading measured at 4800 ms? ${acceptedLateReading}`);
console.log('Readings at 5200 ms');
console.table(fleet.snapshot(5200));
