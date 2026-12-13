import { NextRequest } from "next/server";
import { decisao } from "../../route";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return decisao(req, id);
}
