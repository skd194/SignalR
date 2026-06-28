# SignalR Learning Sample

This project is a hands-on learning sample for SignalR with a .NET 10 backend and an Aurelia frontend. It intentionally stays simple so you can follow the core concepts without enterprise abstractions.

## What is included

- ASP.NET Core backend with SignalR hubs
- SQLite persistence with Entity Framework Core
- JWT authentication for API and SignalR access
- Aurelia frontend with pages for login, register, dashboard, chat, notifications and connection monitoring
- Background service that broadcasts updates through SignalR
- Streaming, groups, private messaging and reconnect behavior

## Project structure

- Backend/Controllers
- Backend/Hubs
- Backend/Services
- Backend/Models
- Backend/Data
- Backend/DTOs
- Frontend/src/pages
- Frontend/src/services
- Frontend/src/signalr
- docs/

## Run the backend

```bash
cd Backend
dotnet run --launch-profile http
```

The API starts on http://localhost:5000 and the SignalR hubs are available at `/hubs/chat` and
`/hubs/notifications`. The SQLite database (`signalr-learning.db`) and two seed rooms (`general`,
`signalr`) are created automatically on first run.

> The backend serves plain HTTP locally on purpose — HTTPS redirection is disabled so the Vite proxy
> (and the WebSocket upgrade) works without 307 redirects. Register a user from the UI to get started.

## Run the frontend

```bash
cd Frontend
npm install
npm start
```

The Vite dev server will open on http://localhost:5173 and proxy API and hub traffic to the backend.

## SignalR concepts demonstrated

- Hub creation and hub methods
- Client-to-server and server-to-client calls
- Broadcast and private messaging
- Groups and connection tracking
- Authentication via JWT
- Automatic reconnect
- Background service broadcasting with IHubContext
- Streaming and progress updates
- Transport negotiation and connection monitor UI

## Authentication flow

1. Register or log in through the API.
2. Receive a JWT from the backend.
3. Attach the token to SignalR connections.
4. The hub uses the authenticated user identity for authorization and user-targeted sends.

## Documentation

The `docs/` folder explains the concepts in depth:

- [01-overview](docs/01-overview.md)
- [02-project-structure](docs/02-project-structure.md)
- [03-how-signalr-works](docs/03-how-signalr-works.md)
- [04-hub-lifecycle](docs/04-hub-lifecycle.md)
- [05-transports](docs/05-transports.md)
- [06-groups](docs/06-groups.md)
- [07-authentication](docs/07-authentication.md)
- [08-streaming](docs/08-streaming.md)
- [09-background-services](docs/09-background-services.md)
- [10-troubleshooting](docs/10-troubleshooting.md)
- **[11-signalr-classes-explained](docs/11-signalr-classes-explained.md) — start here:** what each
  SignalR class does, why it exists, the end-to-end message flow, and exactly what happens when you
  implement a `Hub`.

## Notes

The sample is intentionally small and readable. The inline comments in the source explain the SignalR internals such as negotiation, transport selection, handshake and broadcast behavior.
