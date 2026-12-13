import { NextRequest } from "next/server";
import { decisaoLote } from "../route";

export async function POST(req: NextRequest) {
  return decisaoLote(req);
}
