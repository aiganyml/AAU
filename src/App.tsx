import { useEffect, useRef, useState } from "react";
import {
  answerQuestion,
  verifyCitations,
  type CitationCheck,
  type LiveAnswer,
} from "./liveCheck";

type Priority = "high" | "medium" | "low" | "demo";
type ClaimId = 1 | 2 | 3 | 4 | 5;
/** 1 and 2 are the scripted examples; 3 is the participant's own live conversation. */
type Example = 1 | 2 | 3;
type PresetExample = 1 | 2;
type LiveStatus = "idle" | "loading" | "done" | "error";
type Turn = {
  id: number;
  question: string;
  status: "loading" | "done" | "error";
  answer: LiveAnswer | null;
};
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
  showOnboarding,
  onOpenPanel,
  onDismissOnboarding,
}: {
  example: Example;
  panelOpen: boolean;
  showOnboarding: boolean;
  onOpenPanel: () => void;
  onDismissOnboarding: () => void;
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
              : example === 2
                ? "Sleep and academic performance"
                : "New chat"}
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
              : example === 2
                ? "chatgpt.com/c/academic-sleep"
                : "chatgpt.com/c/new-chat"}
          </span>
        </div>
        <div className="extension-anchor">
          <button
            aria-label={panelOpen ? "AAU Trust Checker is open" : "Open AAU Trust Checker"}
            className={`extension-button ${panelOpen ? "open" : ""} ${showOnboarding ? "attention" : ""}`}
            onClick={onOpenPanel}
            title="AAU Trust Checker: verify this AI answer"
            type="button"
          >
            <img alt="" height="21" src="/assets/cc754.svg" width="21" />
            {panelOpen && <span className="extension-dot" />}
          </button>
          {showOnboarding && (
            <div className="onboarding-callout" role="dialog" aria-label="How to start">
              <strong>Can you trust this AI answer?</strong>
              <p>
                Click the <b>AAU Trust Checker</b> icon above to check the claims
                in this response and see the evidence behind them.
              </p>
              <div className="onboarding-actions">
                <button className="onboarding-primary" onClick={onOpenPanel} type="button">
                  Check this answer
                </button>
                <button className="onboarding-dismiss" onClick={onDismissOnboarding} type="button">
                  Not now
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="browser-avatar">AU</div>
        <span className="browser-menu">⋮</span>
      </div>
    </div>
  );
}

function ChatSidebar({
  example,
  customTitle,
  onSelectExample,
}: {
  example: Example;
  customTitle: string | null;
  onSelectExample: (value: Example) => void;
}) {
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
      {customTitle && (
        <button
          className={`history-item ${example === 3 ? "selected" : ""}`}
          onClick={() => onSelectExample(3)}
          type="button"
        >
          {customTitle}
        </button>
      )}
      <button
        className={`history-item ${example === 1 ? "selected" : ""}`}
        onClick={() => onSelectExample(1)}
        type="button"
      >
        Benefits of regular exercise
      </button>
      <button
        className={`history-item ${example === 2 ? "selected" : ""}`}
        onClick={() => onSelectExample(2)}
        type="button"
      >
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

function Composer({
  onSubmit,
  busy,
}: {
  onSubmit: (text: string) => void;
  busy: boolean;
}) {
  const [draft, setDraft] = useState("");
  const submit = () => {
    const text = draft.trim();
    if (!text || busy) return;
    onSubmit(text);
    setDraft("");
  };
  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <textarea
        aria-label="Ask a question"
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
        placeholder="Ask anything"
        rows={1}
        value={draft}
      />
      <div className="composer-controls">
        <b>＋</b>
        <small>☷&nbsp; Research mode · answers cite published papers</small>
        <button aria-label="Send" disabled={!draft.trim() || busy} type="submit">
          <Icon name="send" size={14} />
        </button>
      </div>
    </form>
  );
}

