import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CitizenComplaint } from '@/types/complaint';
import { StatusTimeline } from './StatusTimeline';

const complaint: CitizenComplaint = {
  complaintId: 'CIV-2026-000001',
  title: 'Crater outside Ward 12 school',
  description: 'A deep crater has opened near the school gate.',
  category: 'road_damage',
  address: 'Ward 12 school, Main Road',
  locationDetails: null,
  imageUrl: null,
  status: 'resolved',
  assignedDepartment: 'roads_infrastructure',
  assignedAt: '2026-03-02T10:00:00.000Z',
  adminRemarks: 'Filled and resurfaced.',
  remarksUpdatedAt: '2026-03-04T10:00:00.000Z',
  statusHistory: [
    {
      fromStatus: null,
      toStatus: 'pending',
      changedByRole: 'citizen',
      remarks: null,
      changedAt: '2026-03-01T09:00:00.000Z',
    },
    {
      fromStatus: 'pending',
      toStatus: 'in_progress',
      changedByRole: 'admin',
      remarks: null,
      changedAt: '2026-03-02T09:00:00.000Z',
    },
    {
      fromStatus: 'in_progress',
      toStatus: 'resolved',
      changedByRole: 'admin',
      remarks: 'Filled and resurfaced.',
      changedAt: '2026-03-04T09:00:00.000Z',
    },
  ],
  createdAt: '2026-03-01T09:00:00.000Z',
  updatedAt: '2026-03-04T10:00:00.000Z',
};

describe('StatusTimeline', () => {
  it('citizen view names roles only ("You", "Municipal team"), never admins', () => {
    render(<StatusTimeline complaint={complaint} assignedByName="Priya Admin" />);
    const history = screen.getByRole('list', { name: 'Complaint history' });
    expect(within(history).getAllByText(/You/).length).toBeGreaterThan(0);
    expect(within(history).getAllByText(/Municipal team/).length).toBeGreaterThan(0);
    expect(history).not.toHaveTextContent('Priya Admin');
  });

  it('admin view names who assigned the department', () => {
    render(<StatusTimeline complaint={complaint} audience="admin" assignedByName="Priya Admin" />);
    expect(screen.getByRole('list', { name: 'Complaint history' })).toHaveTextContent(
      'Priya Admin',
    );
  });

  it('shows every recorded step, including the resolution remarks', () => {
    render(<StatusTimeline complaint={complaint} />);
    const history = screen.getByRole('list', { name: 'Complaint history' });
    expect(history).toHaveTextContent(/submitted/i);
    expect(history).toHaveTextContent(/resolved/i);
    expect(history).toHaveTextContent('Filled and resurfaced.');
  });
});
