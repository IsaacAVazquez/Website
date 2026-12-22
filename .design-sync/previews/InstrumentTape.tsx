import * as React from "react";
import { InstrumentTape } from "isaac-vazquez-portfolio";

const shell: React.CSSProperties = {
  border: "1px solid var(--c97-rule)",
  background: "var(--c97-panel)",
  overflow: "hidden",
  padding: "0 var(--c97-sp-2)",
  maxWidth: 900,
};

const subTag: React.CSSProperties = {
  fontSize: "var(--c97-fs-label)",
  textTransform: "uppercase",
  letterSpacing: "0.06em",
  color: "var(--c97-ink-2)",
};

function outcome(ok: boolean) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        color: ok ? "var(--c97-positive)" : "var(--c97-negative)",
        fontWeight: 600,
        textTransform: "uppercase",
        fontSize: "var(--c97-fs-label)",
        letterSpacing: "0.08em",
      }}
    >
      <span
        aria-hidden="true"
        style={{ width: 6, height: 6, borderRadius: 9999, background: "currentColor" }}
      />
      {ok ? "OK" : "Fail"}
    </span>
  );
}

export const QuoteTape = () => (
  <div style={shell}>
    <InstrumentTape
      ariaLabel="Holdings quote tape"
      label="Snapshot · May 15"
      items={[
        {
          key: "VTI",
          content: (
            <>
              <span style={{ fontWeight: 600 }}>VTI</span>
              <span>$262.41</span>
              <span style={{ color: "var(--c97-positive)" }}>+0.8%</span>
            </>
          ),
        },
        {
          key: "VXUS",
          content: (
            <>
              <span style={{ fontWeight: 600 }}>VXUS</span>
              <span>$64.87</span>
              <span style={{ color: "var(--c97-negative)" }}>-0.4%</span>
            </>
          ),
        },
        {
          key: "BND",
          content: (
            <>
              <span style={{ fontWeight: 600 }}>BND</span>
              <span>$73.12</span>
              <span style={{ color: "var(--c97-positive)" }}>+0.1%</span>
            </>
          ),
        },
        {
          key: "QQQ",
          content: (
            <>
              <span style={{ fontWeight: 600 }}>QQQ</span>
              <span>$448.95</span>
              <span style={{ color: "var(--c97-positive)" }}>+1.2%</span>
            </>
          ),
        },
      ]}
    />
  </div>
);

export const LaunchTape = () => (
  <div style={shell}>
    <InstrumentTape
      ariaLabel="Recent launch outcomes and upcoming launch windows"
      label={
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span
            aria-hidden="true"
            style={{ width: 6, height: 6, borderRadius: 9999, background: "var(--c97-accent)" }}
          />
          Latest · Flight 412
        </span>
      }
      items={[
        {
          key: "starlink-12-8",
          content: (
            <>
              <span style={{ fontWeight: 500 }}>Starlink 12-8</span>
              <span style={subTag}>F9</span>
              {outcome(true)}
            </>
          ),
        },
        {
          key: "crs-33",
          content: (
            <>
              <span style={{ fontWeight: 500 }}>CRS-33</span>
              <span style={subTag}>F9</span>
              {outcome(true)}
            </>
          ),
        },
        {
          key: "ift-11",
          content: (
            <>
              <span style={{ fontWeight: 500 }}>Flight 11</span>
              <span style={subTag}>SS</span>
              {outcome(false)}
            </>
          ),
        },
        {
          key: "ussf-87",
          content: (
            <>
              <span style={{ color: "var(--c97-ink-2)" }}>USSF-87</span>
              <span style={subTag}>FH</span>
              <span style={{ fontSize: "var(--c97-fs-label)", color: "var(--c97-ink-2)" }}>
                May 22, 02:05 PM
              </span>
            </>
          ),
        },
      ]}
    />
  </div>
);

export const EmptyFallback = () => (
  <div style={shell}>
    <InstrumentTape
      ariaLabel="Launch tape"
      items={[]}
      emptyFallback={
        <p
          style={{
            margin: 0,
            padding: "var(--c97-sp-2) 0",
            fontSize: "var(--c97-fs-small)",
            color: "var(--c97-ink-2)",
          }}
        >
          No recent outcomes or upcoming windows are available from the current snapshot.
        </p>
      }
    />
  </div>
);
