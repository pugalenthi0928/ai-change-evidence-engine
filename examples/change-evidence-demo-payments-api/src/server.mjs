import { createServer } from "node:http";
import { classifyPaymentDescription } from "./classifier.mjs";

const port = Number(process.env.PORT ?? "3001");
const server = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: "ok" }));
    return;
  }
  if (request.method === "POST" && request.url === "/classify") {
    let body = "";
    for await (const chunk of request) body += chunk;
    try {
      const result = classifyPaymentDescription(JSON.parse(body).description);
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(result));
    } catch (error) {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: error instanceof Error ? error.message : "invalid request" }));
    }
    return;
  }
  response.writeHead(404).end();
});

server.listen(port, () => console.log(`Demo payments API listening on ${port}`));
