'use strict';

const config = require('./config');

class RateLimiter {
  constructor() {
    this.buckets = new Map();
  }

  isLimited(socket) {
    const now = Date.now();
    let bucket = this.buckets.get(socket);

    if (!bucket || now > bucket.reset) {
      bucket = { count: 0, reset: now + config.RATE_LIMIT_WINDOW };
    }

    bucket.count++;
    this.buckets.set(socket, bucket);

    return bucket.count > config.RATE_LIMIT_MAX;
  }

  remove(socket) {
    this.buckets.delete(socket);
  }
}

module.exports = RateLimiter;
