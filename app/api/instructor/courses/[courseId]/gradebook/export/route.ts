import { apiAccess } from '@/lib/auth/api';
import { loadGradebook, gradebookCsv } from '@/lib/gradebook';
import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
export async function GET(_request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const { user, error } = await apiAccess('instructor');
  if (error) return error;
  const { courseId } = await params;
  const data = await loadGradebook(user, courseId);
  if (!data) return NextResponse.json({ error: 'Results not found.' }, { status: 404 });
  return new Response(gradebookCsv(data.lessons, data.rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="gradebook.csv"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
