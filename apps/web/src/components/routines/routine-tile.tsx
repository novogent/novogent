import { routineHue, routineMark, type RoutineMark } from "@novogent/core";
import { routineSubjectWords } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import {
  AlarmClock,
  Bell,
  BookOpen,
  CalendarDays,
  ChartColumn,
  CloudSun,
  CookingPot,
  FlaskConical,
  HeartPulse,
  ListChecks,
  Mail,
  Megaphone,
  Moon,
  Newspaper,
  Package,
  ShieldCheck,
  Sun,
  Sunrise,
  Sunset,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<RoutineMark, LucideIcon> = {
  news: Newspaper,
  money: Wallet,
  figures: ChartColumn,
  weather: CloudSun,
  mail: Mail,
  meetings: CalendarDays,
  tests: FlaskConical,
  stock: Package,
  safety: ShieldCheck,
  food: CookingPot,
  health: HeartPulse,
  learning: BookOpen,
  marketing: Megaphone,
  customers: UsersRound,
  reminder: Bell,
  review: ListChecks,
  morning: Sunrise,
  day: Sun,
  evening: Sunset,
  night: Moon,
  clock: AlarmClock,
};

/**
 * A routine's tile, like an app's icon: what the routine is about in white on the routine's own
 * colour, the same in both themes, and on red when the run failed. Decorative: the words beside it
 * say the name and how the run ended.
 */
export function RoutineTile({
  name,
  at,
  failed = false,
}: {
  name: string;
  /** When the run landed: a name that says no subject takes that part of the day. */
  at: number | null;
  failed?: boolean;
}) {
  const mark = routineMark(name, at, routineSubjectWords);
  const Icon = ICONS[mark];
  return (
    <span
      aria-hidden
      data-routine-tile={failed ? "failed" : mark}
      style={failed ? undefined : { backgroundColor: `var(--ng-data-${routineHue(name)})` }}
      className={cn(
        "scheme-light grid size-10 flex-none place-items-center rounded-lg",
        failed ? "bg-danger text-danger-ink" : "text-accent-ink",
      )}
    >
      <Icon className="size-5.5" strokeWidth={2} />
    </span>
  );
}
