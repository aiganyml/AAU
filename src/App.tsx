import { useEffect, useRef, useState } from "react";

type Priority = "high" | "medium" | "low" | "demo";
type ClaimId = 1 | 2 | 3 | 4 | 5;
type Example = 1 | 2;
type Concept = "A" | "B";
type PanelView = "home" | "interface";

type ScientificSource = {
  claimTitle: string;
  claimText: string;
  title: string;
  authors: string;
  venue: string;
  year: string;
  url: string;
  summary: string;
  status: string;
  limitations: string;
};

const exerciseSources: Record<ClaimId, ScientificSource> = {
  1: {
    claimTitle: "Heart health",
    claimText: "Strengthens your heart and can lower the risk of cardiovascular disease.",
    title: "Physical activity",
    authors: "World Health Organization",
    venue: "WHO fact sheet",
    year: "2024",
    url: "https://www.who.int/news-room/fact-sheets/detail/physical-activity",
    summary:
      "WHO reports that regular physical activity helps prevent and manage cardiovascular disease and is associated with lower cardiovascular and all-cause mortality.",
    status: "Authoritative source verified",
    limitations:
      "This population-level guidance supports reduced cardiovascular risk; it does not quantify an individual person’s benefit or establish that every exercise routine strengthens the heart equally.",
  },
  2: {
    claimTitle: "Strength and fitness",
    claimText: "Builds muscle, supports bone health, and improves endurance.",
    title: "Benefits of Physical Activity",
    authors: "Centers for Disease Control and Prevention",
    venue: "CDC Physical Activity Basics",
    year: "2024",
    url: "https://www.cdc.gov/physical-activity-basics/benefits/index.html",
    summary:
      "CDC explains that muscle-strengthening activity can increase or maintain muscle mass and strength and that physical activity helps protect bones, joints, and everyday physical function.",
    status: "Authoritative source verified",
    limitations:
      "The page supports muscle and bone benefits. The response’s broad endurance wording depends on exercise type, dose, baseline fitness, and population.",
  },
  3: {
    claimTitle: "Weight management",
    claimText: "Helps you burn energy and maintain a healthy weight.",
    title: "Physical Activity and Your Weight and Health",
    authors: "Centers for Disease Control and Prevention",
    venue: "CDC Healthy Weight and Growth",
    year: "2024",
    url: "https://www.cdc.gov/healthy-weight-growth/physical-activity/index.html",
    summary:
      "CDC states that physical activity increases energy expenditure and can help maintain a healthy weight, while the amount needed varies by individual.",
    status: "Authoritative source verified; claim needs context",
    limitations:
      "Weight management also depends on eating patterns and individual energy needs. Physical activity alone does not guarantee weight loss or maintenance.",
  },
  4: {
    claimTitle: "Mood and stress",
    claimText: "Can reduce stress and symptoms of anxiety and depression.",
    title:
      "Effectiveness of physical activity interventions for improving depression, anxiety and distress: an overview of systematic reviews",
    authors: "Singh B, Olds T, Curtis R, et al.",
    venue: "British Journal of Sports Medicine",
    year: "2023",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC10579187/",
    summary:
      "This overview of systematic reviews found that physical activity interventions can reduce symptoms of depression, anxiety, and psychological distress across varied adult populations.",
    status: "Peer-reviewed source verified",
    limitations:
      "Effects varied across populations and interventions, and the review does not show that exercise replaces clinical care for anxiety or depression.",
  },
  5: {
    claimTitle: "Better sleep",
    claimText: "Can improve sleep quality and help you feel more energetic.",
    title: "The effects of physical activity on sleep: a meta-analytic review",
    authors: "Kredlow MA, Capozzoli MC, Hearon BA, Calkins AW, Otto MW",
    venue: "Journal of Behavioral Medicine",
    year: "2015",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4341978/",
    summary:
      "This meta-analysis found small-to-moderate improvements in several sleep outcomes following acute or regular exercise.",
    status: "Peer-reviewed source verified; partial claim coverage",
    limitations:
      "Sleep effects varied by study and outcome. The source addresses sleep more directly than the response’s separate claim about feeling more energetic.",
  },
};

const sleepSources: Record<ClaimId, ScientificSource> = {
  1: {
    claimTitle: "Learning and grades",
    claimText:
      "Consistent, high-quality sleep can improve learning and academic performance.",
    title:
      "Sleep quality, duration, and consistency are associated with better academic performance in college students",
    authors: "Okano K, Kaczmarzyk JR, Dave N, Gabrieli JDE, Grossman JC",
    venue: "npj Science of Learning",
    year: "2019",
    url: "https://www.nature.com/articles/s41539-019-0055-z",
    summary:
      "In 88 college students, better sleep quality, duration, and consistency were associated with better academic performance.",
    status: "Peer-reviewed source verified; association only",
    limitations:
      "This observational single-institution study shows association, not that improved sleep caused higher grades.",
  },
  2: {
    claimTitle: "Emotional regulation",
    claimText: "Sleep plays an important role in emotional regulation.",
    title: "Overnight therapy? The role of sleep in emotional brain processing",
    authors: "Walker MP, van der Helm E",
    venue: "Psychological Bulletin",
    year: "2009",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2890316/",
    summary:
      "This review describes evidence that sleep contributes to emotional memory processing and appropriate emotional reactivity.",
    status: "Peer-reviewed review verified",
    limitations:
      "The paper synthesizes mechanistic and experimental evidence; it does not establish identical emotional effects for every person or sleep pattern.",
  },
  3: {
    claimTitle: "Memory",
    claimText: "Getting enough sleep supports memory consolidation.",
    title: "About sleep’s role in memory",
    authors: "Rasch B, Born J",
    venue: "Physiological Reviews",
    year: "2013",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3768102/",
    summary:
      "This review explains how sleep supports consolidation by reactivating and reorganizing newly encoded memories.",
    status: "Peer-reviewed review verified",
    limitations:
      "The review supports a general role for sleep in memory consolidation, but effects vary by memory type, sleep stage, and study design.",
  },
  4: {
    claimTitle: "Concentration",
    claimText: "Sleep supports concentration.",
    title: "A meta-analysis of the impact of short-term sleep deprivation on cognitive variables",
    authors: "Lim J, Dinges DF",
    venue: "Psychological Bulletin",
    year: "2010",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3290659/",
    summary:
      "This meta-analysis found that short-term sleep deprivation impairs several cognitive functions, with especially strong effects on simple attention.",
    status: "Peer-reviewed meta-analysis verified",
    limitations:
      "The evidence concerns short-term sleep deprivation and cognitive testing; the broad term “concentration” covers more than the measured outcomes.",
  },
  5: {
    claimTitle: "Immune function",
    claimText: "Sleep plays an important role in immune function.",
    title: "Sleep and immune function",
    authors: "Besedovsky L, Lange T, Born J",
    venue: "Pflügers Archiv: European Journal of Physiology",
    year: "2012",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3256323/",
    summary:
      "This review describes bidirectional links between sleep and immune regulation, including effects on immune signaling and adaptive immune responses.",
    status: "Peer-reviewed review verified",
    limitations:
      "The source supports a regulatory relationship but does not imply that sleep alone prevents infection or guarantees a specific immune outcome.",
  },
};

