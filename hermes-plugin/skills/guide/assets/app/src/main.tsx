import { StrictMode, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";

import "./styles.css";

// A starting point: one screen that lists the app's records, adds one and removes one. Replace the
// words with the people's language and the screens with the app's own.

type Customer = { name: string; owes?: number };

const customers = novogent.records<Customer>("customers");

function App() {
  const [rows, setRows] = useState<NovogentRecord<Customer>[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const page = await customers.list({ limit: 200 });
      setRows(page.records);
    } catch (failure) {
      setError((failure as NovogentError).message);
    }
  };

  useEffect(() => {
    void novogent.ready.then(load);
  }, []);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      await customers.put({ name: name.trim(), owes: 0 });
      setName("");
      await load();
    } catch (failure) {
      setError((failure as NovogentError).message);
    }
  };

  const remove = async (id: string) => {
    await customers.remove(id);
    await load();
  };

  return (
    <main className="stack">
      <form className="card row" onSubmit={add}>
        <input
          className="grow"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="New customer"
          aria-label="New customer"
        />
        <button type="submit">Add</button>
      </form>
      {error ? <p role="alert">{error}</p> : null}
      <section className="card">
        {rows === null ? (
          <p className="muted">Loading</p>
        ) : rows.length === 0 ? (
          <p className="muted">No customers yet.</p>
        ) : (
          rows.map((row) => (
            <div key={row.id} className="row">
              <span className="grow">{row.data.name}</span>
              <span className="figure muted">
                {novogent.format.money(row.data.owes ?? 0, "USD")}
              </span>
              <button type="button" className="quiet" onClick={() => void remove(row.id)}>
                Remove
              </button>
            </div>
          ))
        )}
      </section>
    </main>
  );
}

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
