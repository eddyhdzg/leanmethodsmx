// The Worker the test pool runs. The real entry (src/server.ts) needs Start's
// build-time virtual modules, so tests import server code directly and only
// the bindings come from cloudflare.config.ts.
export default {
  fetch(): Response {
    return new Response(null, { status: 404 });
  },
};
