import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { userFromRequest } from "@/lib/auth";
import { buildServer } from "@/domain/mcp-tools";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function serve(req: Request) {
  let user;
  try {
    user = await userFromRequest(req);
  } catch {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="twiggy-mcp"' },
    });
  }
  // stateless: fresh server + transport per request, user bound via closure
  const server = buildServer(user);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(req);
}
export const POST = serve, GET = serve, DELETE = serve;
