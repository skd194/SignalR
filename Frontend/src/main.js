import './styles/styles.css';

const app = document.getElementById('app');

app.innerHTML = `
  <div class="app-shell">
    <h1>SignalR Learning Sample</h1>
    <p>The backend and SignalR hubs are running. This lightweight shell is now rendering successfully.</p>
    <nav>
      <a href="/">Home</a>
      <a href="/chat">Chat</a>
      <a href="/notifications">Notifications</a>
      <a href="/monitor">Monitor</a>
    </nav>
    <section>
      <h2>What works</h2>
      <ul>
        <li>Frontend shell renders without Aurelia bootstrap issues</li>
        <li>SignalR client code can be wired in next</li>
        <li>Backend API and hubs remain available on the .NET side</li>
      </ul>
    </section>
  </div>
`;
