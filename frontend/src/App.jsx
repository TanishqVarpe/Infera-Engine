import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

async function apiRequest(path, options) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch {
    throw new Error("Cannot reach the Infera API. Make sure the backend is running.");
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.detail || `The API returned an error (${response.status}).`);
  }
  return body;
}

async function streamAnalysis(topic, onEvent) {
  let response;
  try {
    response = await fetch(`${API_BASE}/api/analyze/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic }),
    });
  } catch {
    throw new Error("Cannot reach the Infera API. Make sure the backend is running.");
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || `The API returned an error (${response.status}).`);
  }
  if (!response.body) {
    throw new Error("The browser could not read progress updates from the API.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let resultReceived = false;

  function dispatchFrame(frame) {
    const dataLine = frame.split(/\r?\n/).find((line) => line.startsWith("data:"));
    if (!dataLine) return;

    let event;
    try {
      event = JSON.parse(dataLine.slice(5).trimStart());
    } catch {
      throw new Error("The API sent an unreadable progress update.");
    }

    if (event.type === "error") {
      throw new Error(event.detail || "The analysis failed.");
    }
    if (event.type === "result") {
      resultReceived = true;
    }
    onEvent(event);
  }

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() || "";
      frames.forEach(dispatchFrame);
    }

    buffer += decoder.decode();
    if (buffer.trim()) dispatchFrame(buffer);
  } finally {
    reader.releaseLock();
  }

  if (!resultReceived) {
    throw new Error("The API stream ended before the analysis finished.");
  }
}

function formatDate(timestamp) {
  if (!timestamp) return "Saved analysis";
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? "Saved analysis"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function ResultSection({ title, children, className = "" }) {
  return (
    <section className={`result-section ${className}`}>
      <div className="section-heading">
        <span className="section-mark" aria-hidden="true" />
        <h2>{title}</h2>
      </div>
      {children}
    </section>
  );
}

function AgentProgress({ stages }) {
  const currentStage = stages.find((stage) => stage.status === "running");

  return (
    <section className="agent-progress" aria-label="Live agent progress" aria-live="polite">
      {currentStage ? (
        <div className="agent-progress-current">
          <span className="progress-spinner" aria-hidden="true" />
          <div>
            <span className="progress-label">CURRENTLY RUNNING</span>
            <strong>{currentStage.agent}</strong>
            <p>{currentStage.work}</p>
          </div>
        </div>
      ) : (
        <div className="agent-progress-current">
          <span className="progress-spinner" aria-hidden="true" />
          <div>
            <span className="progress-label">ANALYSIS STATUS</span>
            <strong>Connecting to the analysis pipeline</strong>
          </div>
        </div>
      )}
      {stages.length > 0 && (
        <ol className="agent-stage-list">
          {stages.map((stage, index) => (
            <li className={`agent-stage ${stage.status}`} key={stage.id}>
              <span className="stage-status-icon" aria-hidden="true">
                {stage.status === "complete" ? "✓" : stage.status === "failed" ? "!" : String(index + 1).padStart(2, "0")}
              </span>
              <div>
                <strong>{stage.name}</strong>
                <span>{stage.agent}</span>
              </div>
              <span className="stage-status-label">
                {stage.status === "complete" ? "Done" : stage.status === "running" ? "Running" : stage.status === "failed" ? "Failed" : "Waiting"}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function AnalysisReport({ analysis }) {
  const entity = analysis.entity_card;
  const scenarios = analysis.structured_scenarios?.scenarios || [];
  const [scenarioText = "", critiqueText = ""] = (analysis.scenarios_text || "")
    .split("### Red Team Critique");

  return (
    <div className="report">
      <div className="report-title">
        <div>
          <p className="eyebrow">ANALYSIS REPORT</p>
          <h1>{analysis.topic}</h1>
        </div>
        <span className="saved-date">{formatDate(analysis.timestamp)}</span>
      </div>

      {analysis.analysis && (
        <ResultSection title="Executive summary" className="summary-section">
          <div className="report-copy markdown-copy"><ReactMarkdown>{analysis.analysis}</ReactMarkdown></div>
        </ResultSection>
      )}

      {entity && (
        <ResultSection title="Entity profile" className="entity-section">
          <div className="entity-grid">
            <div><span>Name</span><strong>{entity.name || "—"}</strong></div>
            <div><span>Type</span><strong>{entity.entity_type || "—"}</strong></div>
            <div><span>Jurisdiction</span><strong>{entity.jurisdiction || "—"}</strong></div>
            <div><span>Context</span><strong>{entity.role_or_context || "—"}</strong></div>
          </div>
        </ResultSection>
      )}

      {analysis.research && (
        <ResultSection title="Research brief">
          <div className="report-copy markdown-copy"><ReactMarkdown>{analysis.research}</ReactMarkdown></div>
        </ResultSection>
      )}

      {analysis.uncertainties && (
        <ResultSection title="Key uncertainties">
          <div className="report-copy markdown-copy"><ReactMarkdown>{analysis.uncertainties}</ReactMarkdown></div>
        </ResultSection>
      )}

      {scenarios.length > 0 ? (
        <ResultSection title="Possible futures">
          <div className="scenario-grid">
            {scenarios.map((scenario) => (
              <article className="scenario-card" key={scenario.scenario_name}>
                <div className="scenario-topline">
                  <span>{scenario.time_horizon}</span>
                  <span className="scenario-dot" aria-hidden="true" />
                </div>
                <h3>{scenario.scenario_name}</h3>
                <p>{scenario.forecast_statement}</p>
                {scenario.evidence_for?.length > 0 && (
                  <div className="evidence">
                    <span>Signals to watch</span>
                    <p>{scenario.evidence_for.join(" · ")}</p>
                  </div>
                )}
              </article>
            ))}
          </div>
        </ResultSection>
      ) : analysis.scenarios_text ? (
        <ResultSection title="Possible futures">
          <div className="report-copy markdown-copy"><ReactMarkdown>{scenarioText.trim()}</ReactMarkdown></div>
        </ResultSection>
      ) : null}

      {critiqueText.trim() && (
        <ResultSection title="Red-team review" className="critique-section">
          <div className="report-copy markdown-copy"><ReactMarkdown>{critiqueText.trim()}</ReactMarkdown></div>
        </ResultSection>
      )}
    </div>
  );
}

export default function App() {
  const [topic, setTopic] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [recent, setRecent] = useState([]);
  const [apiReady, setApiReady] = useState(false);
  const [apiConfigured, setApiConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState([]);
  const [error, setError] = useState("");
  const [activePage, setActivePage] = useState("workspace");

  async function refreshRecent() {
    const saved = await apiRequest("/api/analyses");
    setRecent(saved);
  }

  useEffect(() => {
    apiRequest("/api/health")
      .then((health) => {
        setApiReady(true);
        setApiConfigured(health.configured);
      })
      .catch((requestError) => {
        setApiReady(false);
        setError(requestError.message);
      });

    refreshRecent().catch((requestError) => setError(requestError.message));
  }, []);

  async function runAnalysis(event) {
    event.preventDefault();
    const query = topic.trim();
    if (!query) {
      setError("Enter a topic to start an analysis.");
      return;
    }

    setBusy(true);
    setProgress([]);
    setError("");
    setActivePage("workspace");
    try {
      await streamAnalysis(query, (event) => {
        if (event.type === "pipeline") {
          setProgress(event.stages);
        } else if (event.type === "stage") {
          setProgress((stages) =>
            stages.map((stage) =>
              stage.id === event.stage.id ? event.stage : stage,
            ),
          );
        } else if (event.type === "result") {
          setAnalysis(event.result);
        }
      });
      setTopic("");
      await refreshRecent();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function openSaved(item) {
    setError("");
    try {
      const saved = await apiRequest(`/api/analysis?topic=${encodeURIComponent(item.topic)}`);
      setAnalysis(saved);
      setActivePage("workspace");
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  function startNewAnalysis() {
    setAnalysis(null);
    setActivePage("workspace");
    setError("");
  }

  return (
    <div className="app-shell">
      <aside className="rail">
        <button className="brand" type="button" onClick={startNewAnalysis} aria-label="Infera home">
          <span className="brand-symbol">in</span>
          <span className="brand-name">infera</span>
        </button>
        <div className="rail-rule" />
        <p className="rail-label">WORKSPACE</p>
        <button
          className={`rail-link ${activePage === "workspace" ? "selected" : ""}`}
          onClick={startNewAnalysis}
        >
          <span className="rail-icon">01</span>
          <span>New analysis</span>
        </button>
        <button
          className={`rail-link ${activePage === "saved" ? "selected" : ""}`}
          onClick={() => setActivePage("saved")}
        >
          <span className="rail-icon">02</span>
          <span>Saved briefs</span>
          {recent.length > 0 && <span className="rail-count">{recent.length}</span>}
        </button>

        <div className="rail-rule recent-rule" />
        <p className="rail-label">RECENT</p>
        <div className="rail-recent">
          {recent.slice(0, 5).map((item) => (
            <button className="recent-link" key={item.topic} onClick={() => openSaved(item)}>
              <span className="recent-indicator" />
              <span>{item.topic}</span>
            </button>
          ))}
          {recent.length === 0 && <p className="rail-empty">Your saved briefs will appear here.</p>}
        </div>

        <div className="rail-footer">
          <span className={`connection-dot ${apiReady ? "online" : ""}`} />
          <span>{apiReady ? "API connected" : "API unavailable"}</span>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Infera</span><span className="crumb-slash">/</span>{activePage === "saved" ? "Saved briefs" : "Workspace"}</div>
          <div className="topbar-right">
            <span className={`provider-status ${apiReady && apiConfigured ? "ready" : ""}`}>
              <span /> OpenRouter {apiConfigured ? "ready" : "setup required"}
            </span>
            <span className="avatar">I</span>
          </div>
        </header>

        <div className="page-content">
          {busy && <AgentProgress stages={progress} />}
          {activePage === "saved" ? (
            <section className="saved-page">
              <p className="eyebrow">YOUR LIBRARY</p>
              <h1>Saved briefs</h1>
              <p className="page-intro">Return to an earlier investigation and its forecast.</p>
              {error && <div className="notice error-notice" role="alert">{error}</div>}
              {recent.length > 0 ? (
                <div className="saved-grid">
                  {recent.map((item) => (
                    <button className="saved-card" key={item.topic} onClick={() => openSaved(item)}>
                      <span className="saved-card-date">{formatDate(item.timestamp)}</span>
                      <strong>{item.topic}</strong>
                      <span className="saved-card-open">Open brief <span aria-hidden="true">↗</span></span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="empty-library">No saved analyses yet. Start with a question in your workspace.</div>
              )}
            </section>
          ) : analysis ? (
            <AnalysisReport analysis={analysis} />
          ) : (
            <section className="welcome">
              <p className="eyebrow">INFERA ANALYSIS WORKSPACE</p>
              <h1>Research a topic.<br />Explore possible futures.</h1>
              <p className="welcome-copy">
                Enter a developing issue or question. Infera gathers evidence, summarizes the
                drivers, and compares plausible outcomes.
              </p>
              <form className="search-panel" onSubmit={runAnalysis}>
                <label htmlFor="topic">Topic or question</label>
                <div className="search-row">
                  <span className="search-icon" aria-hidden="true" />
                  <input
                    id="topic"
                    value={topic}
                    onChange={(event) => setTopic(event.target.value)}
                    placeholder="Enter a topic, event, or question"
                    maxLength={500}
                    disabled={busy}
                  />
                  <button type="submit" disabled={busy || !apiReady || !apiConfigured}>
                    {busy ? <><span className="button-spinner" /> Running</> : <>Run analysis <span aria-hidden="true">→</span></>}
                  </button>
                </div>
                <div className="search-meta">
                  <span>Research · Analysis · Uncertainties · Scenarios</span>
                  <span>{topic.length}/500</span>
                </div>
              </form>

              {error && <div className="notice error-notice" role="alert">{error}</div>}
              {!error && apiReady && !apiConfigured && (
                <div className="notice" role="status">Add OPENROUTER_API_KEY to the backend .env file to run analyses.</div>
              )}
              {!apiReady && !error && (
                <div className="notice" role="status">Start the backend API to connect your workspace.</div>
              )}

              <div className="workflow">
                <div className="workflow-heading">
                  <div>
                    <p className="eyebrow">ANALYSIS PROCESS</p>
                    <h2>What happens next</h2>
                  </div>
                </div>
                <div className="workflow-grid">
                  {[
                    ["01", "Resolve entity", "Identify the main subject and relevant context."],
                    ["02", "Research", "Collect current evidence and source material."],
                    ["03", "Reconcile", "Check the subject against the research."],
                    ["04", "Analyze", "Summarize current conditions and key drivers."],
                    ["05", "Identify uncertainty", "Surface factors that could change the outlook."],
                    ["06", "Build scenarios", "Compare possible outcomes and review assumptions."],
                  ].map(([number, title, description]) => (
                    <article className="workflow-card" key={number}>
                      <span>{number}</span>
                      <h3>{title}</h3>
                      <p>{description}</p>
                    </article>
                  ))}
                </div>
              </div>

              {recent.length > 0 && (
                <section className="recent-work">
                  <div className="recent-work-heading">
                    <div><p className="eyebrow">PICK UP WHERE YOU LEFT OFF</p><h2>Recent briefs</h2></div>
                    <button onClick={() => setActivePage("saved")}>View library <span aria-hidden="true">→</span></button>
                  </div>
                  <div className="recent-work-grid">
                    {recent.slice(0, 3).map((item) => (
                      <button className="recent-work-card" key={item.topic} onClick={() => openSaved(item)}>
                        <span>{formatDate(item.timestamp)}</span>
                        <strong>{item.topic}</strong>
                        <span className="recent-work-arrow" aria-hidden="true">↗</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </section>
          )}

          {analysis && error && <div className="notice error-notice report-error" role="alert">{error}</div>}
        </div>
        <footer className="page-footer">
          <span>INFERA <span className="footer-divider">/</span> GROUNDED FORECASTING</span>
          <span>Analysis supports judgment; it does not replace it.</span>
        </footer>
      </main>
    </div>
  );
}