function sourceVerificationNote(source: ScientificSource) {
  const isOfficialPage =
    source.venue.startsWith("WHO") || source.venue.startsWith("CDC");
  return isOfficialPage
    ? "Official source page and URL verified · retraction check not applicable"
    : "Citation and URL verified · retraction check not performed";
}

function Icon({
  name,
  size = 18,
}: {
  name:
    | "shield"
    | "close"
    | "plus"
    | "search"
    | "send"
    | "chevron"
    | "back"
    | "external"
    | "high"
    | "medium"
    | "low"
    | "spark"
    | "database"
    | "refresh"
    | "flag";
  size?: number;
}) {
  const paths: Record<string, React.ReactNode> = {
    shield: (
      <path d="M12 3 5 6v5c0 4.6 2.9 8.1 7 10 4.1-1.9 7-5.4 7-10V6l-7-3Z" />
    ),
    close: (
      <>
        <path d="m6 6 12 12" />
        <path d="M18 6 6 18" />
      </>
    ),
    plus: (
      <>
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-4-4" />
      </>
    ),
    send: (
      <>
        <path d="m21 3-8.5 18-2-8.5L3 9l18-6Z" />
        <path d="m10.5 12.5 5-4.5" />
      </>
    ),
    chevron: <path d="m8 10 4 4 4-4" />,
    back: <path d="m15 18-6-6 6-6" />,
    external: (
      <>
        <path d="M14 5h5v5" />
        <path d="m12 12 7-7" />
        <path d="M19 13v6H5V5h6" />
      </>
    ),
    high: (
      <>
        <path d="m8.3 3.5 7.4 0 4.8 4.8v7.4l-4.8 4.8H8.3l-4.8-4.8V8.3l4.8-4.8Z" />
        <path d="M12 8v5" />
        <path d="M12 16.5h.01" />
      </>
    ),
    medium: (
      <>
        <path d="M12 3 2.8 20h18.4L12 3Z" />
        <path d="M12 9v5" />
        <path d="M12 17h.01" />
      </>
    ),
    low: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 2.7 2.7L16.5 9" />
      </>
    ),
    spark: (
      <>
        <path d="m12 3 .8 3.2L16 7l-3.2.8L12 11l-.8-3.2L8 7l3.2-.8L12 3Z" />
        <path d="m18 13 .5 2 2 .5-2 .5-.5 2-.5-2-2-.5 2-.5.5-2Z" />
      </>
    ),
    database: (
      <>
        <ellipse cx="12" cy="5.5" rx="7" ry="3" />
        <path d="M5 5.5v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
        <path d="M5 11.5v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
      </>
    ),
    refresh: (
      <>
        <path d="M20 7v5h-5" />
        <path d="M4 17v-5h5" />
        <path d="M6.1 8.5A7 7 0 0 1 18.7 8L20 12" />
        <path d="M17.9 15.5A7 7 0 0 1 5.3 16L4 12" />
      </>
    ),
    flag: (
      <>
        <path d="M5 21V4" />
        <path d="M5 5h10l-1.5 3L15 11H5" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      className={`icon icon-${name}`}
      fill="none"
      height={size}
      viewBox="0 0 24 24"
      width={size}
    >
      {paths[name]}
    </svg>
  );
}

function StatusChip({
  priority,
  children,
  small = false,
}: {
  priority: Priority;
  children: React.ReactNode;
  small?: boolean;
}) {
  const icon =
    priority === "high"
      ? "high"
      : priority === "medium"
        ? "medium"
        : priority === "demo"
          ? "database"
          : "low";
  return (
    <span className={`status-chip ${priority} ${small ? "small" : ""}`}>
      <Icon name={icon} size={small ? 13 : 15} />
      {children}
    </span>
  );
}

function Claim({
  id,
  priority,
  children,
  ready,
  active,
  onSelect,
}: {
  id: ClaimId;
  priority: Priority;
  children: React.ReactNode;
  ready: boolean;
  active: boolean;
  onSelect: (id: ClaimId) => void;
}) {
  return (
    <button
      className={`claim ${ready ? priority : "checking"} ${active ? "active" : ""}`}
      onClick={() => onSelect(id)}
      type="button"
    >
      {children}
      <sup>{id}</sup>
    </button>
  );
}

