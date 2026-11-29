import { NextResponse } from 'next/server';

/** Ordering now happens on the home page card; old drive links land there. */
export function GET(request: Request) {
  return NextResponse.redirect(new URL('/#shop', request.url), 307);
}
