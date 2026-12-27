// Loaded only in the verifier child process. Repeat the last reply if polling continues.
const replies = JSON.parse(process.env.TEST_LEDGER_REPLIES);
globalThis.fetch = async (url, options) => {
  const request = new Request(url, options);
  const endpoint = new URL(request.url);
  if (endpoint.pathname !== "/ledger" || !endpoint.searchParams.has("cacheBust") || request.cache !== "no-store") {
    throw new Error("Expected an uncached ledger request");
  }
  const reply = replies.length > 1 ? replies.shift() : replies[0];
  if (reply.error) throw new TypeError(reply.error);
  return new Response(reply.body, { status: reply.status, headers: reply.headers });
};