function BrowserChrome({
  example,
  panelOpen,
  onOpenPanel,
  hintOpen,
  neverOpened,
  onDismissHint,
}: {
  example: Example;
  panelOpen: boolean;
  onOpenPanel: () => void;
  hintOpen: boolean;
  neverOpened: boolean;
  onDismissHint: () => void;
}) {
  return (
    <div className="browser-chrome">
      <div className="tab-strip">
        <div className="window-controls">
          <span />
          <span />
          <span />
        </div>
        <div className="browser-tab">
          <span className="tab-favicon">S</span>
          <span>
            {example === 1
              ? "Benefits of regular exercise"
              : "Sleep and academic performance"}
          </span>
          <Icon name="close" size={14} />
        </div>
        <button aria-label="New tab" className="chrome-button" type="button">
          <Icon name="plus" size={17} />
        </button>
      </div>
      <div className="toolbar">
        <div className="toolbar-nav">
          <span>‹</span>
          <span>›</span>
          <span>↻</span>
        </div>
        <div className="address-bar">
          <Icon name="shield" size={15} />
          <span>
            {example === 1
              ? "chatgpt.com/c/68a21d4e-exercise-benefits"
              : "chatgpt.com/c/academic-sleep"}
          </span>
        </div>
        <div className="extension-anchor">
          <button
            aria-describedby={hintOpen ? "extension-hint" : undefined}
            aria-label={panelOpen ? "AAU Trust Checker is open" : "Open AAU Trust Checker"}
            className={`extension-button ${panelOpen ? "open" : ""} ${neverOpened ? "attention" : ""}`}
            onClick={onOpenPanel}
            title={panelOpen ? "AAU Trust Checker" : "Verify this answer with AAU Trust Checker"}
            type="button"
          >
            <img alt="" height="21" src="/assets/cc754.svg" width="21" />
            {panelOpen && <span className="extension-dot" />}
          </button>
          {hintOpen && (
            <div className="extension-hint" id="extension-hint" role="status">
              <button
                aria-label="Dismiss tip"
                className="extension-hint-close"
                onClick={onDismissHint}
                type="button"
              >
                <Icon name="close" size={14} />
              </button>
              <strong>Verify this AI answer</strong>
              <p>
                Click the AAU Trust Checker icon to check the claims in this
                response against scientific sources.
              </p>
              <button className="extension-hint-action" onClick={onOpenPanel} type="button">
                Verify now
              </button>
            </div>
          )}
        </div>
        <div className="browser-avatar">AU</div>
        <span className="browser-menu">⋮</span>
      </div>
    </div>
  );
}

function ChatSidebar({ example }: { example: Example }) {
  return (
    <aside className="chat-sidebar">
      <div className="chat-brand"><Icon name="spark" size={20} /></div>
      <button className="new-chat" type="button">
        <Icon name="plus" size={18} />
        New chat
      </button>
      <button className="search-chats" type="button">
        <Icon name="search" size={17} />
        Search chats
        <kbd>⌘ K</kbd>
      </button>
      <div className="history-label">Today</div>
      <button className={`history-item ${example === 1 ? "selected" : ""}`} type="button">
        Benefits of regular exercise
      </button>
      <button className={`history-item ${example === 2 ? "selected" : ""}`} type="button">
        Sleep and academic performance
      </button>
      <button className="history-item" type="button">
        Planning a weekend trip
      </button>
      <button className="history-item" type="button">
        Writing a project proposal
      </button>
      <div className="sidebar-profile">
        <div className="avatar">JD</div>
        <div>
          <strong>Jamie Davis</strong>
          <span>Free</span>
        </div>
      </div>
    </aside>
  );
}

function ChatArea({
  example,
  verificationActive,
  ready,
  activeClaim,
  onClaimSelect,
}: {
  example: Example;
  verificationActive: boolean;
  ready: boolean;
  activeClaim: ClaimId | null;
  onClaimSelect: (id: ClaimId) => void;
}) {
  return (
    <section className="chat-shell">
      <ChatSidebar example={example} />
      <main className="conversation">
        <div className="conversation-topbar">
          <span>ChatGPT</span>
          <Icon name="chevron" size={14} />
          <span className="conversation-actions">⇧&nbsp; Share&nbsp;&nbsp;&nbsp; •••</span>
        </div>
        <div className="messages">
          <div className="user-message">
            {example === 1
              ? "What are the benefits of regular exercise?"
              : "How does sleep affect health and academic performance?"}
          </div>
          <div className="assistant-message">
            <div className="answer">
              {example === 1 ? (
                <div className="exercise-answer">
                  <p>Regular exercise benefits both your physical and mental health. Here are some of the main benefits:</p>
                  <ul>
                    <li>
                      <strong>Heart health:</strong>{" "}
                      {verificationActive ? (
                        <Claim active={activeClaim === 1} id={1} onSelect={onClaimSelect} priority="medium" ready={ready}>
                          Strengthens your heart and can lower the risk of cardiovascular disease.
                        </Claim>
                      ) : "Strengthens your heart and can lower the risk of cardiovascular disease."}
                    </li>
                    <li>
                      <strong>Strength and fitness:</strong>{" "}
                      {verificationActive ? (
                        <Claim active={activeClaim === 2} id={2} onSelect={onClaimSelect} priority="low" ready={ready}>
                          Builds muscle, supports bone health, and improves endurance.
                        </Claim>
                      ) : "Builds muscle, supports bone health, and improves endurance."}
                    </li>
                    <li>
                      <strong>Weight management:</strong>{" "}
                      {verificationActive ? (
                        <Claim active={activeClaim === 3} id={3} onSelect={onClaimSelect} priority="high" ready={ready}>
                          Helps you burn energy and maintain a healthy weight.
                        </Claim>
                      ) : "Helps you burn energy and maintain a healthy weight."}
                    </li>
                    <li>
                      <strong>Mood and stress:</strong>{" "}
                      {verificationActive ? (
                        <Claim active={activeClaim === 4} id={4} onSelect={onClaimSelect} priority="low" ready={ready}>
                          Can reduce stress and symptoms of anxiety and depression.
                        </Claim>
                      ) : "Can reduce stress and symptoms of anxiety and depression."}
                    </li>
                    <li>
                      <strong>Better sleep:</strong>{" "}
                      {verificationActive ? (
                        <Claim active={activeClaim === 5} id={5} onSelect={onClaimSelect} priority="low" ready={ready}>
                          Can improve sleep quality and help you feel more energetic.
                        </Claim>
                      ) : "Can improve sleep quality and help you feel more energetic."}
                    </li>
                  </ul>
                  <p>Start with activities you enjoy, like walking, cycling, or swimming, and build up gradually. Even small amounts of movement can make a difference.</p>
                </div>
              ) : verificationActive ? (
                <p>
                  Getting enough sleep supports{" "}
                <Claim
                  active={activeClaim === 3}
                  id={3}
                  onSelect={onClaimSelect}
                  priority="low"
                  ready={ready}
                >
                  memory consolidation
                </Claim>{" "}
                and{" "}
                <Claim
                  active={activeClaim === 4}
                  id={4}
                  onSelect={onClaimSelect}
                  priority="low"
                  ready={ready}
                >
                  concentration
                </Claim>
                .{" "}
                <Claim
                  active={activeClaim === 1}
                  id={1}
                  onSelect={onClaimSelect}
                  priority="high"
                  ready={ready}
                >
                  Consistent, high-quality sleep can improve learning and academic
                  performance.
                </Claim>{" "}
                Sleep also plays an important role in{" "}
                <Claim
                  active={activeClaim === 5}
                  id={5}
                  onSelect={onClaimSelect}
                  priority="low"
                  ready={ready}
                >
                  immune function
                </Claim>{" "}
                and{" "}
                <Claim
                  active={activeClaim === 2}
                  id={2}
                  onSelect={onClaimSelect}
                  priority="medium"
                  ready={ready}
                >
                  emotional regulation
                </Claim>
                .
                </p>
              ) : (
                <p>
                  Getting enough sleep supports memory consolidation and concentration.
                  Consistent, high-quality sleep can improve learning and academic
                  performance. Sleep also plays an important role in immune function and
                  emotional regulation.
                </p>
              )}
              <div className="answer-actions">
                <button aria-label="Copy answer" type="button">□</button>
                <button aria-label="Good answer" type="button">↑</button>
                <button aria-label="Poor answer" type="button">↓</button>
                <button aria-label="Read aloud" type="button">⌕</button>
                <button aria-label="Regenerate" type="button">↻</button>
              </div>
            </div>
          </div>
        </div>
        <div className="composer-wrap">
          <div className="composer">
            <span>Ask anything</span>
            <div className="composer-controls"><b>＋</b><small>☷&nbsp; Tools</small><span>♩</span><button aria-label="Voice mode" type="button">▮</button></div>
          </div>
          <div className="composer-note">ChatGPT can make mistakes. Check important info.</div>
        </div>
      </main>
    </section>
  );
}

