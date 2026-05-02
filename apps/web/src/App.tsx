import { useState, useEffect, useRef, useCallback } from 'react';
import type { ConnectionState, ServerMessage, MetricValue, ServiceHealth, IncidentAlert } from '@flux-ops/shared';

const MOCK_SERVICES: ServiceHealth[] = [
  { serviceId: 'api-rate-guardian', serviceName: 'API Rate Guardian', status: 'healthy', lastHeartbeat: new Date(), uptime: 99.98, metrics: { cpu: 23, memory: 41, requests: 1420, errors: 2 } },
  { serviceId: 'devshield-saas', serviceName: 'DevShield SaaS', status: 'degraded', lastHeartbeat: new Date(), uptime: 97.12, metrics: { cpu: 78, memory: 65, requests: 890, errors: 14 } },
  { serviceId: 'observabox', serviceName: 'Observabox', status: 'healthy', lastHeartbeat: new Date(), uptime: 100, metrics: { cpu: 12, memory: 28, requests: 340, errors: 0 } },
  { serviceId: 'edgeshield', serviceName: 'EdgeShield', status: 'unhealthy', lastHeartbeat: new Date(Date.now() - 120000), uptime: 81.3, metrics: { cpu: 0, memory: 0, requests: 0, errors: 99 } },
];

const MOCK_INCIDENTS: IncidentAlert[] = [
  { id: 'inc-001', serviceId: 'edgeshield', serviceName: 'EdgeShield', severity: 'critical', title: 'Service Unreachable', description: 'No heartbeat received for 2+ minutes. Connection refused on all endpoints.', triggeredAt: new Date(Date.now() - 130000), rootCause: 'Possible OOM kill or network partition', suggestedActions: ['Check pod logs', 'Verify network policy', 'Restart deployment'] },
  { id: 'inc-002', serviceId: 'devshield-saas', serviceName: 'DevShield SaaS', severity: 'high', title: 'CPU Spike Detected', description: 'CPU usage exceeded 75% threshold for 3 consecutive checks.', triggeredAt: new Date(Date.now() - 45000), suggestedActions: ['Scale horizontally', 'Profile active requests'] },
];

function generateMockMetric(): MetricValue {
  const services = ['api-rate-guardian', 'devshield-saas', 'observabox'];
  const types = ['cpu_percent', 'memory_percent', 'request_latency_ms', 'error_count'] as const;
  const svc = services[Math.floor(Math.random() * services.length)];
  const type = types[Math.floor(Math.random() * types.length)];
  return { serviceId: svc, metricType: type, value: type === 'request_latency_ms' ? Math.random() * 200 + 10 : Math.random() * 100, unit: type === 'request_latency_ms' ? 'ms' : type === 'error_count' ? 'count' : '%', timestamp: new Date() };
}

function Sparkline({ values, color, height = 32 }: { values: number[]; color: string; height?: number }) {
  if (values.length < 2) return <div style={{ height }} />;
  const w = 120, h = height;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * h}`).join(' ');
  const area = `0,${h} ${pts} ${w},${h}`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: 'visible' }}>
      <defs><linearGradient id={`grad-${color.replace('#','')}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity="0.3" /><stop offset="100%" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <polygon points={area} fill={`url(#grad-${color.replace('#','')})`} />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function Gauge({ value, color }: { value: number; color: string }) {
  const r = 22, cx = 28, cy = 28, circ = 2 * Math.PI * r;
  const dash = Math.min(value / 100, 1) * circ;
  return (
    <svg width={56} height={56} viewBox="0 0 56 56">
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={5} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={5} strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" transform={`rotate(-90 ${cx} ${cy})`} style={{ transition: 'stroke-dasharray 0.6s ease' }} />
      <text x={cx} y={cy + 5} textAnchor="middle" fill={color} fontSize="10" fontFamily="JetBrains Mono, monospace" fontWeight="700">{Math.round(value)}%</text>
    </svg>
  );
}

function StatusBadge({ status }: { status: 'healthy' | 'degraded' | 'unhealthy' }) {
  const map = { healthy: { color: '#00e87a', label: 'HEALTHY' }, degraded: { color: '#f5a623', label: 'DEGRADED' }, unhealthy: { color: '#ff3d5a', label: 'DOWN' } };
  const { color, label } = map[status];
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.65rem', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.12em', color, fontWeight: 700 }}><span style={{ width: 6, height: 6, borderRadius: '50%', background: color, boxShadow: `0 0 6px ${color}` }} />{label}</span>;
}

function SeverityChip({ severity }: { severity: IncidentAlert['severity'] }) {
  const map = { low: '#4a9eff', medium: '#f5a623', high: '#ff6b35', critical: '#ff3d5a' };
  const color = map[severity];
  return <span style={{ padding: '2px 8px', borderRadius: 3, fontSize: '0.6rem', fontFamily: 'JetBrains Mono, monospace', letterSpacing: '0.1em', fontWeight: 700, color, border: `1px solid ${color}40`, background: `${color}15`, textTransform: 'uppercase' as const }}>{severity}</span>;
}

