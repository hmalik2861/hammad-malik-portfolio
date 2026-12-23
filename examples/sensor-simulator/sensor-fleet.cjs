function requireTimestamp(ms) {
  if (!Number.isSafeInteger(ms) || ms < 0) {
    throw new RangeError('Timestamp must be a nonnegative integer in milliseconds');
  }
}

class SensorFleet {
  #samples = new Map();
  #staleAfterMs;

  constructor(sensorIds, staleAfterMs) {
    if (!Number.isSafeInteger(staleAfterMs) || staleAfterMs <= 0) {
      throw new RangeError('Stale threshold must be a positive integer in milliseconds');
    }

    this.#staleAfterMs = staleAfterMs;
    for (const id of sensorIds) {
      this.#samples.set(id, null);
    }
  }

  record(sensorId, measuredAtMs, value) {
    if (!this.#samples.has(sensorId)) {
      throw new RangeError(`Unknown sensor "${sensorId}"`);
    }
    requireTimestamp(measuredAtMs);
    if (!Number.isFinite(value)) {
      throw new TypeError('Sensor value must be finite');
    }

    const previous = this.#samples.get(sensorId);
    if (previous && measuredAtMs <= previous.measuredAtMs) {
      return false;
    }

    this.#samples.set(sensorId, { measuredAtMs, value });
    return true;
  }

  snapshot(atMs) {
    requireTimestamp(atMs);
    return Array.from(this.#samples, ([sensorId, reading]) => {
      if (reading === null) {
        return { sensorId, status: 'no data', measuredAtMs: null, ageMs: null, value: null };
      }

      const ageMs = atMs - reading.measuredAtMs;
      if (ageMs < 0) {
        throw new RangeError('Snapshot time precedes the latest reading');
      }
      const status = ageMs >= this.#staleAfterMs ? 'stale' : 'fresh';
      return { sensorId, status, ...reading, ageMs };
    });
  }
}

module.exports = { SensorFleet };