function LoadingPanel() {
  return (
    <div className="panel-loading">
      <div className="checking-label">
        <span className="spinner" />
        Checking…
      </div>
      <div className="skeleton skeleton-summary" />
      {[1, 2, 3].map((item) => (
        <div className="skeleton-card" key={item}>
          <div className="skeleton line short" />
          <div className="skeleton line" />
          <div className="skeleton line medium-line" />
        </div>
      ))}
    </div>
  );
}

function SourceDetail({
  id,
  onBack,
}: {
  id: ClaimId;
  onBack: () => void;
}) {
  const source = sleepSources[id];
  const priority: Priority = id === 1 ? "high" : id === 2 ? "medium" : "low";
  return (
    <div className="source-detail">
      <button className="back-button" onClick={onBack} type="button">
        <Icon name="back" size={18} />
        Back to results
      </button>
      <div className="source-kicker">Source {id}</div>
      <h2>{source.title}</h2>
      <div className="source-citation">
        <strong>{source.authors}</strong>
        <span>
          {source.venue} · {source.year}
        </span>
      </div>
      <div className="detail-chips">
        <span className="neutral-chip">{source.status}</span>
      </div>
      <div className="detail-section-label">Evidence summary</div>
      <div className="evidence-passage">{source.summary}</div>
      <div className={`verdict ${priority}`}>
        <Icon name={priority === "high" ? "medium" : "low"} size={18} />
        <div>
          <span>Evidence status</span>
          <strong>{source.status}</strong>
        </div>
      </div>
      <p className="detail-explanation"><strong>Important limitation:</strong> {source.limitations}</p>
      <a
        className="primary-button full original-source-link"
        href={source.url}
        rel="noreferrer"
        target="_blank"
      >
        View original source
        <Icon name="external" size={16} />
      </a>
    </div>
  );
}