function LiveAnswerView({
  answer,
  highlight,
  priorityOf,
  activeClaim,
  onClaimSelect,
}: {
  answer: LiveAnswer;
  highlight: boolean;
  priorityOf: (id: ClaimId) => Priority;
  activeClaim: ClaimId | null;
  onClaimSelect: (id: ClaimId) => void;
}) {
  return (
    <>
      {highlight && activeClaim === null && answer.points.length > 0 && (
        <div className="claim-hint" role="note">
          <Icon name="spark" size={14} />
          <span>
            Colored text marks a statement backed by a cited paper. <b>Click it</b> to
            see how reliable that paper is.
          </span>
        </div>
      )}
      <p>{answer.intro}</p>
      {answer.points.length > 0 && (
        <ul className="live-points">
          {answer.points.map((point) => (
            <li key={point.ref}>
              <strong>{point.label}:</strong>{" "}
              {highlight ? (
                <Claim
                  active={activeClaim === point.ref}
                  id={point.ref}
                  onSelect={onClaimSelect}
                  priority={priorityOf(point.ref)}
                  ready
                >
                  {point.text}
                </Claim>
              ) : (
                <>
                  {point.text}
                  <sup className="cite-ref">{point.ref}</sup>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {answer.closing && <p>{answer.closing}</p>}
      {answer.references.length > 0 && (
        <div className="reference-list">
          <div className="reference-heading">References</div>
          <ol>
            {answer.references.map((ref) => (
              <li key={ref.n}>
                <span className="ref-num">[{ref.n}]</span>
                <span>
                  {ref.authors} ({ref.year}).{" "}
                  <a href={ref.url} rel="noreferrer" target="_blank">{ref.title}</a>.{" "}
                  <em>{ref.venue}</em>.{ref.doi ? ` doi:${ref.doi}` : ""}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}

function LiveConversation({
  turns,
  checks,
  verificationActive,
  activeClaim,
  onClaimSelect,
}: {
  turns: Turn[];
  checks: CitationCheck[] | null;
  verificationActive: boolean;
  activeClaim: ClaimId | null;
  onClaimSelect: (id: ClaimId) => void;
}) {
  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);
  const latestId = turns[turns.length - 1]?.id;
  const priorityOf = (id: ClaimId): Priority =>
    checks?.find((check) => check.id === id)?.priority ?? "low";

  return (
    <>
      {turns.map((turn, index) => (
        <div className="live-turn" key={turn.id}>
          <div className={`user-message ${index > 0 ? "follow-up" : ""}`}>{turn.question}</div>
          <div className="assistant-message">
            <div className="answer">
              {turn.status === "loading" ? (
                <div className="typing-indicator" aria-live="polite">
                  <span /><span /><span />
                  <em>Searching published research…</em>
                </div>
              ) : turn.status === "error" || !turn.answer ? (
                <p>
                  Sorry, I couldn't reach the research databases. Check your
                  internet connection and try again.
                </p>
              ) : (
                <LiveAnswerView
                  activeClaim={activeClaim}
                  answer={turn.answer}
                  highlight={verificationActive && checks !== null && turn.id === latestId}
                  onClaimSelect={onClaimSelect}
                  priorityOf={priorityOf}
                />
              )}
              {turn.status !== "loading" && (
                <div className="answer-actions">
                  <button aria-label="Copy answer" type="button">□</button>
                  <button aria-label="Good answer" type="button">↑</button>
                  <button aria-label="Poor answer" type="button">↓</button>
                  <button aria-label="Read aloud" type="button">⌕</button>
                  <button aria-label="Regenerate" type="button">↻</button>
                </div>
              )}
            </div>
          </div>
        </div>
      ))}
      <div ref={endRef} />
    </>
  );
}

function ChatArea({
  example,
  verificationActive,
  ready,
  activeClaim,
  onClaimSelect,
  turns,
  checks,
  onSubmitText,
  onSelectExample,
}: {
  example: Example;
  verificationActive: boolean;
  ready: boolean;
  activeClaim: ClaimId | null;
  onClaimSelect: (id: ClaimId) => void;
  turns: Turn[];
  checks: CitationCheck[] | null;
  onSubmitText: (text: string) => void;
  onSelectExample: (value: Example) => void;
}) {
  const customTitle = turns[0]
    ? turns[0].question.length > 34
      ? `${turns[0].question.slice(0, 34)}…`
      : turns[0].question
    : null;
  const busy = turns.some((turn) => turn.status === "loading");
  return (
    <section className="chat-shell">
      <ChatSidebar customTitle={customTitle} example={example} onSelectExample={onSelectExample} />
      <main className="conversation">
        <div className="conversation-topbar">
          <span>ChatGPT</span>
          <Icon name="chevron" size={14} />
          <span className="conversation-actions">⇧&nbsp; Share&nbsp;&nbsp;&nbsp; •••</span>
        </div>
        <div className="messages">
          {example === 3 ? (
            <LiveConversation
              activeClaim={activeClaim}
              checks={checks}
              onClaimSelect={onClaimSelect}
              turns={turns}
              verificationActive={verificationActive}
            />
          ) : (
          <>
          <div className="user-message">
            {example === 1
              ? "What are the benefits of regular exercise?"
              : example === 2
                ? "How does sleep affect health and academic performance?"
                : "Can you check whether this is backed by research?"}
          </div>
          <div className="assistant-message">
            <div className="answer">
              {verificationActive && ready && activeClaim === null && (
                <div className="claim-hint" role="note">
                  <Icon name="spark" size={14} />
                  <span>
                    Colored text marks a claim. <b>Click any highlighted claim</b> to
                    jump to its evidence in the panel.
                  </span>
                </div>
              )}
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
          </>
          )}
        </div>
        <div className="composer-wrap">
          <Composer busy={busy} onSubmit={onSubmitText} />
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

type ProvenanceType = "database" | "ai" | "match";

function ProvenanceBadge({ type }: { type: ProvenanceType }) {
  return (
    <span className={`provenance-badge ${type}`}>
      <Icon name={type === "database" ? "database" : type === "match" ? "search" : "spark"} size={12} />
      {type === "database" ? "Database check" : type === "match" ? "Keyword match" : "AI estimate"}
    </span>
  );
}

function ProvenanceRows({
  rows,
}: {
  rows: Array<{ type: ProvenanceType; text: string }>;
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

const LIVE_LIMITATION =
  "These checks confirm the citation is real and in good standing. They do not prove the paper's findings are correct or apply to you.";

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2, demo: 3 };

function liveStatusLabel(priority: Priority) {
  return priority === "high" ? "Check first" : priority === "medium" ? "Consider checking" : "Lower priority";
}

function checkRows(check: CitationCheck) {
  return check.checks.map((row) => ({
    type: row.type,
    text: `${row.ok === true ? "✓" : row.ok === false ? "✗" : "?"} ${row.text}`,
  }));
}

function LiveCitationBox({ check }: { check: CitationCheck }) {
  const ref = check.reference;
  const snippet = ref.abstract.length > 300 ? `${ref.abstract.slice(0, 297)}…` : ref.abstract;
  return (
    <>
      <div className="cited-statement">
        <span>Cited in the answer for</span>
        <p>“{check.statement}”</p>
      </div>
      <div className="source-box">
        <div className="source-heading">
          <strong>{ref.title}</strong>
          <span className="incomplete-tag">{check.status}</span>
        </div>
        <span className="journal">
          {ref.authors} · {ref.venue} · {ref.year}
        </span>
        <p>{snippet}</p>
        <p className="source-limitation">
          <strong>Limitation:</strong> {LIVE_LIMITATION}
        </p>
        <a className="original-source-link inline" href={ref.url} rel="noreferrer" target="_blank">
          View original source <Icon name="external" size={13} />
        </a>
      </div>
    </>
  );
}

function LiveLoading({ status }: { status: LiveStatus }) {
  if (status === "error") {
    return (
      <div className="live-message">
        <strong>Could not check the citations.</strong>
        <p>Crossref and OpenAlex did not respond. Check your internet connection and ask again.</p>
      </div>
    );
  }
  return (
    <div className="panel-loading">
      <div className="checking-label">
        <span className="spinner" />
        Checking the cited papers in Crossref and OpenAlex…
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

function NoCitationsMessage() {
  return (
    <div className="live-message">
      <strong>No cited papers to check.</strong>
      <p>
        The latest answer does not cite any papers. Ask a research question in
        the chat, for example “Does caffeine improve exam performance?”
      </p>
    </div>
  );
}

/** Concept B (Verification Priority) for the cited papers in a live answer. */
function LiveResultsPanel({
  checks,
  activeClaim,
  onCardSelect,
  cardRefs,
}: {
  checks: CitationCheck[];
  activeClaim: ClaimId | null;
  onCardSelect: (id: ClaimId) => void;
  cardRefs: React.MutableRefObject<Partial<Record<ClaimId, HTMLDivElement | null>>>;
}) {
  const [showRanking, setShowRanking] = useState(false);
  const sorted = [...checks].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  const [expanded, setExpanded] = useState<Partial<Record<ClaimId, boolean>>>(() =>
    sorted[0] ? { [sorted[0].id]: true } : {},
  );

  useEffect(() => {
    if (activeClaim !== null) {
      setExpanded((value) => ({ ...value, [activeClaim]: true }));
    }
  }, [activeClaim]);

  if (checks.length === 0) return <NoCitationsMessage />;

  const count = (p: Priority) => checks.filter((c) => c.priority === p).length;

  return (
    <>
      <div className="summary">
        <div className="summary-row">
          <strong>{checks.length} cited {checks.length === 1 ? "paper" : "papers"}</strong>
          {count("high") > 0 && <StatusChip priority="high" small>{count("high")} check first</StatusChip>}
          {count("medium") > 0 && <StatusChip priority="medium" small>{count("medium")} consider</StatusChip>}
          {count("low") > 0 && <StatusChip priority="low" small>{count("low")} lower priority</StatusChip>}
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
            Only the papers cited in the answer are checked. Each DOI is looked
            up in Crossref to confirm the paper exists and that its title and
            year match. Retraction notices come from Retraction Watch (via
            Crossref) and OpenAlex. OpenAlex also gives the venue type and
            citation count. <b>Check first</b>: the citation could not be
            confirmed, its details differ, or it was retracted. <b>Consider
            checking</b>: not peer-reviewed, rarely cited, older than 15 years,
            or only partly about your question.
          </div>
        )}
      </div>
      <div className="cards">
        {sorted.map((check) => (
          <ClaimCard
            active={activeClaim === check.id}
            cardRef={(node) => { cardRefs.current[check.id] = node; }}
            expanded={Boolean(expanded[check.id])}
            id={check.id}
            key={check.id}
            onSelect={() => onCardSelect(check.id)}
            onToggle={() => setExpanded((value) => ({ ...value, [check.id]: !value[check.id] }))}
            onViewSource={() => window.open(check.reference.url, "_blank", "noreferrer")}
            priority={check.priority}
            statusLabel={liveStatusLabel(check.priority)}
            title={check.reference.title}
          >
            <ProvenanceRows rows={checkRows(check)} />
            {check.reasons.length > 0 && (
              <div className="reason-tags">
                {check.reasons.map((reason) => <span key={reason}>{reason}</span>)}
              </div>
            )}
            <LiveCitationBox check={check} />
          </ClaimCard>
        ))}
      </div>
      <footer className="panel-footer">
        <p>Checks run live against Crossref, Retraction Watch and OpenAlex. Labels help you decide where to look.</p>
      </footer>
    </>
  );
}

/** Concept A (Evidence Map) for the cited papers in a live answer. */
function LiveEvidenceMapPanel({
  checks,
  status,
  onBack,
}: {
  checks: CitationCheck[] | null;
  status: LiveStatus;
  onBack: () => void;
}) {
  const verified = checks?.filter((c) => c.priority !== "high").length ?? 0;
  const problems = checks?.filter((c) => c.priority === "high").length ?? 0;
  return (
    <div className="evidence-panel">
      <ExtensionBrand />
      <div className="evidence-intro">
        <button className="evidence-back" onClick={onBack} type="button">‹ Back to samples</button>
        <h1>Evidence Map</h1>
        {status === "done" && checks && checks.length > 0 && (
          <>
            <p>
              The answer cites {checks.length} {checks.length === 1 ? "paper" : "papers"}. We
              checked each one in Crossref and OpenAlex. Open any source to read it yourself.
            </p>
            <div className="evidence-summary">
              <span>{verified} citations verified</span>
              {problems > 0 && <span>{problems} with problems</span>}
            </div>
          </>
        )}
      </div>
      {status !== "done" || !checks ? (
        <LiveLoading status={status} />
      ) : checks.length === 0 ? (
        <NoCitationsMessage />
      ) : (
        <>
          <h2 className="claims-heading">Cited statements and sources</h2>
          <div className="evidence-list">
            {checks.map((check) => {
              const ref = check.reference;
              const badge =
                check.priority === "high"
                  ? { cls: "none", text: "Problem found ⚠" }
                  : check.priority === "medium"
                    ? { cls: "limited", text: "Verified · concerns" }
                    : { cls: "", text: "Citation verified ✓" };
              return (
                <article className="evidence-card" key={check.id}>
                  <div className="evidence-claim-row">
                    <span className="claim-number">{check.id}</span>
                    <div>
                      <strong>Cited statement</strong>
                      <p>{check.statement}</p>
                    </div>
                    <span className={`evidence-badge ${badge.cls}`}>{badge.text}</span>
                  </div>
                  <a className="source-preview" href={ref.url} rel="noreferrer" target="_blank">
                    <span className="document-icon">▤</span>
                    <span>
                      <strong>Source {check.id}: <u>{ref.title}</u></strong>
                      <small>{ref.authors} · {ref.venue} · {ref.year}</small>
                    </span>
                    <b>↗</b>
                  </a>
                  <div className="evidence-card-footer">
                    {check.checks.map((row) => (
                      <span className={`check-line ${row.ok === false ? "bad" : row.ok === null ? "unknown" : "good"}`} key={row.text}>
                        {row.ok === true ? "✓" : row.ok === false ? "✗" : "?"} {row.text}
                      </span>
                    ))}
                    <span><strong>Limitation:</strong> {LIVE_LIMITATION}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
      <p className="evidence-footer">
        ⓘ&nbsp;&nbsp; Badges show whether each cited paper is real, matches its citation, and has not been retracted. Always read the source before relying on it.
      </p>
    </div>
  );
}

const evidenceSources: Record<PresetExample, ScientificSource[]> = {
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
  disabled = false,
}: {
  checked: boolean;
  label: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      aria-pressed={checked}
      className={`selection-card ${checked ? "selected" : ""}`}
      disabled={disabled}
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

const CONCEPT_STORAGE_KEY = "aau-assigned-concept";

/**
 * Decides which concept this participant sees (between-subjects design).
 * 1. URL parameter wins: ?concept=A or ?concept=B (use these links in the study).
 * 2. Otherwise reuse the concept assigned earlier in this browser.
 * 3. Otherwise assign A or B at random and remember it.
 */
function resolveConcept(): Concept {
  const fromUrl = new URLSearchParams(window.location.search)
    .get("concept")
    ?.toUpperCase();
  if (fromUrl === "A" || fromUrl === "B") {
    return fromUrl;
  }
  try {
    const stored = window.localStorage.getItem(CONCEPT_STORAGE_KEY);
    if (stored === "A" || stored === "B") {
      return stored;
    }
  } catch {
    // Storage unavailable (e.g. private mode): fall through to random.
  }
  const assigned: Concept = Math.random() < 0.5 ? "A" : "B";
  try {
    window.localStorage.setItem(CONCEPT_STORAGE_KEY, assigned);
  } catch {
    // Ignore; assignment still holds for this page load.
  }
  return assigned;
}

function HomePanel({
  example,
  customPreview,
  onExampleChange,
  onContinue,
}: {
  example: Example;
  customPreview: string | null;
  onExampleChange: (value: Example) => void;
  onContinue: () => void;
}) {
  return (
    <div className="home-panel">
      <ExtensionBrand />
      <div className="home-intro">
        <h1>Verify AI-Generated Information</h1>
        <p>
          Choose a sample AI response, or ask your own question in the chat, to
          check the reliability of the papers it cites.
        </p>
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
        <SelectionCard
          checked={example === 3}
          description={
            customPreview
              ? customPreview.length > 70
                ? `${customPreview.slice(0, 70)}…`
                : customPreview
              : "Ask a question in the chat to enable this option."
          }
          disabled={!customPreview}
          label="Your conversation (live)"
          onClick={() => onExampleChange(3)}
        />
      </fieldset>
      <div className="home-actions">
        <button className="continue-button" onClick={onContinue} type="button">
          Continue
        </button>
        <p>
          ⓘ&nbsp;&nbsp;Examples 1 and 2 use predefined sources. In your own
          conversation, cited papers are checked live in Crossref and OpenAlex.
        </p>
      </div>
    </div>
  );
}

function EvidenceMapPanel({
  example,
  onBack,
}: {
  example: PresetExample;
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
        <button className="evidence-back" onClick={onBack} type="button">‹ Back to samples</button>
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
  ready,
  activeClaim,
  onCardSelect,
  cardRefs,
  expanded,
  setExpanded,
  customPreview,
  checks,
  checkStatus,
  submissionId,
}: {
  customPreview: string | null;
  checks: CitationCheck[] | null;
  checkStatus: LiveStatus;
  submissionId: number;
  example: Example;
  concept: Concept;
  view: PanelView;
  onClose: () => void;
  onBackHome: () => void;
  onContinue: () => void;
  onExampleChange: (value: Example) => void;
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
          customPreview={customPreview}
          example={example}
          onContinue={onContinue}
          onExampleChange={onExampleChange}
        />
      ) : concept === "A" ? (
        example === 3 ? (
          <LiveEvidenceMapPanel
            checks={checks}
            key={submissionId}
            onBack={onBackHome}
            status={checkStatus}
          />
        ) : (
          <EvidenceMapPanel example={example} onBack={onBackHome} />
        )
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
              Back to samples
            </button>
          </div>
          <div className="panel-scroll">
          {example === 3 ? (
            checkStatus === "done" && checks ? (
              <LiveResultsPanel
                activeClaim={activeClaim}
                cardRefs={cardRefs}
                checks={checks}
                key={submissionId}
                onCardSelect={onCardSelect}
              />
            ) : (
              <LiveLoading status={checkStatus} />
            )
          ) : !ready ? (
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
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);
  const [example, setExample] = useState<Example>(1);
  const [concept] = useState<Concept>(resolveConcept);
  const [view, setView] = useState<PanelView>("home");
  const [ready, setReady] = useState(false);
  const [activeClaim, setActiveClaim] = useState<ClaimId | null>(null);
  const [expanded, setExpanded] = useState<Record<1 | 2, boolean>>({
    1: true,
    2: false,
  });
  const cardRefs = useRef<Partial<Record<ClaimId, HTMLDivElement | null>>>({});

  // Live conversation (example 3): answers cite real papers; the extension
  // verifies the cited papers of the latest answer.
  const [turns, setTurns] = useState<Turn[]>([]);
  const [checks, setChecks] = useState<CitationCheck[] | null>(null);
  const [checkStatus, setCheckStatus] = useState<LiveStatus>("idle");
  const [submissionId, setSubmissionId] = useState(0);
  const nextTurnId = useRef(1);
  const liveAbort = useRef<AbortController | null>(null);

  useEffect(() => () => liveAbort.current?.abort(), []);

  const submitQuestion = (question: string) => {
    liveAbort.current?.abort();
    const controller = new AbortController();
    liveAbort.current = controller;
    const id = nextTurnId.current++;

    setTurns((value) => [...value, { id, question, status: "loading", answer: null }]);
    setChecks(null);
    setCheckStatus("loading");
    setSubmissionId((value) => value + 1);
    setExample(3);
    setActiveClaim(null);
    if (panelOpen) setView("interface");

    answerQuestion(question, controller.signal)
      .then((answer) => {
        if (controller.signal.aborted) return;
        setTurns((value) =>
          value.map((turn) => (turn.id === id ? { ...turn, status: "done", answer } : turn)),
        );
        // Point the participant to the extension again for the new answer.
        setOnboardingDismissed(false);
        return verifyCitations(answer, controller.signal).then((result) => {
          if (controller.signal.aborted) return;
          setChecks(result);
          setCheckStatus("done");
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setTurns((value) =>
          value.map((turn) =>
            turn.id === id && turn.status === "loading" ? { ...turn, status: "error" } : turn,
          ),
        );
        setCheckStatus("error");
      });
  };

  const selectExample = (value: Example) => {
    if (value === 3 && turns.length === 0) return;
    setExample(value);
    setActiveClaim(null);
  };

  const effectiveReady = example === 3 ? checkStatus === "done" : ready;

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
        showOnboarding={!panelOpen && !onboardingDismissed}
        onOpenPanel={() => {
          setPanelOpen(true);
          setOnboardingDismissed(true);
        }}
        onDismissOnboarding={() => setOnboardingDismissed(true)}
      />
      <div className="browser-content">
        <ChatArea
          activeClaim={activeClaim}
          checks={checks}
          example={example}
          onClaimSelect={selectFromChat}
          onSelectExample={selectExample}
          onSubmitText={submitQuestion}
          turns={turns}
          ready={effectiveReady}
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
          onContinue={() => setView("interface")}
          checkStatus={checkStatus}
          checks={checks}
          customPreview={turns[turns.length - 1]?.question ?? null}
          onExampleChange={selectExample}
          ready={effectiveReady}
          setExpanded={setExpanded}
          submissionId={submissionId}
          view={view}
        />}
      </div>
    </div>
  );
}
