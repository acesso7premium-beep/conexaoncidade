import { NextRequest } from "next/server";
import { saude } from "../route";

export async function GET(req: NextRequest) {
  return saude(req);
}
