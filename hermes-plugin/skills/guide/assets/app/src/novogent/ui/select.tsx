// Novogent's own, copied from packages/ui/src/components/select.tsx by `pnpm app-kit`.
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { useDialogContainer } from "./hooks/use-dialog-container";
import { useUiWords } from "./hooks/use-ui-words";
import { cn } from "./lib/utils";
import { CheckIcon, ChevronDownIcon, SearchIcon } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";

/** One choice of a `Select`; its label is what the trigger shows and what typing finds. */
export interface SelectOption<Value extends string> {
  value: Value;
  label: string;
  /** A picture before the label, 24 px wide: a Bot's face, a person's mark, an icon. */
  lead?: ReactNode;
  /** A quieter second line under the label in the list, searched with it. */
  detail?: string;
  disabled?: boolean;
}

interface SelectProps<Value extends string> {
  options: readonly SelectOption<Value>[];
  value: Value | null;
  onValueChange: (value: Value) => void;
  placeholder?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  /** Classes for the trigger, merged over its field look. */
  className?: string;
  /** A trigger without the field's look, for a control its caller draws (a pill, a name in a line). */
  bare?: boolean;
  /** The trigger's content in place of the chosen option's picture and label. */
  display?: (option: SelectOption<Value> | undefined) => ReactNode;
  /** Names the trigger for tests, as other controls do. */
  "data-action"?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

type VariantProps<Value extends string> = SelectProps<Value> & {
  onOpenChange: (open: boolean) => void;
};

/** From this many choices a list opens with a search field over it; a shorter one jumps as typed. */
const SEARCH_FROM = 8;

/**
 * A choice of one value from a list, drawn by Novogent on its elevated surface: a native `<select>`
 * opens a list the browser and the system draw, outside the theme (the `native-picker` validator).
 * A long list opens with a search field that narrows it by label and detail, ignoring case and
 * accents. A choice may carry a picture (`lead`), shown in the list and the trigger. The trigger
 * is a button a `<label htmlFor={id}>` names, and a popup opened in a sheet stays inside its
 * `<dialog>`. The empty string is a value like any other (a "Nobody" choice); `null` shows
 * `placeholder`. `data-name` and `data-value` on the trigger and `data-value` on each option let a
 * spec pick and read a choice in any language.
 */
function Select<Value extends string>(props: SelectProps<Value>) {
  const long = props.options.length >= SEARCH_FROM;
  const [open, setOpen] = useState(false);
  // The two lists are different components; swapping them while one is open (options that answer
  // late) would unmount the list under the pointer, so the swap waits until it closes.
  const [searched, setSearched] = useState(long);
  if (!open && searched !== long) setSearched(long);
  return searched ? (
    <SearchedSelect {...props} onOpenChange={setOpen} />
  ) : (
    <ShortSelect {...props} onOpenChange={setOpen} />
  );
}

const TRIGGER =
  "field-surface flex h-control-field w-full min-w-0 items-center justify-between gap-2 rounded-lg px-3 text-start text-body text-ink outline-none data-disabled:opacity-60";
const BARE_TRIGGER = "flex min-w-0 items-center text-start data-disabled:opacity-60";

const POPUP =
  "max-w-(--available-width) min-w-(--anchor-width) origin-(--transform-origin) rounded-lg bg-elevated p-1 text-ink shadow-float outline-none duration-150 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:animate-none";

const ITEM =
  "flex min-h-control-row cursor-default items-center gap-2.5 rounded-md px-2.5 py-1.5 text-subhead text-ink outline-none select-none data-disabled:text-ink-3 data-highlighted:bg-fill-2";

/** Letters as a search compares them: no case, no accents, the dotless i as an i. */
const fold = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().replaceAll("ı", "i");

function Lead({ children }: { children: ReactNode }) {
  return <span className="flex flex-none items-center [&_svg]:size-4.5">{children}</span>;
}

/** What the trigger shows: the chosen option's picture and label, or the placeholder. */
function Chosen<Value extends string>({
  option,
  placeholder,
}: {
  option: SelectOption<Value> | undefined;
  placeholder: string | undefined;
}) {
  if (!option) return <span className="min-w-0 truncate text-ink-3">{placeholder}</span>;
  return (
    <span className="flex min-w-0 items-center gap-2">
      {option.lead ? <Lead>{option.lead}</Lead> : null}
      <span className="min-w-0 truncate">{option.label}</span>
    </span>
  );
}

/** Whether any choice carries a picture, so the ones without keep their words in line. */
const anyLead = <Value extends string>(options: readonly SelectOption<Value>[]) =>
  options.some((option) => option.lead);

function OptionWords<Value extends string>({
  option,
  aligned,
}: {
  option: SelectOption<Value>;
  aligned: boolean;
}) {
  return (
    <>
      {option.lead ? (
        <Lead>{option.lead}</Lead>
      ) : aligned ? (
        // As wide as the 24 px pictures, which keep their size when the text size changes.
        <span aria-hidden className="w-[24px] flex-none" />
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{option.label}</span>
        {option.detail ? (
          <span className="truncate text-footnote text-ink-2">{option.detail}</span>
        ) : null}
      </span>
    </>
  );
}

const Tick = () => <CheckIcon aria-hidden className="size-4" strokeWidth={2} />;

function useOptionByValue<Value extends string>(options: readonly SelectOption<Value>[]) {
  return useMemo(() => new Map(options.map((option) => [option.value, option])), [options]);
}

function ShortSelect<Value extends string>({
  options,
  value,
  onValueChange,
  onOpenChange,
  placeholder,
  id,
  name,
  disabled,
  required,
  className,
  bare,
  display,
  ...aria
}: VariantProps<Value>) {
  const layer = useDialogContainer();
  const byValue = useOptionByValue(options);
  const aligned = anyLead(options);
  return (
    <SelectPrimitive.Root<Value>
      items={options}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
      onOpenChange={onOpenChange}
      name={name}
      disabled={disabled}
      required={required}
    >
      <SelectPrimitive.Trigger
        ref={layer.ref}
        id={id}
        data-name={name}
        data-value={value ?? undefined}
        {...aria}
        data-slot="select-trigger"
        className={cn(bare ? BARE_TRIGGER : TRIGGER, className)}
      >
        {/* What a caller draws lies in the trigger's own row, as it does in a searched list. */}
        <SelectPrimitive.Value className={display ? "contents" : "min-w-0"}>
          {(chosen: Value | null) => {
            const option = chosen === null ? undefined : byValue.get(chosen);
            return display ? display(option) : <Chosen option={option} placeholder={placeholder} />;
          }}
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon className="flex shrink-0 text-ink-2">
          <ChevronDownIcon aria-hidden className="size-4" strokeWidth={2} />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal container={layer.container}>
        <SelectPrimitive.Positioner
          className="isolate z-50 outline-none"
          alignItemWithTrigger={false}
          align="start"
          sideOffset={6}
          collisionPadding={16}
        >
          <SelectPrimitive.Popup
            data-slot="select-content"
            className={cn(POPUP, "max-h-(--available-height) overflow-y-auto overscroll-contain")}
          >
            <SelectPrimitive.List>
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  data-value={option.value}
                  label={option.label}
                  disabled={option.disabled}
                  className={ITEM}
                >
                  <OptionWords option={option} aligned={aligned} />
                  <SelectPrimitive.ItemIndicator className="flex shrink-0 text-ink-2">
                    <Tick />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

function SearchedSelect<Value extends string>({
  options,
  value,
  onValueChange,
  onOpenChange,
  placeholder,
  id,
  name,
  disabled,
  required,
  className,
  bare,
  display,
  ...aria
}: VariantProps<Value>) {
  const layer = useDialogContainer();
  const words = useUiWords();
  const byValue = useOptionByValue(options);
  const values = useMemo(() => options.map((option) => option.value), [options]);
  const aligned = anyLead(options);
  const [query, setQuery] = useState("");
  const ownId = useId();
  const triggerId = id ?? ownId;
  const [label, setLabel] = useState<string>();
  return (
    <ComboboxPrimitive.Root<Value>
      items={values}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
      itemToStringLabel={(each) => byValue.get(each)?.label ?? each}
      filter={(each, typed) => {
        const option = byValue.get(each);
        return (
          !option || fold(`${option.label} ${option.detail ?? ""}`).includes(fold(typed.trim()))
        );
      }}
      inputValue={query}
      onInputValueChange={setQuery}
      onOpenChange={(open) => {
        const trigger = open ? document.getElementById(triggerId) : null;
        if (trigger instanceof HTMLButtonElement)
          setLabel(trigger.labels[0]?.textContent.trim() || words.search);
        onOpenChange(open);
      }}
      autoHighlight
      name={name}
      disabled={disabled}
      required={required}
    >
      <ComboboxPrimitive.Trigger
        ref={layer.ref}
        id={triggerId}
        data-name={name}
        data-value={value ?? undefined}
        {...aria}
        data-slot="select-trigger"
        className={cn(bare ? BARE_TRIGGER : TRIGGER, className)}
      >
        <ComboboxPrimitive.Value>
          {(chosen: Value | null) => {
            const option = chosen === null ? undefined : byValue.get(chosen);
            return display ? display(option) : <Chosen option={option} placeholder={placeholder} />;
          }}
        </ComboboxPrimitive.Value>
        <ComboboxPrimitive.Icon className="flex shrink-0 text-ink-2">
          <ChevronDownIcon aria-hidden className="size-4" strokeWidth={2} />
        </ComboboxPrimitive.Icon>
      </ComboboxPrimitive.Trigger>
      <ComboboxPrimitive.Portal container={layer.container}>
        <ComboboxPrimitive.Positioner
          className="isolate z-50 outline-none"
          align="start"
          sideOffset={6}
          collisionPadding={16}
        >
          <ComboboxPrimitive.Popup
            data-slot="select-content"
            // A list with a search field is a dialog, which Base UI leaves without a name. Naming
            // it by the trigger would read the trigger's value, so it takes the field's own label.
            aria-label={aria["aria-label"] ?? label}
            aria-labelledby={aria["aria-labelledby"]}
            className={cn(POPUP, "flex max-h-[min(var(--available-height),26rem)] flex-col")}
          >
            <label className="mb-1 flex h-10 flex-none items-center gap-2 rounded-md bg-fill-1 px-2.5">
              <SearchIcon aria-hidden className="size-4 flex-none text-ink-3" strokeWidth={2} />
              <span className="sr-only">{words.search}</span>
              <ComboboxPrimitive.Input
                placeholder={words.search}
                className="h-full min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3"
              />
            </label>
            <ComboboxPrimitive.Empty className="px-2.5 py-3 text-footnote text-ink-2 empty:hidden">
              {query.trim() ? words.noMatch(query.trim()) : null}
            </ComboboxPrimitive.Empty>
            <ComboboxPrimitive.List className="min-h-0 overflow-y-auto overscroll-contain">
              {(each: Value) => {
                const option = byValue.get(each);
                if (!option) return null;
                return (
                  <ComboboxPrimitive.Item
                    key={option.value}
                    value={option.value}
                    data-value={option.value}
                    disabled={option.disabled}
                    className={ITEM}
                  >
                    <OptionWords option={option} aligned={aligned} />
                    <ComboboxPrimitive.ItemIndicator className="flex shrink-0 text-ink-2">
                      <Tick />
                    </ComboboxPrimitive.ItemIndicator>
                  </ComboboxPrimitive.Item>
                );
              }}
            </ComboboxPrimitive.List>
          </ComboboxPrimitive.Popup>
        </ComboboxPrimitive.Positioner>
      </ComboboxPrimitive.Portal>
    </ComboboxPrimitive.Root>
  );
}

export { Select };
