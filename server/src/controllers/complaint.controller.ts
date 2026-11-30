import type { Request, Response } from 'express';
import { requireUser } from '../middleware/auth.js';
import * as complaintService from '../services/complaint.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import type {
  AssignDepartmentInput,
  CreateComplaintInput,
  ListAllComplaintsQuery,
  ListMyComplaintsQuery,
  UpdateRemarksInput,
  UpdateStatusInput,
} from '../validators/complaint.validators.js';

/**
 * Thin HTTP layer. Inputs were already validated by `validate()`; the
 * authenticated user comes from `requireUser(req)`, never from the body.
 */

type IdParams = { complaintId: string };

export async function create(req: Request, res: Response) {
  const complaint = await complaintService.createComplaint(
    requireUser(req),
    req.body as CreateComplaintInput,
    req.file ? { buffer: req.file.buffer } : undefined,
  );
  sendSuccess(res, { complaint }, { status: 201, message: 'Complaint submitted successfully' });
}

export async function listMine(req: Request, res: Response) {
  const { items, meta } = await complaintService.listMyComplaints(
    requireUser(req).id,
    req.query as unknown as ListMyComplaintsQuery,
  );
  sendSuccess(res, { complaints: items }, { meta });
}

export async function getMine(req: Request, res: Response) {
  const { complaintId } = req.params as IdParams;
  const complaint = await complaintService.getMyComplaint(requireUser(req).id, complaintId);
  sendSuccess(res, { complaint });
}

export async function listAll(req: Request, res: Response) {
  const { items, meta } = await complaintService.listAllComplaints(
    req.query as unknown as ListAllComplaintsQuery,
  );
  sendSuccess(res, { complaints: items }, { meta });
}

export async function getOne(req: Request, res: Response) {
  const { complaintId } = req.params as IdParams;
  sendSuccess(res, { complaint: await complaintService.getComplaintForAdmin(complaintId) });
}

export async function updateStatus(req: Request, res: Response) {
  const { complaintId } = req.params as IdParams;
  const complaint = await complaintService.updateStatus(
    requireUser(req),
    complaintId,
    req.body as UpdateStatusInput,
  );
  sendSuccess(res, { complaint }, { message: 'Status updated' });
}

export async function assign(req: Request, res: Response) {
  const { complaintId } = req.params as IdParams;
  const { department } = req.body as AssignDepartmentInput;
  const complaint = await complaintService.assignDepartment(
    requireUser(req),
    complaintId,
    department,
  );
  sendSuccess(res, { complaint }, { message: 'Department assigned' });
}

export async function updateRemarks(req: Request, res: Response) {
  const { complaintId } = req.params as IdParams;
  const { remarks } = req.body as UpdateRemarksInput;
  const complaint = await complaintService.updateRemarks(requireUser(req), complaintId, remarks);
  sendSuccess(res, { complaint }, { message: 'Remarks updated' });
}
