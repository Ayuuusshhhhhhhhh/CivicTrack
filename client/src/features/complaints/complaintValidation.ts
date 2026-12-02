import { COMPLAINT_CATEGORIES, type ComplaintCategory } from '@/types/complaint';

/**
 * Mirrors createComplaintSchema in server/src/validators/complaint.validators.ts.
 * Same limits and the same messages, so client and server never disagree.
 * The server re-validates everything regardless.
 */
export const LIMITS = {
  title: { min: 5, max: 120 },
  description: { min: 20, max: 2000 },
  address: { min: 5, max: 300 },
  locationDetails: { max: 300 },
} as const;

export interface ComplaintFormValues {
  title: string;
  description: string;
  category: ComplaintCategory | '';
  address: string;
  locationDetails: string;
}

export type ComplaintField = keyof ComplaintFormValues;
export type ComplaintErrors = Partial<Record<ComplaintField | 'image', string>>;

export const EMPTY_FORM: ComplaintFormValues = {
  title: '',
  description: '',
  category: '',
  address: '',
  locationDetails: '',
};

/** Field order for "focus the first invalid field". */
export const FIELD_ORDER: ComplaintField[] = [
  'category',
  'title',
  'description',
  'address',
  'locationDetails',
];

export function validateComplaint(values: ComplaintFormValues): ComplaintErrors {
  const errors: ComplaintErrors = {};
  const title = values.title.trim();
  const description = values.description.trim();
  const address = values.address.trim();

  if (!values.category || !COMPLAINT_CATEGORIES.includes(values.category)) {
    errors.category = 'Choose a category';
  }
  if (!title) errors.title = 'Title is required';
  else if (title.length < LIMITS.title.min) errors.title = 'Title must be at least 5 characters';
  else if (title.length > LIMITS.title.max) errors.title = 'Title must be at most 120 characters';

  if (!description) errors.description = 'Description is required';
  else if (description.length < LIMITS.description.min)
    errors.description = 'Please describe the issue in at least 20 characters';
  else if (description.length > LIMITS.description.max)
    errors.description = 'Description must be at most 2000 characters';

  if (!address) errors.address = 'Address is required';
  else if (address.length < LIMITS.address.min)
    errors.address = 'Address must be at least 5 characters';
  else if (address.length > LIMITS.address.max)
    errors.address = 'Address must be at most 300 characters';

  if (values.locationDetails.trim().length > LIMITS.locationDetails.max) {
    errors.locationDetails = 'Location details must be at most 300 characters';
  }
  return errors;
}

/** True once the user has typed or chosen anything (drives the unsaved-changes warning). */
export function isDirty(values: ComplaintFormValues, image: File | null) {
  return (
    image !== null ||
    values.category !== '' ||
    (['title', 'description', 'address', 'locationDetails'] as const).some(
      (key) => values[key].trim() !== '',
    )
  );
}
