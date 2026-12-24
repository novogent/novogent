import { useTranslation } from "@novogent/i18n";
import { Check, Plus } from "lucide-react";

import { CompanyLogoMark } from "@/components/company/appearance";
import { ButtonRow, ListGroup, Row, Tile } from "@/components/settings/list";
import { addCompany, switchCompany, useDesktopCompanies } from "@/lib/desktop";

/**
 * The desktop app's workspaces under its sign-in, so a person who is signed out of one, or has just
 * added one, still reaches the others. One workspace needs no list of itself.
 */
export function SignInWorkspaces() {
  const { t } = useTranslation();
  const companies = useDesktopCompanies();
  if (!companies || !addCompany) return null;
  return (
    <ListGroup title={t("shell.companies.title")}>
      {(companies.length > 1 ? companies : []).map((company) => {
        const icon = (
          <span data-tile className="flex">
            <CompanyLogoMark
              look={company}
              className="size-8 rounded-lg text-footnote font-semibold"
            />
          </span>
        );
        return company.current ? (
          <Row
            key={company.id}
            icon={icon}
            title={<span aria-current="true">{company.label}</span>}
            trailing={<Check aria-hidden className="size-4.5 shrink-0" strokeWidth={2.25} />}
          />
        ) : (
          <ButtonRow
            key={company.id}
            id={`workspace-${company.id}`}
            icon={icon}
            title={company.label}
            onClick={() => switchCompany?.(company.id)}
            chevron
          />
        );
      })}
      <ButtonRow
        id="add-workspace"
        icon={
          <Tile>
            <Plus />
          </Tile>
        }
        title={t("shell.companies.add")}
        onClick={addCompany}
      />
    </ListGroup>
  );
}
