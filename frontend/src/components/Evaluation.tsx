import { Scope } from "./Scope";
export type Scores = { mae: number; rmse: number; r2: number };
export function Evaluation({
  scores,
  baseline,
  selected,
  window,
  onSelect,
}: {
  scores: Record<string, Scores>;
  baseline: string;
  selected: string;
  window: string;
  onSelect?: (name: string) => void;
}) {
  const reference = scores[baseline];
  const delta = scores[selected].mae - reference.mae;
  const scale = Math.max(
    ...Object.values(scores).map((s) => Math.abs(s.mae - reference.mae)),
  );
  const difference = (v: number, digits = 2) => {
    const rounded = Number(v.toFixed(digits));
    return (rounded > 0 ? "+" : "") + rounded.toFixed(digits);
  };
  return (
    <>
      <Scope source="UCI Research" window={window} />
      <div
        className="comparison"
        aria-live="polite"
        data-leader={delta < 0 ? "model" : delta > 0 ? "baseline" : "tie"}
      >
        <strong>
          {selected === baseline
            ? "Persistence baseline"
            : delta === 0
              ? "Equal mean absolute error"
              : (delta > 0 ? "Persistence" : selected) + " has lower MAE"}
        </strong>
        <span>
          {selected !== baseline && <code>Δ MAE {difference(delta)} Wh</code>}{" "}
          {selected === baseline
            ? "Repeats the previous reading."
            : selected + " minus persistence"}
        </span>
      </div>
      <div className="scroll">
        <table
          className="metrics scores"
          aria-label={window + " model comparison"}
        >
          <thead>
            <tr>
              <th>Method</th>
              <th>MAE (Wh)</th>
              <th>Δ MAE (Wh)</th>
              <th>RMSE (Wh)</th>
              <th>R²</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(scores).map(([name, s]) => {
              const diff = s.mae - reference.mae;
              return (
                <tr key={name} className={selected === name ? "selected" : ""}>
                  <td>
                    {onSelect ? (
                      <button
                        className="link"
                        onClick={() => onSelect(name)}
                        aria-pressed={selected === name}
                      >
                        {name}
                      </button>
                    ) : (
                      name
                    )}
                    {name === baseline && <p>Persistence baseline</p>}
                  </td>
                  <td>{s.mae.toFixed(2)}</td>
                  <td>
                    <div className="delta-cell">
                      <span className="delta-plot" aria-hidden="true">
                        <i
                          className={diff < 0 ? "lower" : "higher"}
                          style={{
                            width:
                              (scale ? (Math.abs(diff) / scale) * 50 : 0) + "%",
                          }}
                        />
                      </span>
                      {name === baseline ? "—" : difference(diff)}
                    </div>
                  </td>
                  <td>
                    {s.rmse.toFixed(2)}
                    {name !== baseline && (
                      <span>Δ {difference(s.rmse - reference.rmse)}</span>
                    )}
                  </td>
                  <td>
                    {s.r2.toFixed(3)}
                    {name !== baseline && (
                      <span>Δ {difference(s.r2 - reference.r2, 3)}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>
        Δ compares each method with persistence. Lower MAE and RMSE are better.
        Higher R² is better.
      </p>
    </>
  );
}
