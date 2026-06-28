# How SignalR Works

SignalR negotiates a transport with the server, then upgrades to a suitable protocol such as WebSockets. The client and server exchange a handshake, after which calls can be invoked over the negotiated connection.

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: HTTP negotiation request
    S-->>C: Transport selection
    C->>S: WebSocket or SSE upgrade
    S-->>C: Handshake complete
    C->>S: Hub invocation
    S-->>C: Server callback
```
