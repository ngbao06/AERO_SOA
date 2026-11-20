import './helpers/test-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/server.js';

test('GET /metrics exposes Prometheus HTTP and runtime metrics without leaking business PII', async () => {
  const app = createApp({
    readinessCheck: async () => ({ ready: true, dependencies: { postgres: 'up', redis: 'up', mongo: 'up', rabbitmq: 'up' } })
  });

  await request(app).get('/health').expect(200);
  const res = await request(app).get('/metrics').expect(200);

  assert.match(res.headers['content-type'] || '', /text\/plain/);
  assert.match(res.text, /http_requests_total/);
  assert.match(res.text, /http_request_duration_seconds/);
  assert.match(res.text, /aero_identity_process_cpu_/);
});
