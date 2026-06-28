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
 dotnet run
```

The API will start on http://localhost:5000 by default and the SignalR hubs will be available at /hubs/chat and /hubs/notifications.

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

## Notes

The sample is intentionally small and readable. The inline comments in the source explain the SignalR internals such as negotiation, transport selection, handshake and broadcast behavior.
