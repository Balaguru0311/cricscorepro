// One live room per match (a Durable Object). It only passes the latest score on to viewers.
// It sleeps between balls, which keeps it within the free plan.
interface Socket {
  send(message: string): void;
  close(code?: number, reason?: string): void;
}
export interface RoomState {
  acceptWebSocket(socket: Socket): void;
  getWebSockets(): Socket[];
}
declare const WebSocketPair: new () => { 0: Socket; 1: Socket };

export class LiveRoom {
  constructor(private state: RoomState) {}

  async fetch(request: Request): Promise<Response> {
    // Only the server can reach this: viewers' requests are always WebSocket upgrades.
    if (request.method === 'POST') {
      const message = await request.text();
      for (const socket of this.state.getWebSockets()) {
        try {
          socket.send(message);
        } catch {
          // That viewer has gone.
        }
      }
      return new Response('ok');
    }
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }

  webSocketClose(socket: Socket) {
    try {
      socket.close(1000);
    } catch {
      // Already closed.
    }
  }
}
