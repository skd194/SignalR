# Authentication

The backend issues JWTs when users register or log in. The token is then attached to the SignalR connection so the hub can access the current principal and use user-targeted sends such as Clients.User.