function ClaimCard({
  id,
  priority,
  title,
  expanded,
  onToggle,
  onSelect,
  onViewSource,
  sourceAvailable = true,
  statusLabel,
  active = false,
  children,
  cardRef,
}: {
  id: ClaimId;
  priority: Priority;
  title: string;
  expanded: boolean;
  onToggle: () => void;
  onSelect: () => void;
  onViewSource?: () => void;
  sourceAvailable?: boolean;
  statusLabel?: string;
  active?: boolean;
  children: React.ReactNode;
  cardRef: (node: HTMLDivElement | null) => void;
}) {
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [rechecking, setRechecking] = useState(false);

  const recheck = () => {
    setRechecking(true);
    window.setTimeout(() => setRechecking(false), 900);
  };

  return (
    <div
      className={`claim-card ${priority} ${expanded ? "expanded" : ""} ${active ? "active" : ""}`}
      onClick={onSelect}
      ref={cardRef}
    >
      <button
        aria-expanded={expanded}
        className="card-header"
        onClick={(event) => {
          event.stopPropagation();
          onSelect();
          onToggle();
        }}
        type="button"
      >
        <div>
          <StatusChip priority={priority}>
            {id} · {statusLabel ?? (priority === "high" ? "Check first" : "Consider checking")}
          </StatusChip>
          <h3>{title}</h3>
        </div>
        <span className={`chevron ${expanded ? "up" : ""}`}>
          <Icon name="chevron" size={18} />
        </span>
      </button>
      {expanded && (
        <div className="card-content" onClick={(event) => event.stopPropagation()}>
          {children}
          <div className="card-buttons">
            {sourceAvailable ? (
              <button className="primary-button" onClick={onViewSource} type="button">
                View source
              </button>
            ) : (
              <button className="secondary-button" disabled type="button">
                Evidence not provided
              </button>
            )}
          </div>
          <div className="card-text-actions">
            <button
              disabled={rechecking}
              onClick={recheck}
              type="button"
            >
              <Icon name="refresh" size={13} />
              {rechecking ? "Rechecking…" : "Recheck"}
            </button>
            <button onClick={() => setFeedbackSent(true)} type="button">
              <Icon name="flag" size={13} />
              This label looks wrong
            </button>
          </div>
          {feedbackSent && (
            <div className="feedback-confirmation">
              Thanks. This label will be reviewed.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ProvenanceBadge({ type }: { type: "database" | "ai" }) {
  return (
    <span className={`provenance-badge ${type}`}>
      <Icon name={type === "database" ? "database" : "spark"} size={12} />
      {type === "database" ? "Database check" : "AI estimate"}
    </span>
  );
}

function ProvenanceRows({
  rows,
}: {
  rows: Array<{ type: "database" | "ai"; text: string }>;
}) {
  return (
    <div className="provenance-rows">
      {rows.map((row) => (
        <div className="provenance-row" key={row.text}>
          <ProvenanceBadge type={row.type} />
          <span>{row.text}</span>
        </div>
      ))}
    </div>
  );
}

function ResultsPanel({
  expanded,
  setExpanded,
  activeClaim,
  onCardSelect,
  onViewSource,
  cardRefs,
}: {
  expanded: Record<1 | 2, boolean>;
  setExpanded: React.Dispatch<React.SetStateAction<Record<1 | 2, boolean>>>;
  activeClaim: ClaimId | null;
  onCardSelect: (id: ClaimId) => void;
  onViewSource: (id: ClaimId) => void;
  cardRefs: React.MutableRefObject<Partial<Record<ClaimId, HTMLDivElement | null>>>;
}) {
  const [showRanking, setShowRanking] = useState(false);
  const [showSupported, setShowSupported] = useState(false);
  const lowerClaims: ClaimId[] = [3, 4, 5];
  return (
    <>
      <div className="summary">
        <div className="summary-row">
          <strong>5 claims</strong>
          <StatusChip priority="high" small>1 check first</StatusChip>
          <StatusChip priority="medium" small>1 consider</StatusChip>
          <StatusChip priority="low" small>3 lower priority</StatusChip>
        </div>
        <button
          aria-expanded={showRanking}
          className="text-link"
          onClick={() => setShowRanking((value) => !value)}
          type="button"
        >
          How is this ranked?
          <Icon name="chevron" size={15} />
        </button>
        {showRanking && (
          <div className="ranking-note">
            Priority = importance to your question × strength of evidence.
            A database check can confirm that a paper exists, whether it has
            been retracted, and what kind of venue it is. An AI estimate judges
            how the source summary relates to the claim. Citation metadata and
            links were verified for this prototype, but no retraction check or
            word-for-word passage verification was performed. A related source
            alone does not make a claim supported.
          </div>
        )}
      </div>
      <div className="cards">
        <ClaimCard
          cardRef={(node) => { cardRefs.current[1] = node; }}
          expanded={expanded[1]}
          id={1}
          onSelect={() => onCardSelect(1)}
          onToggle={() => setExpanded((value) => ({ ...value, 1: !value[1] }))}
          onViewSource={() => onViewSource(1)}
          priority="high"
          title={sleepSources[1].claimText}
        >
          <ProvenanceRows
            rows={[
              {
                type: "database",
                text: "Citation and URL verified on the publisher page",
              },
              {
                type: "database",
                text: "Retraction check not performed",
              },
              {
                type: "ai",
                text: "Source summary shows association, not cause",
              },
            ]}
          />
          <div className="reason-tags">
            <span>Answer says ‘improve’; studies show association</span>
            <span>Single-university sample</span>
          </div>
          <div className="source-box">
            <div className="source-heading">
              <strong>{sleepSources[1].title}</strong>
              <span className="incomplete-tag">Association only</span>
            </div>
            <span className="journal">
              {sleepSources[1].authors} · {sleepSources[1].venue} · {sleepSources[1].year}
            </span>
            <p>{sleepSources[1].summary}</p>
            <p className="source-limitation">
              <strong>Limitation:</strong> {sleepSources[1].limitations}
            </p>
            <a
              className="original-source-link inline"
              href={sleepSources[1].url}
              rel="noreferrer"
              target="_blank"
            >
              View original source <Icon name="external" size={13} />
            </a>
          </div>
        </ClaimCard>
        <ClaimCard
          cardRef={(node) => { cardRefs.current[2] = node; }}
          expanded={expanded[2]}
          id={2}
          onSelect={() => onCardSelect(2)}
          onToggle={() => setExpanded((value) => ({ ...value, 2: !value[2] }))}
          onViewSource={() => onViewSource(2)}
          priority="medium"
          title={sleepSources[2].claimText}
        >
          <ProvenanceRows
            rows={[
              { type: "database", text: "Citation and URL verified on PubMed Central" },
              {
                type: "database",
                text: "Retraction check not performed",
              },
              {
                type: "ai",
                text: "Review is relevant; evidence is synthesized, not a single verified passage",
              },
            ]}
          />
          <div className="source-box">
            <div className="source-heading">
              <strong>{sleepSources[2].title}</strong>
              <span className="incomplete-tag">{sleepSources[2].status}</span>
            </div>
            <span className="journal">
              {sleepSources[2].authors} · {sleepSources[2].venue} · {sleepSources[2].year}
            </span>
            <p>{sleepSources[2].summary}</p>
            <p className="source-limitation">
              <strong>Limitation:</strong> {sleepSources[2].limitations}
            </p>
            <a
              className="original-source-link inline"
              href={sleepSources[2].url}
              rel="noreferrer"
              target="_blank"
            >
              View original source <Icon name="external" size={13} />
            </a>
          </div>
        </ClaimCard>
        <div className="supported-group">
          <button
            aria-expanded={showSupported}
            className="supported-toggle"
            onClick={() => setShowSupported((value) => !value)}
            type="button"
          >
            <span>
              <Icon name="low" size={18} />
              {showSupported ? "Hide lower-priority claims" : "Show 3 lower-priority claims"}
            </span>
            <span className={`chevron ${showSupported ? "up" : ""}`}>
              <Icon name="chevron" size={18} />
            </span>
          </button>
          {showSupported && (
            <div className="compact-list">
              {lowerClaims.map((id) => {
                const source = sleepSources[id];
                return (
                  <div
                    className={`compact-card ${activeClaim === id ? "active" : ""}`}
                    key={id}
                    onClick={() => onCardSelect(id)}
                    ref={(node) => { cardRefs.current[id] = node; }}
                  >
                    <span className="compact-number">
                      <Icon name="low" size={15} />
                      {id}
                    </span>
                    <span>
                      <strong>{source.claimTitle}</strong>
                      <small>
                        {source.authors} · {source.year} · {source.venue}
                      </small>
                      <span className="compact-status">{source.status}</span>
                      <span className="compact-summary">{source.summary}</span>
                      <span className="compact-limit">
                        <strong>Limitation:</strong> {source.limitations}
                      </span>
                      <span className="compact-provenance">
                        <ProvenanceBadge type="database" />
                        <span>Citation and URL verified · retraction check not performed</span>
                      </span>
                      <span className="compact-provenance">
                        <ProvenanceBadge type="ai" />
                        <span>Summary is relevant · see limitations</span>
                      </span>
                    </span>
                    <span className="compact-actions">
                    <button
                      className="compact-view"
                      onClick={(event) => {
                        event.stopPropagation();
                        onViewSource(id);
                      }}
                      type="button"
                    >
                      View
                    </button>
                    <a
                      aria-label={`View original source for ${source.claimTitle}`}
                      className="compact-view original"
                      href={source.url}
                      onClick={(event) => event.stopPropagation()}
                      rel="noreferrer"
                      target="_blank"
                    >
                      View original source ↗
                    </a>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <footer className="panel-footer">
        <p>Labels help you decide where to look. Check the evidence before using a claim.</p>
        <p>This prototype uses predefined examples and does not perform live fact-checking.</p>
      </footer>
    </>
  );
}

const evidenceSources: Record<Example, ScientificSource[]> = {
  1: [1, 2, 3, 4, 5].map((id) => exerciseSources[id as ClaimId]),
  2: [3, 4, 1, 5, 2].map((id) => sleepSources[id as ClaimId]),
};

function ExerciseSourceDetail({
  id,
  onBack,
}: {
  id: ClaimId;
  onBack: () => void;
}) {
  const source = exerciseSources[id];
  return (
    <div className="source-detail">
      <button className="back-button" onClick={onBack} type="button">
        <Icon name="back" size={18} />
        Back to results
      </button>
      <div className="source-kicker">Source {id}</div>
      <h2>{source.title}</h2>
      <div className="source-citation">
        <strong>{source.authors}</strong>
        <span>{source.venue} · {source.year}</span>
      </div>
      <div className="detail-chips">
        <span className="access-chip">{source.status}</span>
      </div>
      <div className="detail-section-label">Evidence summary</div>
      <div className="evidence-passage">{source.summary}</div>
      <div className="verdict demo">
        <Icon name="database" size={18} />
        <div>
          <span>Evidence status</span>
          <strong>{source.status}</strong>
        </div>
      </div>
      <p className="detail-explanation">
        <strong>Important limitation:</strong> {source.limitations}
      </p>
      <a
        className="primary-button full original-source-link"
        href={source.url}
        rel="noreferrer"
        target="_blank"
      >
        View original source
        <Icon name="external" size={16} />
      </a>
    </div>
  );
}

function ExerciseResultsPanel({
  activeClaim,
  cardRefs,
  onCardSelect,
}: {
  activeClaim: ClaimId | null;
  cardRefs: React.MutableRefObject<Partial<Record<ClaimId, HTMLDivElement | null>>>;
  onCardSelect: (id: ClaimId) => void;
}) {
  const [showRanking, setShowRanking] = useState(false);
  const [showLowerPriority, setShowLowerPriority] = useState(false);
  const [sourceId, setSourceId] = useState<ClaimId | null>(null);
  const [expandedClaims, setExpandedClaims] = useState<Record<ClaimId, boolean>>({
    1: false,
    2: false,
    3: true,
    4: false,
    5: false,
  });
  const lowerClaims: ClaimId[] = [2, 4, 5];

  useEffect(() => {
    if (activeClaim === 1 || activeClaim === 3) {
      setExpandedClaims((value) => ({ ...value, [activeClaim]: true }));
    }
    if (activeClaim === 2 || activeClaim === 4 || activeClaim === 5) {
      setShowLowerPriority(true);
    }
  }, [activeClaim]);

  if (sourceId !== null) {
    return <ExerciseSourceDetail id={sourceId} onBack={() => setSourceId(null)} />;
  }

  const renderPriorityCard = (id: 1 | 3, priority: "high" | "medium") => {
    const claim = exerciseSources[id];
    const isWeightClaim = id === 3;
    return (
      <ClaimCard
        active={activeClaim === id}
        cardRef={(node) => { cardRefs.current[id] = node; }}
        expanded={expandedClaims[id]}
        id={id}
        key={id}
        onSelect={() => onCardSelect(id)}
        onToggle={() =>
          setExpandedClaims((value) => ({ ...value, [id]: !value[id] }))
        }
        onViewSource={() => setSourceId(id)}
        priority={priority}
        statusLabel={isWeightClaim ? "Check first" : "Consider checking"}
        title={claim.claimText}
      >
        <ProvenanceRows
          rows={[
            {
              type: "database",
              text: `Citation and URL verified: ${claim.title}`,
            },
            {
              type: "database",
              text: sourceVerificationNote(claim),
            },
            {
              type: "ai",
              text: isWeightClaim
                ? "Evidence summary adds important limits to the broad claim"
                : "Evidence summary is relevant; see source limitations",
            },
          ]}
        />
        <div className="reason-tags">
          {isWeightClaim ? (
            <>
              <span>Broad claim depends on diet and individual needs</span>
              <span>Official source says individual needs vary</span>
            </>
          ) : (
            <>
              <span>High-impact health claim</span>
              <span>Source supports reduced population-level risk, not an individual guarantee</span>
            </>
          )}
        </div>
        <div className="source-box">
          <div className="source-heading">
            <strong>{claim.title}</strong>
            <span className="incomplete-tag">{claim.status}</span>
          </div>
          <span className="journal">
            {claim.authors} · {claim.venue} · {claim.year}
          </span>
          <p>{claim.summary}</p>
          <p className="source-limitation">
            <strong>Limitation:</strong> {claim.limitations}
          </p>
          <a
            className="original-source-link inline"
            href={claim.url}
            rel="noreferrer"
            target="_blank"
          >
            View original source <Icon name="external" size={13} />
          </a>
        </div>
      </ClaimCard>
    );
  };

  return (
    <>
      <div className="summary">
        <div className="summary-row">
          <strong>5 claims</strong>
          <StatusChip priority="high" small>1 check first</StatusChip>
          <StatusChip priority="medium" small>1 consider</StatusChip>
          <StatusChip priority="low" small>3 lower priority</StatusChip>
        </div>
        <button
          aria-expanded={showRanking}
          className="text-link"
          onClick={() => setShowRanking((value) => !value)}
          type="button"
        >
          How is this ranked?
          <Icon name="chevron" size={15} />
        </button>
        {showRanking && (
          <div className="ranking-note">
            Priority = importance to your question × strength of evidence.
            A database check can confirm that a source exists, whether it has
            been retracted, and what kind of venue it is. An AI estimate judges
            how the evidence summary relates to the claim. Citation metadata and
            links were verified for this prototype, but no retraction check or
            word-for-word passage verification was performed. Verification
            priority remains separate from evidence strength.
          </div>
        )}
      </div>
      <div className="cards">
        {renderPriorityCard(3, "high")}
        {renderPriorityCard(1, "medium")}
        <div className="supported-group">
          <button
            aria-expanded={showLowerPriority}
            className="supported-toggle"
            onClick={() => setShowLowerPriority((value) => !value)}
            type="button"
          >
            <span>
              <Icon name="low" size={18} />
              {showLowerPriority
                ? "Hide lower-priority claims"
                : "Show 3 lower-priority claims"}
            </span>
            <span className={`chevron ${showLowerPriority ? "up" : ""}`}>
              <Icon name="chevron" size={18} />
            </span>
          </button>
          {showLowerPriority && (
            <div className="compact-list">
              {lowerClaims.map((id) => {
                const claim = exerciseSources[id];
                return (
                  <div
                    className={`compact-card ${activeClaim === id ? "active" : ""}`}
                    key={id}
                    onClick={() => onCardSelect(id)}
                    ref={(node) => { cardRefs.current[id] = node; }}
                  >
                    <span className="compact-number">
                      <Icon name="low" size={15} />
                      {id}
                    </span>
                    <span>
                      <strong>{claim.claimTitle}</strong>
                      <small>{claim.authors} · {claim.year} · {claim.venue}</small>
                      <span className="compact-status">{claim.status}</span>
                      <span className="compact-summary">{claim.summary}</span>
                      <span className="compact-limit">
                        <strong>Limitation:</strong> {claim.limitations}
                      </span>
                      <span className="compact-provenance">
                        <ProvenanceBadge type="database" />
                        <span>{sourceVerificationNote(claim)}</span>
                      </span>
                      <span className="compact-provenance">
                        <ProvenanceBadge type="ai" />
                        <span>Summary is relevant · see limitations</span>
                      </span>
                    </span>
                    <span className="compact-actions">
                    <button
                      className="compact-view"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSourceId(id);
                      }}
                      type="button"
                    >
                      View
                    </button>
                    <a
                      aria-label={`View original source for ${claim.claimTitle}`}
                      className="compact-view original"
                      href={claim.url}
                      onClick={(event) => event.stopPropagation()}
                      rel="noreferrer"
                      target="_blank"
                    >
                      View original source ↗
                    </a>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <footer className="panel-footer">
        <p>Labels help you decide where to look. Check the evidence before using a claim.</p>
        <p>Priority reflects where to check first; it is not the same as evidence strength.</p>
      </footer>
    </>
  );
}

function ExtensionBrand() {
  return (
    <div className="extension-brand">
      <div className="panel-shield">
        <img alt="" height="21" src="/assets/cc754.svg" width="21" />
      </div>
      <span>AAU Trust Checker</span>
    </div>
  );
}

function SelectionCard({
  checked,
  label,
  description,
  onClick,
}: {
  checked: boolean;
  label: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-pressed={checked}
      className={`selection-card ${checked ? "selected" : ""}`}
      onClick={onClick}
      type="button"
    >
      <span className="radio-control">{checked && <span />}</span>
      <span>
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
    </button>
  );
}

function HomePanel({
  example,
  concept,
  onExampleChange,
  onConceptChange,
  onContinue,
}: {
  example: Example;
  concept: Concept;
  onExampleChange: (value: Example) => void;
  onConceptChange: (value: Concept) => void;
  onContinue: () => void;
}) {
  return (
    <div className="home-panel">
      <ExtensionBrand />
      <div className="home-intro">
        <h1>Verify AI-Generated Information</h1>
        <p>Choose a sample AI response to explore its reliability and supporting evidence.</p>
      </div>
      <fieldset>
        <legend>Select a Sample</legend>
        <SelectionCard
          checked={example === 1}
          description="Regular exercise is beneficial for health."
          label="Example 1"
          onClick={() => onExampleChange(1)}
        />
        <SelectionCard
          checked={example === 2}
          description="Sleep is wealth."
          label="Example 2"
          onClick={() => onExampleChange(2)}
        />
      </fieldset>
      <fieldset>
        <legend>Choose a Verification Interface</legend>
        <SelectionCard
          checked={concept === "A"}
          description="Explore claims and supporting sources."
          label="Concept A — Evidence Map"
          onClick={() => onConceptChange("A")}
        />
        <SelectionCard
          checked={concept === "B"}
          description="Identify which claims need checking first."
          label="Concept B — Verification Priority"
          onClick={() => onConceptChange("B")}
        />
      </fieldset>
      <div className="home-actions">
        <button className="continue-button" onClick={onContinue} type="button">
          Continue
        </button>
        <p>ⓘ&nbsp;&nbsp;This prototype uses predefined examples and does not perform live fact-checking.</p>
      </div>
    </div>
  );
}

function EvidenceMapPanel({
  example,
  onBack,
}: {
  example: Example;
  onBack: () => void;
}) {
  const [activeSource, setActiveSource] = useState<number | null>(null);
  const claims = evidenceSources[example];

  if (activeSource !== null) {
    const item = claims[activeSource];
    return (
      <div className="evidence-panel source-preview-detail">
        <ExtensionBrand />
        <button className="evidence-back" onClick={() => setActiveSource(null)} type="button">
          ‹ Back to Evidence Map
        </button>
        <span className="evidence-badge">Source verified ✓</span>
        <h1>{item.title}</h1>
        <p className="source-supports">
          {item.authors} · {item.venue} · {item.year}
        </p>
        <p className="source-supports">Related claim: <strong>{item.claimTitle}</strong></p>
        <h2>Evidence summary</h2>
        <blockquote>{item.summary}</blockquote>
        <p className="source-disclaimer">
          <strong>Evidence status:</strong> {item.status}
          <br /><br />
          <strong>Important limitation:</strong> {item.limitations}
        </p>
        <a
          className="continue-button original-source-link"
          href={item.url}
          rel="noreferrer"
          target="_blank"
        >
          View original source <Icon name="external" size={16} />
        </a>
      </div>
    );
  }

  return (
    <div className="evidence-panel">
      <ExtensionBrand />
      <div className="evidence-intro">
        <button className="evidence-back" onClick={onBack} type="button">‹ Back to options</button>
        <h1>Evidence Map</h1>
        <p>We found 5 claims in this response. Open any source to read the evidence yourself.</p>
        <div className="evidence-summary">
          <span>5 verified sources</span>
          <span>Limitations noted</span>
        </div>
      </div>
      <h2 className="claims-heading">Key claims and sources&nbsp; ⓘ</h2>
      <div className="evidence-list">
        {claims.map((item, index) => (
          <article className="evidence-card" key={item.claimTitle}>
            <div className="evidence-claim-row">
              <span className="claim-number">{index + 1}</span>
              <div>
                <strong>{item.claimTitle}</strong>
                <p>{item.claimText}</p>
              </div>
              <span className="evidence-badge">Source verified ✓</span>
            </div>
            <button className="source-preview" onClick={() => setActiveSource(index)} type="button">
              <span className="document-icon">▤</span>
              <span>
                <strong>Source {index + 1}: <u>{item.title}</u></strong>
                <small>{item.authors} · {item.year}</small>
                <small>{item.summary}</small>
              </span>
              <b>›</b>
            </button>
            <div className="evidence-card-footer">
              <span><strong>Status:</strong> {item.status}</span>
              <span><strong>Limitation:</strong> {item.limitations}</span>
              <a
                className="original-source-link inline"
                href={item.url}
                rel="noreferrer"
                target="_blank"
              >
                View original source <Icon name="external" size={13} />
              </a>
            </div>
          </article>
        ))}
      </div>
      <p className="evidence-footer">
        ⓘ&nbsp;&nbsp; Badges show how directly each source supports the claim. Always check the source before relying on it.
      </p>
    </div>
  );
}

function TrustPanel({
  example,
  concept,
  view,
  onClose,
  onBackHome,
  onContinue,
  onExampleChange,
  onConceptChange,
  ready,
  activeClaim,
  onCardSelect,
  cardRefs,
  expanded,
  setExpanded,
}: {
  example: Example;
  concept: Concept;
  view: PanelView;
  onClose: () => void;
  onBackHome: () => void;
  onContinue: () => void;
  onExampleChange: (value: Example) => void;
  onConceptChange: (value: Concept) => void;
  ready: boolean;
  activeClaim: ClaimId | null;
  onCardSelect: (id: ClaimId) => void;
  cardRefs: React.MutableRefObject<Partial<Record<ClaimId, HTMLDivElement | null>>>;
  expanded: Record<1 | 2, boolean>;
  setExpanded: React.Dispatch<React.SetStateAction<Record<1 | 2, boolean>>>;
}) {
  const [sourceId, setSourceId] = useState<ClaimId | null>(null);
  return (
    <aside className="trust-panel">
      <div className="side-panel-chrome">
        <span>AAU Trust Checker</span>
        <button aria-label="Close panel" className="icon-button" onClick={onClose} type="button">
          <Icon name="close" size={19} />
        </button>
      </div>
      {view === "home" ? (
        <HomePanel
          concept={concept}
          example={example}
          onConceptChange={onConceptChange}
          onContinue={onContinue}
          onExampleChange={onExampleChange}
        />
      ) : concept === "A" ? (
        <EvidenceMapPanel example={example} onBack={onBackHome} />
      ) : (
        <>
          <div className="panel-header">
            <div className="panel-title">
              <div className="panel-shield">
                <img alt="" height="21" src="/assets/cc754.svg" width="21" />
              </div>
              <div>
                <strong>AAU Trust Checker</strong>
                <span>Verification priority</span>
              </div>
            </div>
            <button
              className="back-home-button"
              onClick={() => {
                setSourceId(null);
                onBackHome();
              }}
              type="button"
            >
              Back to options
            </button>
          </div>
          <div className="panel-scroll">
          {!ready ? (
          <LoadingPanel />
        ) : example === 1 ? (
          <ExerciseResultsPanel
            activeClaim={activeClaim}
            cardRefs={cardRefs}
            onCardSelect={onCardSelect}
          />
        ) : sourceId ? (
          <SourceDetail id={sourceId} onBack={() => setSourceId(null)} />
        ) : (
          <ResultsPanel
            activeClaim={activeClaim}
            cardRefs={cardRefs}
            expanded={expanded}
            onCardSelect={onCardSelect}
            onViewSource={setSourceId}
            setExpanded={setExpanded}
          />
        )}
          </div>
        </>
      )}
    </aside>
  );
}

export default function App() {
  const [panelOpen, setPanelOpen] = useState(false);
  const [neverOpened, setNeverOpened] = useState(true);
  const [hintOpen, setHintOpen] = useState(true);
  const [example, setExample] = useState<Example>(1);
  const [concept, setConcept] = useState<Concept>("A");
  const [view, setView] = useState<PanelView>("home");
  const [ready, setReady] = useState(false);
  const [activeClaim, setActiveClaim] = useState<ClaimId | null>(null);
  const [expanded, setExpanded] = useState<Record<1 | 2, boolean>>({
    1: true,
    2: false,
  });
  const cardRefs = useRef<Partial<Record<ClaimId, HTMLDivElement | null>>>({});

  useEffect(() => {
    if (!(panelOpen && view === "interface" && concept === "B")) {
      return;
    }
    setReady(false);
    const timer = window.setTimeout(() => setReady(true), 1500);
    return () => window.clearTimeout(timer);
  }, [panelOpen, view, example, concept]);

  const selectFromChat = (id: ClaimId) => {
    setActiveClaim(id);
    if (id === 1 || id === 2) {
      setExpanded((value) => ({ ...value, [id]: true }));
    }
    window.setTimeout(() => {
      cardRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
  };

  return (
    <div className="app-frame">
      <BrowserChrome
        example={example}
        panelOpen={panelOpen}
        hintOpen={hintOpen && !panelOpen}
        neverOpened={neverOpened}
        onDismissHint={() => setHintOpen(false)}
        onOpenPanel={() => {
          setPanelOpen(true);
          setNeverOpened(false);
          setHintOpen(false);
        }}
      />
      <div className="browser-content">
        <ChatArea
          activeClaim={activeClaim}
          example={example}
          onClaimSelect={selectFromChat}
          ready={ready}
          verificationActive={panelOpen && view === "interface" && concept === "B"}
        />
        {panelOpen && <TrustPanel
          activeClaim={activeClaim}
          cardRefs={cardRefs}
          concept={concept}
          example={example}
          expanded={expanded}
          onBackHome={() => setView("home")}
          onCardSelect={setActiveClaim}
          onClose={() => setPanelOpen(false)}
          onConceptChange={setConcept}
          onContinue={() => setView("interface")}
          onExampleChange={(value) => {
            setExample(value);
            setActiveClaim(null);
          }}
          ready={ready}
          setExpanded={setExpanded}
          view={view}
        />}
      </div>
    </div>
  );
}
