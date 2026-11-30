import type { Request, Response } from 'express';
import { requireUser } from '../middleware/auth.js';
import * as authService from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import type { LoginInput, RegisterInput } from '../validators/auth.validators.js';

/**
 * Thin HTTP layer: req.body was already validated and stripped by
 * `validate()`. Controllers pass it to the service and shape the response.
 * Errors thrown here reach the central error handler (Express 5).
 */

export async function register(req: Request, res: Response) {
  const result = await authService.registerCitizen(req.body as RegisterInput);
  sendSuccess(res, result, { status: 201, message: 'Account created successfully' });
}

export async function login(req: Request, res: Response) {
  const result = await authService.login(req.body as LoginInput);
  sendSuccess(res, result, { message: 'Logged in successfully' });
}

export async function me(req: Request, res: Response) {
  const user = await authService.getUserById(requireUser(req).id);
  sendSuccess(res, { user });
}
