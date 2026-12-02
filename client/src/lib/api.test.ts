import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import { getErrorMessage, getFieldErrors } from './api';

function axiosError(status: number | null, data?: unknown, code?: string) {
  const config = { headers: new AxiosHeaders() };
  const response = status
    ? ({ status, data, statusText: '', headers: {}, config } as AxiosResponse)
    : undefined;
  return new AxiosError('failed', code, config, undefined, response);
}

describe('getErrorMessage', () => {
  it('shows the server’s own message when there is one', () => {
    const err = axiosError(503, {
      success: false,
      error: { code: 'DATABASE_UNAVAILABLE', message: 'CivicTrack is temporarily unavailable.' },
    });
    expect(getErrorMessage(err)).toBe('CivicTrack is temporarily unavailable.');
  });

  it('explains timeouts and lost connections', () => {
    expect(getErrorMessage(axiosError(null, undefined, 'ECONNABORTED'))).toMatch(/timed out/);
    expect(getErrorMessage(axiosError(null))).toMatch(/Unable to reach the server/);
  });

  it('never shows raw error text for unknown errors', () => {
    expect(getErrorMessage(new Error('TypeError: x is undefined'))).toBe(
      'Something went wrong. Please try again.',
    );
  });
});

describe('getFieldErrors', () => {
  it('maps 422 details to form fields, first message per field', () => {
    const err = axiosError(422, {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: [
          { field: 'body.title', message: 'Title is required' },
          { field: 'body.title', message: 'second message' },
          { field: 'query.page', message: 'Bad page' },
        ],
      },
    });
    expect(getFieldErrors(err)).toEqual({ title: 'Title is required', page: 'Bad page' });
  });

  it('returns nothing for other errors', () => {
    expect(getFieldErrors(axiosError(409, { error: { code: 'CONFLICT', message: 'x' } }))).toEqual(
      {},
    );
    expect(getFieldErrors(new Error('x'))).toEqual({});
  });
});
