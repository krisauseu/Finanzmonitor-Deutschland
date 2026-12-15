import {readData} from "@/lib/data";
import {ids} from "@/lib/types";
import { createHash } from "node:crypto";
export const dynamic='force-dynamic';
export function GET(request: Request) {
  const data=readData();
  const etag='"'+createHash('sha256').update(JSON.stringify(ids.map(k=>[data[k].hash,data[k].checked,data[k].error]))).digest('hex')+'"';
  const headers={'Cache-Control':'public, max-age=60, stale-while-revalidate=120','ETag':etag};
  return request.headers.get('if-none-match')===etag ? new Response(null,{status:304,headers}) : Response.json(data,{headers});
}
