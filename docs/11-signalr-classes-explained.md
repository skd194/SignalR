# SignalR Classes Explained — What Each Piece Does and Why

This document walks through **every class in this sample that exists because of SignalR**, explains
*why* it is needed and *what it handles*, and then traces the **end-to-end flow** of a real-time
message. The final section answers the question directly: **what actually happens when you implement
a `Hub` class?**

> If you only read one doc, read this one. The others ([03-how-signalr-works](03-how-signalr-works.md),
> [04-hub-lifecycle](04-hub-lifecycle.md), [08-streaming](08-streaming.md)) zoom into individual topics.

---

## 1. The mental model

SignalR is a **remote procedure call (RPC) system over a persistent connection**. Two sides each call
methods on the other:

- The **browser** calls C# methods on a **Hub** (`connection.invoke("SendMessage", …)`).
- The **server** calls JavaScript callbacks on the browser (`Clients.Caller.ReceiveMessage(…)`).

Everything below exists to make those two sentences work reliably across WebSockets, Server-Sent
Events, or Long Polling, with authentication, groups, streaming, and reconnection.

```mermaid
flowchart LR
    subgraph Browser
      JS[signalr-service.js<br/>HubConnection]
    end
    subgraph Server
      EP["MapHub&lt;ChatHub&gt;()"]
      HUB[ChatHub : Hub&lt;IChatClient&gt;]
      CTX[IHubContext]
      TRK[ConnectionTracker]
      BG[SignalRDemoService]
    end
    JS -- "negotiate + handshake" --> EP
    EP -- "creates per call" --> HUB
    HUB -- "Clients.* callbacks" --> JS
    HUB --- TRK
    BG -- "broadcast w/o a hub instance" --> CTX
    CTX -- "ReceiveServerTime" --> JS
```

---

## 2. Server-side classes

### `ChatHub : Hub<IChatClient>` — `Backend/Hubs/ChatHub.cs`

**What it is:** The hub is the server endpoint clients call. Deriving from `Hub<IChatClient>` makes it a
**strongly typed hub**: instead of the loose `Clients.All.SendAsync("ReceiveMessage", …)`, you call
`Clients.All.ReceiveMessage(…)` and the compiler checks the method name and argument types against the
`IChatClient` interface.

**Why it is needed:** It is the single place where client-callable real-time operations live —
`SendMessage`, `JoinRoom`, `Typing`, `MarkAsRead`, streaming, etc. The `[Authorize]` attribute on the
class means SignalR rejects unauthenticated connections before any method runs.

**What it handles:**
- **Public methods** = client-callable RPC endpoints. Their parameters are deserialized from the wire.
- **`OnConnectedAsync` / `OnDisconnectedAsync`** = lifecycle hooks (see [04-hub-lifecycle](04-hub-lifecycle.md)).
- **`Clients`** — who receives a server→client call: `Caller`, `All`, `Others`, `Group(name)`,
  `User(userId)`, `OthersInGroup(name)`.
- **`Groups`** — `AddToGroupAsync` / `RemoveFromGroupAsync` for room membership.
- **`Context`** — metadata about *this* call: `ConnectionId`, `UserIdentifier`, `User` (claims),
  `Features` (the active transport), `ConnectionAborted` (a `CancellationToken`).

**Critical property — a hub instance is transient.** SignalR creates a **new `ChatHub` for every
invocation** and disposes it immediately after. You must **never** store per-connection state in a
field on the hub; it would vanish. That is exactly why this sample has a separate `ConnectionTracker`.

### `IChatClient` / `INotificationClient` — `Backend/Hubs/*.cs`

**What it is:** The contract of methods the **client** implements. `Hub<T>` uses `T` to generate the
strongly typed `Clients` proxy.

**Why it is needed:** Without it you would pass method names as magic strings. With it, renaming a
callback or changing an argument type is a compile error, not a silent runtime mismatch. Each method
returns `Task` and maps 1:1 to a `connection.on("ReceiveMessage", …)` handler in the browser.

### `NotificationHub : Hub<INotificationClient>` — `Backend/Hubs/NotificationHub.cs`

A **second, independent hub** mapped at a different URL. It demonstrates that one browser tab can hold
several SignalR connections at once, each with its own lifecycle and transport. It handles broadcast,
personal, scheduled, and progress/streaming notifications.