export default function App() {
  const [connection, setConnection] = useState<ConnectionState>({ isConnected: false, isAuthenticating: false, isAuthenticated: false, subscribedTopics: [] });
  const [metrics, setMetrics] = useState<MetricValue[]>([]);
  const [services] = useState<ServiceHealth[]>(MOCK_SERVICES);
  const [incidents] = useState<IncidentAlert[]>(MOCK_INCIDENTS);
  const [cpuHistory, setCpuHistory] = useState<number[]>(Array.from({ length: 20 }, () => Math.random() * 60 + 10));
  const [memHistory, setMemHistory] = useState<number[]>(Array.from({ length: 20 }, () => Math.random() * 50 + 20));
  const [tick, setTick] = useState(0);
  const streamRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setMetrics(prev => [...prev.slice(-49), generateMockMetric()]);
      setCpuHistory(prev => [...prev.slice(-19), Math.random() * 60 + 10]);
      setMemHistory(prev => [...prev.slice(-19), Math.random() * 50 + 20]);
      setTick(t => t + 1);
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  const connectWs = useCallback(() => {
    try {
      const ws = new WebSocket(import.meta.env.PROD ? `wss://${window.location.host}/ws` : 'ws://localhost:3001/ws');
      wsRef.current = ws;
      ws.onopen = () => { setConnection(prev => ({ ...prev, isConnected: true })); ws.send(JSON.stringify({ type: 'auth', token: 'dev-token' })); };
      ws.onmessage = (event) => { const msg = JSON.parse(event.data) as ServerMessage; if (msg.type === 'auth_success') { setConnection(prev => ({ ...prev, isAuthenticated: true })); ws.send(JSON.stringify({ type: 'subscribe', topic: 'metrics:*' })); } else if (msg.type === 'metric') { setMetrics(prev => [...prev.slice(-49), msg.payload as MetricValue]); } else if (msg.type === 'ping') { ws.send(JSON.stringify({ type: 'pong' })); } };
      ws.onclose = () => setConnection(prev => ({ ...prev, isConnected: false }));
    } catch { /* mock mode */ }
  }, []);

  useEffect(() => { connectWs(); return () => wsRef.current?.close(); }, [connectWs]);

  const totalRequests = services.reduce((s, sv) => s + (sv.metrics.requests || 0), 0);
  const totalErrors = services.reduce((s, sv) => s + (sv.metrics.errors || 0), 0);
  const healthyCount = services.filter(s => s.status === 'healthy').length;

  return (
    <div className="app">
      <div className="scanlines" />
      <header className="header">
        <div className="header-left">
          <div className="logo"><span className="logo-icon">⚡</span><span className="logo-text">FLUX<span className="logo-accent">OPS</span></span></div>
          <div className="header-meta"><span className="meta-item">PLATFORM v0.1.0</span><span className="meta-sep">·</span><span className="meta-item">{new Date().toUTCString().replace('GMT','UTC')}</span></div>
        </div>
        <div className="header-right">
          <div className={`conn-status ${connection.isConnected ? 'conn-live' : 'conn-mock'}`}><span className="conn-dot" />{connection.isConnected ? 'LIVE' : 'MOCK DATA'}</div>
          <div className="incident-badge">{incidents.filter(i => !i.resolvedAt).length} ACTIVE INCIDENTS</div>
        </div>
      </header>
      <main className="main">
        <div className="kpi-row">
          {[
            { label: 'SERVICES ONLINE', value: `${healthyCount}/${services.length}`, sub: `${services.filter(s => s.status === 'degraded').length} degraded`, accent: '#00e87a' },
            { label: 'TOTAL REQUESTS', value: totalRequests.toLocaleString(), sub: 'last interval', accent: '#4a9eff' },
            { label: 'ERROR RATE', value: `${((totalErrors / Math.max(totalRequests, 1)) * 100).toFixed(2)}%`, sub: `${totalErrors} errors`, accent: totalErrors > 10 ? '#ff3d5a' : '#00e87a' },
            { label: 'METRICS RECEIVED', value: metrics.length, sub: 'this session', accent: '#a78bfa' },
          ].map(kpi => (
            <div className="kpi-card" key={kpi.label}>
              <div className="kpi-label">{kpi.label}</div>
              <div className="kpi-value" style={{ color: kpi.accent }}>{kpi.value}</div>
              <div className="kpi-sub">{kpi.sub}</div>
            </div>
          ))}
        </div>
        <div className="grid-main">
          <div className="col-left">
            <section className="panel">
              <div className="panel-header"><span className="panel-title">SERVICE REGISTRY</span><span className="panel-count">{services.length} SERVICES</span></div>
              <div className="services-list">
                {services.map(svc => (
                  <div className="service-row" key={svc.serviceId}>
                    <div className="service-info"><div className="service-name">{svc.serviceName}</div><div className="service-id">{svc.serviceId}</div><StatusBadge status={svc.status} /></div>
                    <div className="service-gauges"><Gauge value={svc.metrics.cpu} color={svc.metrics.cpu > 70 ? '#ff6b35' : '#4a9eff'} /><div className="gauge-label">CPU</div><Gauge value={svc.metrics.memory} color={svc.metrics.memory > 80 ? '#ff3d5a' : '#a78bfa'} /><div className="gauge-label">MEM</div></div>
                    <div className="service-stats"><div className="stat"><span className="stat-val">{svc.metrics.requests?.toLocaleString() ?? '—'}</span><span className="stat-lbl">reqs</span></div><div className="stat"><span className="stat-val" style={{ color: (svc.metrics.errors || 0) > 0 ? '#ff3d5a' : '#00e87a' }}>{svc.metrics.errors ?? 0}</span><span className="stat-lbl">errs</span></div><div className="stat"><span className="stat-val">{svc.uptime.toFixed(2)}%</span><span className="stat-lbl">uptime</span></div></div>
                  </div>
                ))}
              </div>
            </section>
            <section className="panel">
              <div className="panel-header"><span className="panel-title">INCIDENT FEED</span><span className="panel-count incident-count">{incidents.filter(i => !i.resolvedAt).length} OPEN</span></div>
              <div className="incidents-list">
                {incidents.map(inc => (
                  <div className={`incident-row severity-${inc.severity}`} key={inc.id}>
                    <div className="incident-top"><SeverityChip severity={inc.severity} /><span className="incident-service">{inc.serviceName}</span><span className="incident-time">{Math.round((Date.now() - inc.triggeredAt.getTime()) / 60000)}m ago</span></div>
                    <div className="incident-title">{inc.title}</div>
                    <div className="incident-desc">{inc.description}</div>
                    {inc.suggestedActions && <div className="incident-actions">{inc.suggestedActions.map((a, i) => <span key={i} className="action-chip">→ {a}</span>)}</div>}
                  </div>
                ))}
              </div>
            </section>
          </div>
          <div className="col-right">
            <section className="panel">
              <div className="panel-header"><span className="panel-title">SYSTEM TELEMETRY</span><span className="panel-count">LIVE · 1.5s</span></div>
              <div className="charts-grid">
                <div className="chart-block"><div className="chart-header"><span className="chart-label">CPU LOAD</span><span className="chart-val" style={{ color: '#4a9eff' }}>{cpuHistory[cpuHistory.length-1]?.toFixed(1)}%</span></div><Sparkline values={cpuHistory} color="#4a9eff" height={48} /></div>
                <div className="chart-block"><div className="chart-header"><span className="chart-label">MEMORY</span><span className="chart-val" style={{ color: '#a78bfa' }}>{memHistory[memHistory.length-1]?.toFixed(1)}%</span></div><Sparkline values={memHistory} color="#a78bfa" height={48} /></div>
              </div>
            </section>
            <section className="panel panel-stream">
              <div className="panel-header"><span className="panel-title">METRICS STREAM</span><span className="panel-count">{metrics.length} EVENTS</span></div>
              <div className="stream" ref={streamRef}>
                {[...metrics].reverse().map((m, i) => (
                  <div className="stream-row" key={i}>
                    <span className="stream-time">{new Date(m.timestamp).toLocaleTimeString('en', { hour12: false })}</span>
                    <span className="stream-svc">{m.serviceId.split('-').map((w: string) => w[0]).join('').toUpperCase()}</span>
                    <span className="stream-type">{m.metricType}</span>
                    <span className="stream-val" style={{ color: m.value > 80 ? '#ff3d5a' : m.value > 60 ? '#f5a623' : '#00e87a' }}>{m.value.toFixed(2)} {m.unit}</span>
                  </div>
                ))}
                {metrics.length === 0 && <div className="stream-empty">Waiting for metric events...</div>}
              </div>
            </section>
            <section className="panel">
              <div className="panel-header"><span className="panel-title">WEBSOCKET</span></div>
              <div className="conn-details">
                <div className="conn-row"><span>STATE</span><span style={{ color: connection.isConnected ? '#00e87a' : '#888' }}>{connection.isConnected ? 'CONNECTED' : 'DISCONNECTED (mock)'}</span></div>
                <div className="conn-row"><span>AUTH</span><span style={{ color: connection.isAuthenticated ? '#00e87a' : '#888' }}>{connection.isAuthenticated ? 'VERIFIED' : '—'}</span></div>
                <div className="conn-row"><span>ENDPOINT</span><span>ws://localhost:3001/ws</span></div>
                <div className="conn-row"><span>TICK</span><span style={{ color: '#4a9eff' }}>#{tick}</span></div>
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
