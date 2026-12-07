import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import { withAuth } from '@/lib/auth-helpers';

const SNAPSHOT_PATH =
  process.env.COMPANION_SNAPSHOT_PATH || '/app/data/companion-snapshot.json';

export async function GET(request: NextRequest) {
  return withAuth(request, async () => {
    try {
      const raw = await readFile(SNAPSHOT_PATH, 'utf-8');
      const data = JSON.parse(raw);
      return NextResponse.json({ success: true, data });
    } catch (error) {
      return NextResponse.json(
        {
          success: false,
          error:
            error instanceof Error
              ? `Snapshot unavailable (${error.message})`
              : 'Snapshot unavailable',
        },
        { status: 503 }
      );
    }
  });
}
