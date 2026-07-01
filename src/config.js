'use strict';

const config = {
  PORT: parseInt(process.env.PORT, 10) || 3000,
  HOST: process.env.HOST || '0.0.0.0',
  MAX_WAITING: parseInt(process.env.MAX_WAITING, 10) || 100,
  HEARTBEAT_INTERVAL: parseInt(process.env.HEARTBEAT_INTERVAL, 10) || 30000,
  HEARTBEAT_TIMEOUT: parseInt(process.env.HEARTBEAT_TIMEOUT, 10) || 10000,
  RATE_LIMIT_MAX: parseInt(process.env.RATE_LIMIT_MAX, 10) || 20,
  RATE_LIMIT_WINDOW: parseInt(process.env.RATE_LIMIT_WINDOW, 10) || 1000,
  MAX_MESSAGE_SIZE: parseInt(process.env.MAX_MESSAGE_SIZE, 10) || 65536,
  ROOM_TTL: parseInt(process.env.ROOM_TTL, 10) || 300000,
  MAX_ROOMS: parseInt(process.env.MAX_ROOMS, 10) || 1000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : null,
};

module.exports = config;
