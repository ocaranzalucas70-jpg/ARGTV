// ARGTV - actualización de despliegue
// ARGTV Worker - EPG + control remoto entre teléfonos

const EPG_SOURCE =
  "https://github.com/ocaranzalucas70-jpg/ARGTV/releases/download/v.1.0.0/epg.xml";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders() });
    }

    // EPG desde GitHub Releases
    if (url.pathname === "/epg.xml" || url.pathname === "/api/epg") {
      if (!["GET", "HEAD"].includes(request.method)) {
        return new Response("Method Not Allowed", { status: 405 });
      }

      try {
        const headers = {};
        const range = request.headers.get("Range");
        if (range) headers.Range = range;

        const upstream = await fetch(EPG_SOURCE, {
          method: request.method,
          headers,
          redirect: "follow"
        });

        const responseHeaders = new Headers(upstream.headers);
        Object.entries(corsHeaders()).forEach(([k, v]) =>
          responseHeaders.set(k, v)
        );

        responseHeaders.set(
          "Content-Type",
          "application/xml; charset=utf-8"
        );
        responseHeaders.set(
          "Cache-Control",
          "public, max-age=1800, s-maxage=3600"
        );

        return new Response(upstream.body, {
          status: upstream.status,
          headers: responseHeaders
        });
      } catch (error) {
        return new Response("Error al obtener EPG", { status: 502 });
      }
    }

    // Sala de control entre teléfonos
    const match = url.pathname.match(
      /^\/room\/([A-Za-z0-9_-]{1,64})$/
    );

    if (match) {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response("WebSocket requerido", { status: 426 });
      }

      if (!env.ROOMS) {
        return new Response("Falta configurar ROOMS", { status: 500 });
      }

      const id = env.ROOMS.idFromName(match[1]);
      return env.ROOMS.get(id).fetch(request);
    }

    if (url.pathname === "/" || url.pathname === "/health") {
      return Response.json({
        name: "ARGTV Worker",
        status: "ok",
        endpoints: ["/epg.xml", "/room/{codigo}"]
      }, { headers: corsHeaders() });
    }

    return new Response("Not Found", {
      status: 404,
      headers: corsHeaders()
    });
  }
};

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Range",
    "Access-Control-Expose-Headers":
      "Content-Length, Content-Range, Accept-Ranges"
  };
}

// Durable Object: mantiene conectados los teléfonos
export class Room {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.state.acceptWebSocket(server);

    server.send(JSON.stringify({ type: "room-ready" }));

    const peers = this.state.getWebSockets();
    const notice = JSON.stringify({
      type: "peer-joined",
      peers: peers.length
    });

    for (const socket of peers) {
      try {
        socket.send(notice);
      } catch (_) {}
    }

    return new Response(null, {
      status: 101,
      webSocket: client
    });
  }

  async webSocketMessage(sender, message) {
    for (const socket of this.state.getWebSockets()) {
      if (socket === sender) continue;

      try {
        socket.send(message);
      } catch (_) {}
    }
  }

  async webSocketClose(socket, code, reason) {
    try {
      socket.close(code, reason);
    } catch (_) {}

    const notice = JSON.stringify({ type: "peer-left" });

    for (const peer of this.state.getWebSockets()) {
      try {
        peer.send(notice);
      } catch (_) {}
    }
  }

  async webSocketError(socket) {
    try {
      socket.close(1011, "socket error");
    } catch (_) {}
  }
}
