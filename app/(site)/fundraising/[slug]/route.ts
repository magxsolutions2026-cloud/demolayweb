import { NextResponse } from 'next/server';

/** Old fundraiser links now open the item in the Chapter Shop. */
export async function GET(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return NextResponse.redirect(new URL(`/shop/${encodeURIComponent(slug)}`, request.url), 308);
}
