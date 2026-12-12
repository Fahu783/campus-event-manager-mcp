import { z } from 'zod';

export const searchEventsSchema = z.object({
  query: z.string().trim().max(120).optional(),
  category: z.enum(['Tech', 'Cultural', 'Sports', 'Workshop', 'Seminar']).optional(),
  onlyAvailable: z.boolean().optional().default(false),
  limit: z.number().int().min(1).max(50).optional().default(20)
});

export const registerEventSchema = z.object({
  eventId: z.number().int().positive(),
  studentRollNo: z.string().trim().min(2, 'Roll number is required').max(30),
  studentName: z.string().trim().min(2, 'Student name is required').max(100),
  studentEmail: z.string().trim().email('Valid email address is required').max(120)
});

export const eventSummarySchema = z.object({
  category: z.enum(['Tech', 'Cultural', 'Sports', 'Workshop', 'Seminar']).optional()
});

export function formatZodError(err) {
  const issues = err.issues?.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`) || [err.message];
  return `Validation failed -> ${issues.join('; ')}`;
}
