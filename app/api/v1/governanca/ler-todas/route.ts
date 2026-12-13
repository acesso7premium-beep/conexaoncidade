import { NextRequest } from "next/server";
import { lerTodas } from "../route";

export async function POST(req: NextRequest) {
  return lerTodas(req);
}