### `ConnectionTracker` — `Backend/Services/ConnectionTracker.cs`

**What it is:** A **singleton** holding a `ConcurrentDictionary` of live connections (id, user, connect
time, transport, joined groups).

**Why it is needed:** Because hub instances are transient (above), cross-connection state — "who is
online?", "which groups is this connection in?" — has to live *outside* the hub. A singleton is shared
by every hub instance and the background service. `ConcurrentDictionary` is used because SignalR invokes
hubs concurrently across many connections.

**What it handles:** `Connect`/`Disconnect` (called from the lifecycle hooks), `JoinGroup`/`LeaveGroup`,
and read queries (`GetOnlineUsers`, `GetGroupMembers`, `ConnectionCount`) used to build the UI snapshots.

### `SignalRDemoService : BackgroundService` — `Backend/Services/SignalRDemoService.cs`

**What it is:** A hosted background service that pushes a server-time heartbeat and connection count
every 10 seconds.

**Why it is needed / the key lesson:** A background service has **no current connection and no hub
instance**, so it cannot use `Clients`. Instead it injects **`IHubContext<ChatHub, IChatClient>`** and
calls `_chatHubContext.Clients.All.ReceiveServerTime(…)`. `IHubContext` is the supported way for *any*
server code (controllers, services, jobs) to send to clients from outside a hub. See
[09-background-services](09-background-services.md).

### `JwtService` + the JWT bearer configuration — `Backend/Services/JwtService.cs`, `Extensions/ServiceCollectionExtensions.cs`

**What it handles for SignalR specifically:** Two things make auth work over real-time transports:

1. **The `NameIdentifier` claim becomes the SignalR user id.** `Clients.User("alice")` routes to every
   connection whose token carried that claim — that is how private messaging works across tabs/devices.
2. **`OnMessageReceived` reads `?access_token=`.** Browsers cannot attach an `Authorization` header to a
   WebSocket or EventSource handshake, so the SignalR client sends the JWT in the query string for
   `/hubs` requests. The handler copies it into `context.Token` so `[Authorize]` succeeds. See
   [07-authentication](07-authentication.md).

### `AddSignalR(...)` registration — `Extensions/ServiceCollectionExtensions.cs`

Registers the SignalR services and tuning knobs that shape connection behavior:

- `KeepAliveInterval` / `ClientTimeoutInterval` — the ping cadence that keeps idle connections alive and
  the window after which a silent client is considered gone.
- `EnableDetailedErrors` — sends real exception text to clients (handy while learning, off in prod).
- `MaximumReceiveMessageSize` — back-pressure / safety limit on inbound frames.
- `.AddMessagePackProtocol()` — registers the compact binary protocol **alongside** JSON; the client
  picks one during the handshake.

### `app.MapHub<ChatHub>("/hubs/chat")` — `Backend/Program.cs`

**What it does:** Wires the hub to a URL. This single call adds the `/hubs/chat/negotiate` endpoint and
the transport endpoints (WebSocket upgrade, SSE, long polling). The ordering in `Program.cs` matters:
`UseAuthentication` → `UseAuthorization` must run before `MapHub` so `[Authorize]` has an identity.

### DTO records — `Backend/DTOs/AuthDtos.cs`

Plain transfer shapes (`SendMessageRequest`, `StreamItem`, `ConnectionSnapshot`, …). SignalR serializes
these to JSON/MessagePack. **Gotcha fixed in this sample:** for positional `record` types, validation
attributes must sit on the **constructor parameter** (`[Required] string X`), not the property
(`[property: Required]`) — the latter throws at request time in .NET 10 MVC model validation.

---

## 3. Client-side classes

### `SignalRService` — `Frontend/src/signalr/signalr-service.js`

The reusable Aurelia singleton that owns the browser side of SignalR:

- **`HubConnectionBuilder`** configures the connection: `.withUrl(url, { accessTokenFactory })` supplies
  the JWT, the `transport` bitmask lists allowed transports, `.withAutomaticReconnect()` enables retry.
- **`connection.on("ReceiveX", cb)`** registers handlers for each `IChatClient`/`INotificationClient`
  method — the server→client half.
- **`connection.invoke("Method", arg)`** calls a hub method and awaits a result; **`connection.stream`**
  opens a server→client stream; passing a **`signalR.Subject`** to `invoke` opens a client→server stream.
