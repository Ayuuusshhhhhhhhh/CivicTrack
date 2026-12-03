import { Router } from 'express';
import * as complaintController from '../controllers/complaint.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { complaintCreateLimiter } from '../middleware/rateLimiters.js';
import { uploadComplaintImage } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { forbidDemoUploads, forbidDemoWrites } from '../services/demo.js';
import {
  assignDepartmentSchema,
  complaintIdParamsSchema,
  createComplaintSchema,
  listAllComplaintsQuerySchema,
  listMyComplaintsQuerySchema,
  updateRemarksSchema,
  updateStatusSchema,
} from '../validators/complaint.validators.js';

/**
 * /api/complaints
 *
 * Every route requires a valid token. Citizen routes use
 * authorize('citizen') and admin routes authorize('admin'), so an admin
 * can't file complaints and a citizen can't reach admin data.
 *
 * Registration order matters: the literal "/my" routes come before
 * "/:complaintId", otherwise Express would treat "my" as a complaint ID.
 *
 * There is deliberately no edit or delete route in v1: complaint records
 * and their status history are kept permanently.
 */
export const complaintRouter = Router();

complaintRouter.use(authenticate);

const citizen = authorize('citizen');
const admin = authorize('admin');
const idParams = validate({ params: complaintIdParamsSchema });

// Citizen
complaintRouter.post(
  '/',
  citizen,
  complaintCreateLimiter,
  forbidDemoUploads, // before multipart parsing: demo accounts can't send photos
  uploadComplaintImage, // parses multipart; must run before body validation
  validate({ body: createComplaintSchema }),
  complaintController.create,
);
complaintRouter.get(
  '/my',
  citizen,
  validate({ query: listMyComplaintsQuerySchema }),
  complaintController.listMine,
);
complaintRouter.get('/my/stats', citizen, complaintController.myStats);
complaintRouter.get('/my/:complaintId', citizen, idParams, complaintController.getMine);

// Admin
complaintRouter.get(
  '/',
  admin,
  validate({ query: listAllComplaintsQuerySchema }),
  complaintController.listAll,
);
complaintRouter.get('/:complaintId', admin, idParams, complaintController.getOne);
complaintRouter.patch(
  '/:complaintId/status',
  admin,
  forbidDemoWrites,
  idParams,
  validate({ body: updateStatusSchema }),
  complaintController.updateStatus,
);
complaintRouter.patch(
  '/:complaintId/assign',
  admin,
  forbidDemoWrites,
  idParams,
  validate({ body: assignDepartmentSchema }),
  complaintController.assign,
);
complaintRouter.patch(
  '/:complaintId/remarks',
  admin,
  forbidDemoWrites,
  idParams,
  validate({ body: updateRemarksSchema }),
  complaintController.updateRemarks,
);
