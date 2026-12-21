import { Plus, Trash2, Users } from "lucide-react";
import { StrictMode, useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";

import { Button, IconButton } from "./novogent/ui/button";
import { Input } from "./novogent/ui/field";
import { UiWordsContext, type UiWords } from "./novogent/ui/hooks/use-ui-words";
import { Skeleton, SkeletonGroup } from "./novogent/ui/skeleton";

import "./styles.css";

// A starting point in Novogent's own look: one screen that lists the app's records, adds one and
// removes one, with Novogent's controls (src/novogent/ui) on its grey ground and white cards.
// Replace the words with the people's language and the screen with the app's own.

type Customer = { name: string; owes?: number };

const customers = novogent.records<Customer>("customers");

// What Novogent's search field and select say themselves, in the people's language.
const WORDS: UiWords = {
  search: "Search",
  noMatch: (query) => `Nothing matches "${query}".`,
};

/** A list card's row, as Novogent's lists draw it: 52 px under a finger, 44 px for a mouse. */
const ROW =
  "flex min-h-13 items-center gap-3 px-4 py-2.5 not-first:separator-t compact:min-h-11 compact:py-2";

function App() {
  const [rows, setRows] = useState<NovogentRecord<Customer>[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);

  const load = async () => {
    try {
      const page = await customers.list({ limit: 200 });
      setRows(page.records);
      setFailure(null);
    } catch (error) {
      setFailure((error as NovogentError).message);
    }
  };

  useEffect(() => {
    void novogent.ready.then(load);
  }, []);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setAdding(true);
    try {
      await customers.put({ name: name.trim(), owes: 0 });
      setName("");
      await load();
    } catch (error) {
      setFailure((error as NovogentError).message);
    } finally {
      setAdding(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await customers.remove(id);
      await load();
    } catch (error) {
      setFailure((error as NovogentError).message);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-3 p-4 compact:gap-4 compact:p-6">
      <form onSubmit={add} className="card flex items-center gap-2 p-3">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="New customer"
          aria-label="New customer"
          className="flex-1"
        />
        <Button type="submit" variant="primary" icon={<Plus aria-hidden />} busy={adding}>
          Add
        </Button>
      </form>

      {failure && rows !== null ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-subhead text-ink">
          {failure}
        </p>
      ) : null}

      {rows === null && failure ? (
        <div role="alert" className="card flex flex-col items-center gap-3 px-5 py-10 text-center">
          <p className="max-w-80 text-subhead text-pretty text-ink-2">{failure}</p>
          <Button onClick={() => void load()}>Try again</Button>
        </div>
      ) : rows === null ? (
        <SkeletonGroup label="Loading customers" className="card overflow-hidden">
          {[0, 1, 2].map((index) => (
            <div key={index} className={ROW}>
              <Skeleton className={["h-3 w-2/5", "h-3 w-1/3", "h-3 w-1/2"][index]} />
            </div>
          ))}
        </SkeletonGroup>
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-5 py-10 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-fill-1 text-ink-2 [&_svg]:size-5">
            <Users aria-hidden />
          </span>
          <p className="text-body font-semibold text-balance">No customers yet</p>
          <p className="max-w-80 text-subhead text-pretty text-ink-2">Add the first one above.</p>
        </div>
      ) : (
        <ul className="card overflow-hidden">
          {rows.map((row) => (
            <li key={row.id} className={ROW}>
              <span className="min-w-0 flex-1 truncate text-body">{row.data.name}</span>
              <span className="text-subhead text-ink-2 tabular-nums">
                {novogent.format.money(row.data.owes ?? 0, "USD")}
              </span>
              <IconButton
                variant="quiet"
                size="sm"
                label={`Remove ${row.data.name}`}
                onClick={() => void remove(row.id)}
              >
                <Trash2 aria-hidden />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

const root = document.getElementById("root");
if (root)
  createRoot(root).render(
    <StrictMode>
      <UiWordsContext.Provider value={WORDS}>
        <App />
      </UiWordsContext.Provider>
    </StrictMode>,
  );