- **Lifecycle callbacks** (`onreconnecting`, `onreconnected`, `onclose`) drive the connection-state UI.

It exposes reactive properties (bound directly in templates) plus `EventAggregator` channels so any page
can react to messages/notifications without re-registering hub handlers.

---

## 4. End-to-end flow of one message

```mermaid
sequenceDiagram
    participant B as Browser (SignalRService)
    participant N as /hubs/chat/negotiate
    participant K as Kestrel + Auth
    participant H as ChatHub (new per call)
    participant T as ConnectionTracker
    B->>N: POST negotiate?access_token=JWT
    N-->>B: connectionId + available transports
    B->>K: WebSocket upgrade (?access_token=JWT)
    K->>K: JwtBearer validates token → ClaimsPrincipal
    B->>H: handshake → OnConnectedAsync()
    H->>T: Connect(connId, user, transport)
    H-->>B: ReceiveConnectionInfo(snapshot)
    H-->>B: Clients.All.ReceiveOnlineUsers(...)
    B->>H: invoke("SendMessage", {content, room})
    H->>H: validate, save via EF Core
    H-->>B: Clients.Group(room).ReceiveMessage(...)
    B-->>B: connection.on("ReceiveMessage") fires → UI updates
```

1. **Negotiate** — the client asks which transports are available and gets a `connectionId`.
2. **Connect + authenticate** — the chosen transport (WebSocket here) is established; JwtBearer validates
   the `access_token` and builds the `ClaimsPrincipal`.
3. **Handshake → `OnConnectedAsync`** — the hub records the connection in `ConnectionTracker` and pushes
   the initial snapshot + online users.
4. **Invoke** — `SendMessage` is deserialized, validated, persisted, and fanned out with `Clients.Group`.
5. **Receive** — the matching `connection.on` handler runs in the browser and Aurelia re-renders.

---

## 5. So… what actually happens when you implement a `Hub` class?

Putting it all together, when you write `public sealed class ChatHub : Hub<IChatClient>` and map it:

1. **Registration.** `MapHub<ChatHub>("/hubs/chat")` creates the negotiate + transport endpoints and
   registers the hub with SignalR's `HubDispatcher`.
2. **Reflection / method discovery.** At startup SignalR inspects the hub's **public methods** and builds
   a descriptor for each: its name, parameter types, whether a parameter is a **client stream**
   (`IAsyncEnumerable<T>` / `ChannelReader<T>`), and whether the return is a **server stream**. This
   descriptor is what validates "invocation provides N arguments but target expects M."
   > Sample gotcha discovered here: a method that takes a client-stream parameter **and** a trailing
   > `CancellationToken` mis-binds in .NET 10 — the stream is counted as a normal argument. The fix in
   > `UploadNumbers` was to drop the explicit token (the `await foreach` ends when the client completes).
3. **Per-invocation instantiation.** For every incoming call SignalR resolves a **fresh `ChatHub`** from
   DI, injecting its constructor dependencies (`SignalRContext`, `ConnectionTracker`, `ILogger`), sets
   `Context`/`Clients`/`Groups`, runs your method, then **disposes the instance**. State must not live in
   hub fields — hence `ConnectionTracker`.
4. **Argument binding.** Incoming JSON/MessagePack arguments are deserialized into your parameter types;
   stream parameters are wired to a channel the client writes into.
5. **Authorization.** `[Authorize]` is evaluated using the `ClaimsPrincipal` from the JWT before your
   method body runs; `Context.UserIdentifier` is the `NameIdentifier` claim.
6. **Dispatch of results.** A normal method's return value is sent back to the **caller** as the reply to
   that `invoke`. Your `Clients.*` calls are serialized and pushed to the targeted connections. Throwing
   `HubException` sends a clean message to the client; any other exception is hidden unless
   `EnableDetailedErrors` is on.
7. **Lifecycle.** The first event on a connection is `OnConnectedAsync`; when the transport closes (logout,
   navigation, network loss, or failed reconnect) `OnDisconnectedAsync` runs with the reason.

In short: **a Hub is a stateless, per-call RPC controller for a persistent connection.** SignalR handles
transport, serialization, auth, streaming, and fan-out; your hub just expresses *what* should happen and
*who* should receive it.
