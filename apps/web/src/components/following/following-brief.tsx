import { useFollowing, useMatterWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";

/** How many matters the panel shows; the page holds the rest. */
const SHOWN = 5;

/** What the Bot follows, beside its chat: each matter with its latest state, opened on its page. */
export function FollowingBrief({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const { query, open } = useFollowing(botId);
  const words = useMatterWords(name);
  if (query.isPending) return null;
  return (
    <section aria-labelledby="work-following">
      <h3 id="work-following" className="px-1 pb-1.5 text-footnote font-semibold text-ink-2">
        {t("following.title")}
      </h3>
      {query.isError && open.length === 0 ? (
        <p role="status" className="px-1 text-footnote text-ink-2">
          {t("following.loadFailed", { name })}
        </p>
      ) : open.length === 0 ? (
        <p className="px-1 text-footnote text-ink-3">{t("following.empty", { name })}</p>
      ) : (
        <ul className="flex flex-col gap-px">
          {open.slice(0, SHOWN).map((matter) => (
            <li key={matter.key}>
              <Link
                to="/bots/$botId/following"
                params={{ botId }}
                search={{ matter: matter.key }}
                data-following-brief={matter.key}
                className="block min-h-11 w-full rounded-lg px-2.5 py-2 text-start transition-colors duration-100 hover:bg-fill-1"
              >
                <span className="block truncate text-subhead font-medium">
                  {words.title(matter)}
                </span>
                <span className="line-clamp-2 text-footnote break-words text-ink-2">
                  {[...words.notes(matter), words.state(matter)].join(" · ")}
                </span>
              </Link>
            </li>
          ))}
          <li>
            <Link
              to="/bots/$botId/following"
              params={{ botId }}
              className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-subhead text-ink-2 transition-colors duration-100 hover:bg-fill-1 hover:text-ink pointer-coarse:min-h-11"
            >
              <span className="min-w-0 flex-1 truncate">{t("following.all")}</span>
              <ChevronRight aria-hidden className="size-4 flex-none" strokeWidth={1.85} />
            </Link>
          </li>
        </ul>
      )}
    </section>
  );
}
