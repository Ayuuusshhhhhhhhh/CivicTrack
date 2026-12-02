/**
 * Error responses that must be consistent and fast, including while the
 * database is unreachable. This file never connects to MongoDB, so the app
 * sees a disconnected database the whole time.
 */
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { errorHandler, isDatabaseUnavailableError } from '../../src/middleware/errorHandler.js';

const app = createApp();

describe('database unavailable', () => {
  it('health reports 503 degraded', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(503);
    expect(res.body.data).toMatchObject({ status: 'degraded', database: 'disconnected' });
  });

  it('API routes fail fast with 503 DATABASE_UNAVAILABLE instead of hanging', async () => {
    const started = Date.now();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'someone@example.test', password: 'x' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('DATABASE_UNAVAILABLE');
    expect(res.body.error.details).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('maps driver connectivity errors thrown mid-request to 503 without a stack trace', async () => {
    const probe = express();
    probe.get('/boom', () => {
      const err = new Error('connection <monitor> to 1.2.3.4:27017 closed');
      err.name = 'MongoNetworkError';
      throw err;
    });
    probe.use(errorHandler);
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await request(probe).get('/boom');
    log.mockRestore();
    expect(res.status).toBe(503);
    expect(res.body.error).toEqual({
      code: 'DATABASE_UNAVAILABLE',
      message: expect.any(String),
    });
  });

  it('recognises Mongoose buffering timeouts and selection errors, not ordinary errors', () => {
    const named = (name: string, message = 'x') => Object.assign(new Error(message), { name });
    expect(isDatabaseUnavailableError(named('MongooseServerSelectionError'))).toBe(true);
    expect(
      isDatabaseUnavailableError(
        named('MongooseError', 'Operation `users.findOne()` buffering timed out after 10000ms'),
      ),
    ).toBe(true);
    expect(isDatabaseUnavailableError(named('MongooseError', 'something else'))).toBe(false);
    expect(isDatabaseUnavailableError(new TypeError('bug'))).toBe(false);
  });
});

describe('request body errors', () => {
  it('oversized JSON -> 413 PAYLOAD_TOO_LARGE, not a 500', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a@example.test', password: 'x'.repeat(200_000) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(res.body.error.details).toBeUndefined();
  });

  it('malformed JSON -> 400 BAD_REQUEST', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });

  it('unsupported charset -> 415', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json; charset=klingon')
      .send('{}');
    expect(res.status).toBe(415);
  });
});

describe('other errors', () => {
  it('unknown routes -> 404 NOT_FOUND in the standard error shape', async () => {
    const res = await request(app).get('/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route GET /nope not found' },
    });
  });

  it('disallowed CORS origins are rejected with 403', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.status).toBe(403);
  });

  it('sets security headers and hides x-powered-by', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});
