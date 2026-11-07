// The old website address. Every address moves to the same address on the readie worker, so old links
// keep working. The installed app used to start at /app.html; that now goes to /app/.
const TARGET = "https://readie.engineering-willy-mutesa.workers.dev";

export default {
  fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname === "/app.html" ? "/app/" : url.pathname;
    return Response.redirect(`${TARGET}${path}${url.search}`, 301);
  },
};
