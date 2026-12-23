# Industrial sensor staleness simulator

The simulator advances a virtual clock for sample pump, tank, and motor sensors. Each sensor keeps its newest reading by measurement timestamp. A reading becomes stale when its age reaches 5,000 ms. Older and duplicate timestamps leave the newest reading intact, and sensors awaiting their first reading show `no data`.

Run both commands from the repository root with Node.js 24:

```sh
node examples/sensor-simulator/simulate.cjs
node --test --test-reporter=spec examples/sensor-simulator.test.cjs
```

In the simulation, pump pressure is fresh at 4,999 ms, stale at 5,000 ms, and fresh after a new reading at 5,200 ms. The subsequently received reading measured at 4,800 ms is rejected. Expect four passing tests covering the threshold, late and duplicate readings, recovery, and independent sensor state.
